"""Hand-measured geometry of the illustrations, redrawn the way a designer would rebuild them
over the mockup: clean primitives (polygons with rounded corners, ellipses, rounded rects,
stroked lines) combined into one outline per object. Coordinates are mockup pixels (390×852).
Colours, light rims and grain are not set here: tools/scene.py measures them from the mockup.

Each object: (name, motion, [ (op, primitive, *args) ... ])   op: '+' add, '-' cut, '&' keep only
primitives: poly(points, round), ellipse(cx, cy, rx, ry, angle), rrect(x, y, w, h, r), line(points, width)
Objects are listed front → back."""
import numpy as np, cv2

UP = 6     # raster scale for the geometry

def _poly(m, pts, rnd=0):
    p = (np.array(pts, np.float64) * UP).round().astype(np.int32)
    t = np.zeros_like(m); cv2.fillPoly(t, [p], 1)
    if rnd:
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(round(2 * rnd * UP)) + 1,) * 2)
        t = cv2.morphologyEx(t, cv2.MORPH_OPEN, k)
    return t

def _ellipse(m, cx, cy, rx, ry, ang=0):
    t = np.zeros_like(m)
    cv2.ellipse(t, (int(cx * UP), int(cy * UP)), (int(rx * UP), int(ry * UP)), ang, 0, 360, 1, -1)
    return t

def _rrect(m, x, y, w, h, r):
    t = np.zeros_like(m); s = UP
    X, Y, Wd, Ht, R = int(x * s), int(y * s), int(w * s), int(h * s), int(r * s)
    cv2.rectangle(t, (X + R, Y), (X + Wd - R, Y + Ht), 1, -1); cv2.rectangle(t, (X, Y + R), (X + Wd, Y + Ht - R), 1, -1)
    for cx, cy in ((X + R, Y + R), (X + Wd - R, Y + R), (X + R, Y + Ht - R), (X + Wd - R, Y + Ht - R)):
        cv2.circle(t, (cx, cy), R, 1, -1)
    return t

def _line(m, pts, w):
    t = np.zeros_like(m)
    p = (np.array(pts, np.float64) * UP).round().astype(np.int32)
    cv2.polylines(t, [p], False, 1, int(w * UP))
    for q in p: cv2.circle(t, tuple(int(v) for v in q), int(w * UP / 2), 1, -1)
    return t

def arc3(p0, p1, p2, n=48):
    """points of the circular arc from p0 through p1 to p2"""
    (ax, ay), (bx, by), (cx, cy) = p0, p1, p2
    d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
    if abs(d) < 1e-9: return [p2]
    ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d
    uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d
    r = np.hypot(ax - ux, ay - uy)
    t0, t1, t2 = (np.arctan2(y - uy, x - ux) for x, y in (p0, p1, p2))
    def ccw(a, b): return (b - a) % (2 * np.pi)
    if ccw(t0, t1) <= ccw(t0, t2): ts = t0 + np.linspace(0, ccw(t0, t2), n)
    else: ts = t0 - np.linspace(0, (t0 - t2) % (2 * np.pi), n)
    return [(ux + r * np.cos(t), uy + r * np.sin(t)) for t in ts[1:]]

def bez(p0, *c, n=40):
    """points of a quadratic (1 control) or cubic (2 controls) Bézier from p0"""
    P = np.array([p0, *c], float); t = np.linspace(0, 1, n)[1:, None]
    if len(P) == 3: B = (1 - t) ** 2 * P[0] + 2 * (1 - t) * t * P[1] + t ** 2 * P[2]
    else: B = (1 - t) ** 3 * P[0] + 3 * (1 - t) ** 2 * t * P[1] + 3 * (1 - t) * t ** 2 * P[2] + t ** 3 * P[3]
    return [tuple(q) for q in B]

def outline(segs):
    """segs: start point, then (x, y) line-to | ('a', through, end) arc | ('c', c1, c2, end) | ('q', c, end)"""
    pts = [segs[0]]
    for s in segs[1:]:
        if isinstance(s[0], str):
            k, *a = s
            pts += arc3(pts[-1], a[0], a[1]) if k == 'a' else bez(pts[-1], *a)
        else: pts.append(s)
    return pts

