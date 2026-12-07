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
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * rnd * UP + 1,) * 2)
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

PRIM = dict(poly=_poly, ellipse=_ellipse, rrect=_rrect, line=_line)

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
