"""Cuts the art of each mockup into separate objects so they can move on their own.

The glass shapes in the mockups have a frosted grain inside and a light rim, while the
background is smooth. A marker watershed over (grain energy + colour edges) splits the
art into objects; seeds below say which object is where (front first).

For every object we output an RGBA layer (its original pixels; under objects in front of
it the layer continues smoothly, so nothing tears open when they move apart) and the
plate gets the space behind all objects filled in.
The neon "2026" on the first screen has no glass: it is split into additive light layers
(original minus the dark background), which sum back to the original exactly.
"""
import numpy as np, cv2
from skimage.segmentation import watershed

# name, seeds (x, y), motion hints for the player
OBJECTS = {
    'dinara': dict(objs=[
        ('heartL', [(60, 560), (120, 490), (40, 620)], 'float'),
        ('heartC', [(200, 450), (260, 470), (230, 600), (120, 420)], 'beat'),
        ('heartR', [(360, 610), (330, 660), (375, 520)], 'float')],
        bg=[(20, 360), (380, 420), (370, 350), (40, 720), (200, 725), (110, 365), (375, 740), (100, 705), (300, 712), (15, 690), (150, 690), (250, 700)]),
    'friday': dict(objs=[
        ('heart', [(230, 520), (300, 600), (290, 680), (220, 560)], 'beat'),
        ('pages', [(150, 420), (250, 400), (200, 380), (120, 550), (40, 520), (60, 600), (330, 420), (360, 470), (370, 560), (250, 690), (200, 650)], 'drift')],
        bg=[(30, 380), (380, 720), (60, 730), (180, 738), (380, 740), (30, 720), (80, 700), (130, 742), (20, 690)]),
    'days': dict(objs=[
        ('anor', [(90, 600), (250, 600), (160, 680), (110, 520), (240, 520)], 'float'),
        ('heart', [(150, 400), (300, 420), (300, 500), (230, 380)], 'beat')],
        bg=[(30, 380), (370, 380), (30, 650), (370, 650), (200, 730), (170, 585), (60, 450)]),
    'kfc': dict(objs=[
        ('burger', [(190, 630), (190, 690), (150, 660), (140, 668), (240, 668), (190, 672), (130, 650), (250, 650)], 'bounce'),
        ('cup', [(315, 520), (318, 425)], 'sway'),
        ('bag', [(100, 500), (230, 520), (80, 640), (170, 420)], 'drift')],
        bg=[(20, 420), (370, 420), (20, 720), (370, 720), (300, 700), (370, 600), (290, 400), (342, 392), (352, 432), (300, 380)]),
    'coffee': dict(objs=[
        ('cup', [(200, 500), (130, 600), (260, 640), (375, 500), (340, 455), (335, 550)], 'sway'),
        ('saucer', [(200, 718), (150, 712)], 'still')],
        bg=[(20, 420), (20, 720), (370, 720), (345, 510), (300, 740), (100, 740), (200, 743), (140, 742), (260, 742)],
        clip={'saucer': (0, 0, 390, 733)}),
    'streak': dict(objs=[
        ('flameC', [(180, 560), (200, 450), (180, 650), (260, 520)], 'flicker'),
        ('flameL', [(30, 580), (60, 520)], 'flicker'),
        ('flameR', [(355, 600), (340, 650), (370, 520)], 'flicker'),
        ('flameB', [(265, 445), (255, 470)], 'flicker')],
        bg=[(100, 370), (350, 380), (195, 735), (30, 720), (370, 720), (330, 440), (20, 420)]),
    'prime': dict(objs=[
        ('face', [(120, 400), (280, 450), (120, 620), (290, 620), (200, 600), (100, 430), (110, 410), (85, 470)], 'float')],
        bg=[(30, 400), (360, 380), (30, 700), (360, 700), (200, 700)],
        hands=dict(center=(197, 516), tips={'handH': (139, 542), 'handM': (288, 606)}, hub=8)),
    'valeriya': dict(objs=[
        ('heart', [(130, 410), (250, 400), (180, 520)], 'beat')],
        bg=[(30, 380), (360, 380), (30, 740), (360, 740), (200, 740)],
        keys=dict(rows=[(484, 16, 9), (542, 16, 9), (600, 57, 7)], pitch=40.75, w=32, h=51, r=9, space=(100, 660, 192, 32, 10))),
    'yaraslav': dict(objs=[
        ('glasses', [(140, 480), (165, 500), (125, 470), (245, 480), (270, 470), (230, 500)], 'bounce'),
        ('star', [(200, 600), (80, 490), (320, 500), (200, 400), (250, 690)], 'spin')],
        nohull=['star'],                                       # concave: no fill between its rays
        bg=[(30, 380), (360, 380), (100, 720), (370, 620), (30, 620), (250, 740), (200, 700), (240, 705), (235, 725)]),
    'top': dict(objs=[
        ('star', [(195, 560), (195, 450), (110, 520), (280, 520)], 'pulse'),
        ('s1', [(90, 455)], 'twinkle'), ('s2', [(310, 465)], 'twinkle'),
        ('s3', [(35, 660)], 'twinkle'), ('s4', [(337, 640)], 'twinkle')],
        bg=[(30, 420), (220, 738), (370, 420), (370, 560), (25, 560), (200, 385), (370, 720), (110, 738)]),
}
# first screen: neon numerals and icon bubbles (additive light layers)
NEON = dict(objs=[
    ('d2a', [(100, 380), (150, 430), (90, 560), (60, 470)], 'neon'),
    ('d0', [(225, 400), (330, 420), (300, 540), (210, 520)], 'neon'),
    ('d2b', [(130, 640), (60, 700), (150, 720), (90, 610)], 'neon'),
    ('d6', [(260, 600), (330, 610), (240, 680), (290, 560)], 'neon'),
    ('bHeart', [(130, 400)], 'bubble'), ('bBasket', [(256, 476)], 'bubble'),
    ('bCard', [(308, 668)], 'bubble'), ('bBag', [(128, 742)], 'bubble')])