def _path(m, segs, rnd=0):
    return _poly(m, outline(segs), rnd)

def spline(pts, corners=(), n=24):
    """closed smooth curve through pts (Catmull-Rom); indices in corners stay sharp (flame tips)"""
    P = np.array(pts, float); N = len(P); out = []
    T = [np.zeros(2) if i in corners else (P[(i + 1) % N] - P[i - 1]) / 2 for i in range(N)]
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    h00, h10, h01, h11 = 2 * t**3 - 3 * t**2 + 1, t**3 - 2 * t**2 + t, -2 * t**3 + 3 * t**2, t**3 - t**2
    for i in range(N):
        j = (i + 1) % N
        out += [tuple(q) for q in h00 * P[i] + h10 * T[i] + h01 * P[j] + h11 * T[j]]
    return out

def _spline(m, pts, corners=(), rnd=0):
    return _poly(m, spline(pts, corners), rnd)

def _key(m, x, y, w, h, r):          # alias kept short in specs
    return _rrect(m, x, y, w, h, r)

COMPONENT = {('valeriya', 'key'): 'keys'}     # (story, motion) → shared material
BLUR = {('dinara', 'heartL'): 2.5, ('dinara', 'heartR'): 4, ('friday', 'pageTL'): 4, ('friday', 'pageR'): 1.5}   # depth of field: objects out of focus (px)

PRIM = dict(poly=_poly, ellipse=_ellipse, rrect=_rrect, line=_line, path=_path, spline=_spline)

def render(spec, W=390, H=852):
    """spec → high-res mask (UP×)"""
    m = np.zeros((H * UP, W * UP), np.uint8)
    for op, prim, *args in spec:
        t = PRIM[prim](m, *args)
        if op == '+': m |= t
        elif op == '-': m &= 1 - t
        elif op == '&': m &= t
    return m

def isect(p1, p2, q1, q2):
    """intersection of line p1-p2 with line q1-q2 (hidden corners are found this way)"""
    p1, p2, q1, q2 = map(np.array, (p1, p2, q1, q2))
    d1, d2 = p2 - p1, q2 - q1
    cr = lambda a, b: a[0] * b[1] - a[1] * b[0]
    t = cr(q1 - p1, d2) / cr(d1, d2)
    return tuple((p1 + t * d1).round(1))


# ---------------------------------------------------------------- yaraslav: star + sunglasses
_top, _rt, _ri, _br, _bi, _bl, _li, _lt = (195, 362), (352, 493), (298, 565), (326, 692), (212, 624), (124, 649), (119, 552), (23, 470)
_tl = isect(_top, (150, 443), _lt, (102, 459))       # inner corners hidden behind the glasses
_tr = isect(_top, (250, 452), (292, 472), _rt)

SHAPES = {
    'yaraslav': [
        ('glasses', 'drop', [
            ('+', 'ellipse', 151, 455, 47, 59), ('+', 'ellipse', 249, 455, 46, 59),
            ('-', 'poly', [(0, 0), (390, 0), (390, 452), (0, 452)]),
            ('+', 'rrect', 99, 452, 199, 16, 5),
            ('-', 'ellipse', 200, 452, 3.2, 4.5),
            ('-', 'ellipse', 200, 486, 5, 9),
            ('+', 'line', [(106, 456), (141, 409), (155, 427)], 9.5),
            ('+', 'line', [(293, 456), (256, 409), (243, 427)], 9.5),
        ]),
        ('star', 'star', [('+', 'poly', [_top, _tr, _rt, _ri, _br, _bi, _bl, _li, _lt, _tl], 2)],
         # the top ray reads greyer in the mockup (dark sky behind it): its own fill
         [('ray', [('+', 'poly', [_top, _tr, _tl], 2)])]),
    ],
}

# valeriya: a heart in front of a keyboard (keys are one component, drawn whole, also behind the heart)
_KX = [16.7 + 40.5 * i for i in range(9)]
_KEYS = ([(f'key{i}', 'key', [('+', 'rrect', x, 483.7, 32.7, 50.5, 8.5)]) for i, x in enumerate(_KX)] +
         [(f'key{9 + i}', 'key', [('+', 'rrect', x, 542, 32.7, 50.5, 8.5)]) for i, x in enumerate(_KX)] +
         [(f'key{18 + i}', 'key', [('+', 'rrect', x, 600.3, 32.7, 50.5, 8.5)]) for i, x in enumerate(_KX[1:8])] +
         [('space', 'key', [('+', 'rrect', 98.5, 661, 194.5, 31.5, 8.5)])])
# the brand heart (measured on the valeriya mockup): left lobe round, right lobe with a pointed top
HEART = [(193, 586), (79.5, 471), ('a', (65.3, 437), (130.5, 378.3)), ('a', (169.4, 390), (188, 406)),
         (245.8, 349.2), ('a', (276.4, 395.6), (283.3, 434.4)), ('a', (278.3, 465), (272.2, 490)), (283.3, 503.3)]
HEART_PTS = dict(bottom=(193, 586), notch=(188, 406), peak=(245.8, 349.2), corner=(283.3, 503.3), lobe=(130.5, 378.3))

def xform(segs, s=1., rot=0., at=(0, 0), anchor='bottom', ref=HEART_PTS):
    """the template scaled by s, rotated by rot degrees about its anchor point, anchor moved to `at`"""
    ax, ay = ref[anchor]; c, sn = np.cos(np.radians(rot)), np.sin(np.radians(rot))
    f = lambda p: (at[0] + s * ((p[0] - ax) * c - (p[1] - ay) * sn), at[1] + s * ((p[0] - ax) * sn + (p[1] - ay) * c))
    return [(k[0], *[f(q) for q in k[1:]]) if isinstance(k[0], str) else f(k) for k in segs]

def fit_xform(pairs, ref=HEART_PTS):
    """similarity (s, rot, at=bottom) from measured template points: {name: (x, y)}"""
    A = np.array([ref[k] for k in pairs], float); B = np.array(list(pairs.values()), float)
    a0, b0 = A.mean(0), B.mean(0); A0, B0 = A - a0, B - b0
    za = A0[:, 0] + 1j * A0[:, 1]; zb = B0[:, 0] + 1j * B0[:, 1]
    z = (np.conj(za) @ zb) / (np.conj(za) @ za)
    s, rot = abs(z), np.degrees(np.angle(z))
    bt = np.array(ref['bottom']) - a0; bt = (bt[0] + 1j * bt[1]) * z
    return float(s), float(rot), (float(b0[0] + bt.real), float(b0[1] + bt.imag))

SHAPES['valeriya'] = [('heart', 'beat', [('+', 'path', HEART)])] + _KEYS

_dl = fit_xform(dict(peak=(95, 426), notch=(54, 492), corner=(175, 580), bottom=(117, 697)))
SHAPES['dinara'] = [
    ('heartL', 'float', [('+', 'path', xform(HEART, _dl[0] * 1.12, _dl[1] - 3, (95, 426), 'peak'))]),
    ('heartC', 'beat', [('+', 'path', [(215.4, 650.8), (58.3, 494.6), ('a', (49.2, 455), (129.2, 384.2)), ('a', (175, 398.8), (203.3, 419.6)),
                                       (277, 347.5), ('a', (325, 413.3), (336.7, 450.8)), ('a', (331, 496.7), (313.3, 530)), (325, 541.7)])]),
    ('heartR', 'float', [('+', 'path', xform(HEART, 1.0, 31.5, (344, 519.6), 'notch'))]),
]