BUBBLE_R = {'bHeart': 34, 'bBasket': 32, 'bCard': 40, 'bBag': 34}


def _maps(I):
    g = I.mean(2)
    hp = g - cv2.GaussianBlur(g, (0, 0), 1.0)
    E = np.sqrt(cv2.GaussianBlur(hp * hp, (0, 0), 2))
    lab = cv2.cvtColor(np.clip(cv2.GaussianBlur(I[:, :, ::-1], (0, 0), 1.5), 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    gx = cv2.Sobel(lab, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(lab, cv2.CV_32F, 0, 1, ksize=3)
    grad = np.sqrt((gx * gx + gy * gy).sum(2))
    return E, grad


def _drop_specks(m, min_area=80):
    n, lab, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), 8)
    out = np.zeros_like(m, bool)
    for c in range(1, n):
        if st[c, cv2.CC_STAT_AREA] >= min_area:
            out |= lab == c
    return out


def segment(I, y0, y1, cfg):
    """returns list of (name, motion, bool mask) front→back"""
    H, W = I.shape[:2]
    E, grad = _maps(I)
    markers = np.zeros((H, W), np.int32)
    markers[:y0] = 1; markers[y1:] = 1
    for (x, y) in cfg.get('bg', []):
        cv2.circle(markers, (x, y), 4, 1, -1)
    for k, (name, seeds, _) in enumerate(cfg['objs']):
        for (x, y) in seeds:
            cv2.circle(markers, (x, y), 4, k + 2, -1)
    elev = cv2.GaussianBlur(E, (0, 0), 1.0) / 4 + grad / 12
    lab = watershed(elev, markers)
    out = []
    taken = np.zeros((H, W), bool)
    for k, (name, _, motion) in enumerate(cfg['objs']):
        m = lab == k + 2
        # the rim on the boundary belongs to this object (front objects claim first)
        m = cv2.dilate(m.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) & ~taken
        m[:y0] = False; m[y1:] = False
        if name in cfg.get('clip', {}):
            cx0, cy0, cx1, cy1 = cfg['clip'][name]
            box = np.zeros_like(m); box[cy0:cy1, cx0:cx1] = True; m &= box
        m = _drop_specks(m)
        taken |= m
        out.append((name, motion, m))
    if 'keys' in cfg:                                        # keyboard: every key on its own
        K = cfg['keys']
        rects = [(round(x0 + K['pitch'] * i), y, K['w'], K['h'], K['r']) for (y, x0, n) in K['rows'] for i in range(n)]
        rects.append(K['space'])
        for i, (x, y, w, h, r) in enumerate(rects):
            m = np.zeros((H, W), np.uint8)
            cv2.rectangle(m, (x + r, y), (x + w - r, y + h), 1, -1); cv2.rectangle(m, (x, y + r), (x + w, y + h - r), 1, -1)
            for cx, cy in ((x + r, y + r), (x + w - r, y + r), (x + r, y + h - r), (x + w - r, y + h - r)):
                cv2.circle(m, (cx, cy), r, 1, -1)
            m = cv2.dilate(m, np.ones((5, 5), np.uint8)).astype(bool) & ~taken
            if m.sum() > 150:
                out.append((f'key{i}', 'key', m))
    return out


def hands(I, cfg, inpaint):
    """clock: the white hands are matted off the face (alpha from I = a*white + (1-a)*face),
    the face under them is filled in. Returns the face image without hands and the hand layers."""
    H, W = I.shape[:2]
    cfg = cfg['hands']; cx, cy = cfg['center']
    region, cores = np.zeros((H, W), np.uint8), {}
    for name, tip in cfg['tips'].items():
        c = np.zeros((H, W), np.uint8); cv2.line(c, (cx, cy), tip, 1, 9); cores[name] = c
        region |= c
    hub = np.zeros((H, W), np.uint8); cv2.circle(hub, (cx, cy), cfg['hub'] + 2, 1, -1)
    region = cv2.dilate(region | hub, np.ones((5, 5), np.uint8))
    B = inpaint(I, region)
    F = np.full(3, 255., np.float32)
    d = F - B
    a = np.clip(((I - B) * d).sum(2) / np.maximum((d * d).sum(2), 1), 0, 1) * (region > 0)
    out = I.copy(); out[region > 0] = B[region > 0]
    yy, xx = np.mgrid[:H, :W]
    r = np.hypot(xx - cx, yy - cy)
    layers, dist = [], {}
    for name, tip in cfg['tips'].items():                    # each pixel goes to the nearest hand
        ln = np.full((H, W), 255, np.uint8); cv2.line(ln, (cx, cy), tip, 0, 1)
        dist[name] = cv2.distanceTransform(ln, cv2.DIST_L2, 3)
    for name, c in cores.items():
        other = min(v for k, v in dist.items() if k != name) if len(dist) > 1 else np.inf
        m = cv2.dilate(c, np.ones((7, 7), np.uint8)).astype(bool) & (r > 4) & (dist[name] <= other) & ((r > cfg['hub'] + 1) | (dist[name] <= 2.5))
        layers.append((name, 'clockM' if name == 'handM' else 'clockH', np.broadcast_to(F, I.shape).copy(), a * m))
    hub = np.clip(cfg['hub'] - 1.5 + .5 - r, 0, 1)            # the centre dot is a clean disc on top
    layers.append(('hub', 'still', np.broadcast_to(F, I.shape).copy(), hub))
    return out, layers[::-1]                                  # front first: hub, minute, hour


def layers(I, plate, objs, inpaint, nohull=()):
    """RGBA layers per object (front→back) + the plate with every object removed"""
    H, W = I.shape[:2]
    union = np.zeros((H, W), bool)
    for _, _, m in objs:
        union |= m
    clean = inpaint(plate, cv2.dilate(union.astype(np.uint8), np.ones((5, 5), np.uint8)))
    res = []
    front = np.zeros((H, W), bool)
    k3 = np.ones((3, 3), np.uint8)
    for name, motion, m in objs:
        md = cv2.dilate(m.astype(np.uint8), k3).astype(bool)
        # continue the object a little underneath the ones in front of it, so nothing
        # tears open when they move apart
        ext = cv2.dilate(m.astype(np.uint8), np.ones((25, 25), np.uint8)).astype(bool) & front & ~md
        if name not in nohull and front.any():
            # convex shapes (bag, saucer, keys, hearts) continue whole under what covers them:
            # then a back object already looks complete while the front one is still flying in
            hull = np.zeros((H, W), np.uint8)
            cv2.fillConvexPoly(hull, cv2.convexHull(cv2.findNonZero(m.astype(np.uint8))), 1)
            near = cv2.dilate(m.astype(np.uint8), np.ones((81, 81), np.uint8)).astype(bool)
            ext |= hull.astype(bool) & near & front & ~md
        rgb = I.copy()
        if ext.any():
            cont = inpaint(I, (~m).astype(np.uint8))
            rgb[ext] = cont[ext]
        a = cv2.GaussianBlur((md | ext).astype(np.float32), (0, 0), .7)
        a = np.maximum(a, m.astype(np.float32))
        res.append((name, motion, rgb, np.clip(a, 0, 1)))
        front |= md
    return clean, res


def neon(I, plate, y0, y1, inpaint):
    """first screen: the neon digits become light layers that add up to the original;
    the round icons become opaque discs (as additive light their white icons would pick up
    the colour of the flowing background)"""
    H, W = I.shape[:2]
    lo = cv2.erode(I, np.ones((41, 41), np.uint8))
    B = np.minimum(cv2.GaussianBlur(lo, (0, 0), 14), I)
    B[:y0] = I[:y0]; B[y1:] = I[y1:]
    D = np.clip(I - B, 0, 255)
    lum = D.max(2)
    markers = np.zeros((H, W), np.int32)
    for k, (name, seeds, _) in enumerate(NEON['objs']):
        if name in BUBBLE_R: continue                         # all light belongs to the digits
        for (x, y) in seeds:
            cv2.circle(markers, (x, y), 5, k + 1, -1)
    elev = cv2.GaussianBlur(255 - lum, (0, 0), 2)              # follow the light
    lab = watershed(elev, markers)
    discs = {}
    for k, (name, seeds, _) in enumerate(NEON['objs']):       # bubbles: exact discs
        if name in BUBBLE_R:
            discs[name] = (seeds[0], BUBBLE_R[name])
    inside = np.zeros((H, W), np.float32)                     # the digits give up the light inside the icons
    for (c, r) in discs.values():
        cv2.circle(inside, c, r + 1, 1., -1)
    inside = cv2.GaussianBlur(inside, (0, 0), .8)
    n = len(NEON['objs'])
    onehot = np.stack([(lab == k + 1).astype(np.float32) for k in range(n)], 0)
    soft = np.stack([cv2.GaussianBlur(o, (0, 0), 5) for o in onehot], 0)
    soft /= np.maximum(soft.sum(0), 1e-4)
    band = np.zeros((H, W), np.float32); band[y0:y1] = 1
    band = cv2.GaussianBlur(band, (0, 0), 3)
    out, taken = [], np.zeros((H, W), np.float32)
    for k, (name, _, motion) in enumerate(NEON['objs']):
        if name in discs: continue
        w = soft[k] * band * (1 - inside)
        taken += w
        out.append((name, motion, 'add', D * w[:, :, None]))
    # the light handed to the digit layers is taken out of the plate; the glow around the
    # icons stays on the plate, and the plate under each icon is filled from around it
    plate = plate - D * taken[:, :, None]
    hole = np.zeros((H, W), np.uint8)
    for (c, r) in discs.values():
        cv2.circle(hole, c, r + 2, 1, -1)
    plate = inpaint(plate, hole)
    # under each icon the digits' light continues smoothly, so no dark hole shows when the icon bobs
    out = [(nm, mo, kd, inpaint(L, hole)) for (nm, mo, kd, L) in out]
    yy, xx = np.mgrid[0:H, 0:W]
    for name, seeds, motion in NEON['objs']:
        if name not in discs: continue
        (cx, cy), r = discs[name]
        a = np.clip(r + .7 - np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2), 0, 1).astype(np.float32)
        out.append((name, motion, 'disc', (I, a)))
    return plate, out