# friday: the brand heart over calendar pages
_fh = fit_xform(dict(bottom=(294.5, 712.7), notch=(297.7, 476.4), lobe=(213.6, 439)))
SHAPES['friday'] = [
    ('heart', 'beat', [('+', 'path', xform(HEART, *_fh)[:4] + [(359.7, 414.4), (430, 414), (430, 532.2)])]),
    ('pageR', 'page', [('+', 'poly', [(298, 562), (298, 467.5), (371, 401), (445, 470), (445, 562)], 3)]),
    ('pageC', 'page', [('+', 'rrect', 190, 563, 205, 134, 3)]),
    ('pageA', 'page', [('+', 'path', [(91.7, 559), (91.7, 413.5), ('a', (105.2, 381), (137.7, 367.5)), (287.5, 367.5), (287.5, 559)])]),
    ('pageB', 'page', [('+', 'rrect', 2, 471.7, 177, 196, 24)]),
    ('pageTL', 'page', [('+', 'rrect', -20, 367, 99, 105, 10)]),
]

# kfc: bag, drink and a burger built from layers (each layer can drop in on its own)
def _cyl(cx, cy, rx, ry, h):          # a squat cylinder seen from above: top ellipse + side
    return [('+', 'ellipse', cx, cy, rx, ry), ('+', 'ellipse', cx, cy + h, rx, ry), ('+', 'rrect', cx - rx, cy, 2 * rx, h, 0)]
SHAPES['kfc'] = [
    ('bunTop', 'stack', _cyl(195.4, 622.5, 76.7, 29.5, 12), [('face', [('+', 'ellipse', 195.4, 622.5, 76.7, 29.5)], dict(blur=0, rim=.75))]),
    ('lettuce', 'stack', [('+', 'ellipse', 195, 638, 82.2, 32.6)]),
    ('patty', 'stack', _cyl(194.7, 645, 77.5, 30, 10)),
    ('bunBottom', 'stack', _cyl(195.4, 662, 76.7, 29.7, 10)),
    ('bag', 'drift', [('+', 'poly', [(56.8, 404), (276, 404), (296, 647.2), (38, 647.2)], 1)],
        [('label', [('+', 'rrect', 114, 404.8, 115.2, 30, 1)], dict(blur=0, rim=.35))]),
    ('cup', 'sway', [('+', 'poly', [(282, 477.2), (351.2, 477.2), (341.2, 622), (292, 622)], 1)]),
    ('straw', 'sway', [('+', 'line', [(310, 482), (310, 440), (328, 431.2)], 4.6)]),
]

# coffee: a cup with a handle on its foot
SHAPES['coffee'] = [
    ('cup', 'sway', [('+', 'rrect', 62, 410, 266, 145, 1.5), ('+', 'ellipse', 195, 550, 133, 120)]),
    ('handle', 'sway', [('+', 'ellipse', 328, 501.6, 55.2, 56.4), ('-', 'ellipse', 328, 502, 40, 40), ('-', 'poly', [(0, 0), (320, 0), (320, 852), (0, 852)])]),
    ('saucer', 'still', [('+', 'ellipse', 199, 682, 77, 24)]),
]

# top: one big star and four small ones
def star(tips, k=.75):
    """5 tips (clockwise from the top) → 10-point star; inner corners pulled toward the centre by k"""
    t = np.array(tips, float); c = t.mean(0); out = []
    for i in range(5):
        out.append(tuple(t[i])); m = (t[i] + t[(i + 1) % 5]) / 2; out.append(tuple(c + k * (m - c)))
    return out
SHAPES['top'] = [
    ('star', 'pulse', [('+', 'poly', [(194.6, 402.9), (250.8, 490.4), (338.3, 521.7), (289.6, 586.3), (314.6, 702.9), (210.4, 641.25),
                                     (130, 664.2), (125.8, 574.6), (39.6, 500.8), (150.8, 483.3)], 1)]),
    ('s1', 'twinkle', [('+', 'poly', star([(87.5, 429.2), (120, 448.75), (122, 482.9), (85.4, 478.75), (62.5, 448.75)]), 1)]),
    ('s2', 'twinkle', [('+', 'poly', star([(310.4, 423.75), (343.75, 439.2), (335.4, 486.25), (293.75, 494.6), (275, 463.3)]), 1)]),
    ('s3', 'twinkle', [('+', 'poly', star([(33.3, 611.25), (76.25, 634.2), (64.6, 700), (6.25, 709.2), (-22, 668)]), 1)]),
    ('s4', 'twinkle', [('+', 'poly', star([(341.7, 612), (362.5, 629.2), (356.7, 658.3), (329.2, 653.75), (315.4, 629.2)]), 1)]),
]

# streak: three flames (the right one has two tongues)
SHAPES['streak'] = [
    ('flameC', 'flicker', [('+', 'spline', [(171.7, 351.7), (179, 356.7), (200, 377.5), (220.8, 406.7), (230.4, 440), (229.5, 462), (225.5, 485.8),
        (229, 505), (240, 516.5), (254.2, 519.2), (271, 515), (283.3, 503), (287.5, 481.7), (300, 498.3), (312.5, 527.5), (318.75, 556.7),
        (318.75, 590), (308.3, 631.7), (283.3, 669.2), (241.7, 690), (200, 693.3), (158.3, 688), (116.7, 669.2), (85.4, 631.7), (71.7, 590),
        (71.7, 556.7), (83.3, 515), (100, 481.7), (125, 448.3), (150, 423.3), (166.7, 394.2), (170.8, 369.2)], (0, 12), 1)]),
    ('flameR', 'flicker', [('+', 'spline', [(272.9, 402.5), (291.7, 415), (312.5, 444.2), (320.8, 477.5), (319.5, 506.7), (325, 526), (339.6, 533.75),
        (354, 528), (362, 516), (365.8, 503.75), (376, 513), (383.3, 535.8), (390, 573.3), (387, 603), (375, 627.5), (333.3, 656.7), (291.7, 669.2),
        (255, 662), (236, 610), (230, 530), (233, 480), (239.6, 452.5), (258.3, 423.3)], (0, 9), 1)]),
    ('flameL', 'flicker', [('+', 'spline', [(56.25, 444.2), (79.2, 465), (89.6, 490), (100, 530), (108, 600), (95.8, 646), (62.5, 648.3), (25, 638),
        (2, 606.7), (-6, 565), (2, 532), (16.7, 506.7), (41.7, 477.5)], (0,), 1)]),
]

# prime: a glass clock face showing 20:22, the minute hand sweeps the prime-time hour
HUB = (196.4, 517.1)
SHAPES['prime'] = [
    ('hub', 'still', [('+', 'ellipse', *HUB, 6.4, 6.4)]),
    ('handM', 'clockM', [('+', 'line', [HUB, (287.5, 606.4)], 4.3)]),
    ('handH', 'clockH', [('+', 'line', [HUB, (138.2, 543.2)], 4.3)]),
    ('ticks', 'still', [('+', 'line', [(195.7, 398), (195.7, 423)], 2.2), ('+', 'line', [(195.7, 603), (195.7, 628)], 2.2),
                        ('+', 'line', [(88, 504.6), (113, 504.6)], 2.2), ('+', 'line', [(288, 504.6), (313, 504.6)], 2.2)]),
    ('face', 'float', [('+', 'poly', [(72.1, 400), (332.1, 365), (318.6, 643.6), (72.1, 642.9)], 1)]),
]

# days: the Anorbank pomegranate (logo shape with a crown) in front of the brand heart
def _anor(cx, cy, r, ri):
    return [('+', 'ellipse', cx, cy, r, r), ('+', 'rrect', cx, cy, r, r, 0),
            ('+', 'poly', [(125.4, 500), (125.4, 443), (152.5, 463.75), (165, 450), (181.7, 465), (206.7, 443.75), (208, 500)], 1.5),
            ('-', 'ellipse', cx + .5, cy - 1, ri, ri), ('-', 'rrect', cx + .5, cy - 1, ri, ri, 0)]
_dh = fit_xform(dict(lobe=(165, 355.4), notch=(230.8, 385.8), peak=(295, 323.3), corner=(337, 491.7)))
SHAPES['days'] = [
    ('anor', 'float', _anor(166, 580, 102.5, 46.5)),
    ('heart', 'beat', [('+', 'path', xform(HEART, *_dh))]),
]
