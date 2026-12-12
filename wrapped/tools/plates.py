"""Background of every story, as in the mockup: stories/<id>/bg.jpg (390×852) and stories/bg.js (data URLs for the 3D page).
Mockups on disk (source/ → img/s/<id>/plate.jpg, art and text removed by tools/prepare.py): the plate, softened.
The newer mockups (sent as screenshots): painted from soft colour blobs measured by eye on the screenshot.
The 3D page lets this picture flow (scene3d.js), so the video keeps the colours and the light of the mockup.

    python3 tools/plates.py
"""
import os, json, base64, subprocess, tempfile
import numpy as np, cv2

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
W, H = 390, 852
# story → (plate of which mockup, blur sigma px)
PLATE = dict(dinara=('dinara', 8), pays=('pays', 4), friday=('friday', 12), gold=('gold', 8),
             top=('top', 8), prime=('prime', 3), valeriya=('valeriya', 6), yaraslav=('yaraslav', 3), taxi=('streak', 6))
# story → base colour, blobs (x, y, rx, ry, colour, strength)
PAINT = dict(
    purchase=('#5c1c8a', [(300, 70, 230, 210, '#14051c', .95), (40, 210, 170, 230, '#d24ad8', .8), (195, 300, 320, 130, '#2c0a46', .55),
                          (200, 540, 240, 260, '#8c32c4', .55), (385, 470, 90, 320, '#c43ad2', .65), (330, 810, 210, 170, '#12041a', .9),
                          (40, 770, 170, 190, '#b44ad4', .6)]),
    sheikh=('#e04812', [(195, 640, 135, 430, '#0c0c26', .97), (195, 230, 120, 170, '#2a1232', .6), (30, 110, 160, 210, '#f4aa44', .75),
                        (370, 120, 130, 190, '#f26a22', .6), (25, 800, 170, 170, '#fad696', .8), (375, 760, 150, 210, '#f04c16', .6),
                        (60, 470, 100, 260, '#c42e10', .5), (330, 470, 100, 260, '#d2360e', .5)]),
    streak=('#07030c', [(195, 940, 420, 400, '#e0300c', .97), (90, 770, 160, 210, '#ff8a22', .75), (320, 830, 150, 190, '#ff9c34', .65),
                        (195, 520, 270, 170, '#5a1a6a', .6), (55, 560, 130, 170, '#7a2a8a', .45), (330, 470, 120, 150, '#4a1a5a', .4)]),
    award=('#0b0a0c', [(195, 430, 240, 210, '#4c3e32', .85), (372, 190, 150, 190, '#3e3c45', .6), (25, 40, 170, 170, '#26221f', .65),
                       (195, 230, 260, 120, '#1c1917', .45), (195, 900, 330, 230, '#000000', .95)]),
)


def hexv(c): return np.array([int(c[i:i + 2], 16) for i in (5, 3, 1)], np.float32)   # BGR


def paint(base, blobs):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    img = np.ones((H, W, 3), np.float32) * hexv(base)
    for x, y, rx, ry, c, s in blobs:
        a = s * np.exp(-(((xx - x) / rx) ** 2 + ((yy - y) / ry) ** 2) * 1.6)[..., None]
        img = img * (1 - a) + hexv(c) * a
    return cv2.GaussianBlur(img, (0, 0), 18)


ITOGI_BADGES = dict(bHeart=(96, 366, 69, 69), bBasket=(224, 444, 65, 65), bCard=(268, 628, 81, 81), bBag=(94, 708, 69, 69))
# digit: (hue of its neon in degrees, where it sits in the mockup x0, y0, x1, y1)
ITOGI_DIGITS = [('d2a', 12, (10, 330, 212, 645)), ('d0', 95, (188, 330, 385, 610)), ('d2b', 285, (10, 478, 215, 805)), ('d6', 34, (198, 460, 385, 805))]
UP = 3                                                          # the digits are stored at 3× (the video is 2.77×)
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 0), 1 / 2.4) - .055)


def icon(kind, S, cx, cy, r, ang, hole):
    """a white badge icon drawn as vectors (8× supersampled): heart, basket, house with a bolt, shopping bag.
    Shapes in units of r around (cx, cy), turned by ang degrees; hole: draws the cut-outs (slots, bolt)"""
    Z = 8; m = np.zeros((S * Z // 4, S * Z // 4), np.uint8); cut = np.zeros_like(m)
    c, s_ = np.cos(np.deg2rad(ang)), np.sin(np.deg2rad(ang))
    P = lambda pts: (np.array([[(cx + r * (x * c - y * s_)) * Z / 4, (cy + r * (x * s_ + y * c)) * Z / 4] for x, y in pts]) * 16).astype(np.int32)
    poly = lambda img, pts: cv2.fillPoly(img, [P(pts)], 255, cv2.LINE_AA, 4)
    arc = lambda x0, y0, rx, ry, a0, a1, n=40: [(x0 + rx * np.cos(t), y0 + ry * np.sin(t)) for t in np.linspace(np.deg2rad(a0), np.deg2rad(a1), n)]
    def band(pts, w):                                                       # a thick polyline as a polygon
        pts = np.array(pts); out_l, out_r = [], []
        for i in range(len(pts)):
            d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; nrm = np.array([-d[1], d[0]]) / (np.hypot(*d) + 1e-9) * w / 2
            out_l.append(pts[i] + nrm); out_r.append(pts[i] - nrm)
        return out_l + out_r[::-1]
    if kind == 'heart':
        t = np.linspace(0, 2 * np.pi, 120)
        poly(m, list(zip(16 * np.sin(t) ** 3 / 17 * .95, -(13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)) / 17 * .95 + .1)))
    elif kind == 'basket':
        poly(m, [(-.78, -.12), (.78, -.12), (.6, .72), (-.6, .72)])                       # body
        poly(m, [(-.92, -.34), (.92, -.34), (.92, -.1), (-.92, -.1)])                    # rim
        poly(m, band(arc(0, -.3, .52, .55, 180, 360), .16))                              # handle
        for x in (-.24, .24): poly(cut, [(x - .07, .08), (x + .07, .08), (x + .06, .52), (x - .06, .52)])
    elif kind == 'house':
        poly(m, [(0, -.86), (.9, -.06), (.66, -.06), (.66, .76), (-.66, .76), (-.66, -.06), (-.9, -.06)])
        poly(cut, [(.1, -.3), (-.26, .2), (-.02, .2), (-.12, .58), (.26, .06), (.02, .06), (.12, -.3)])
    else:                                                                                  # bag
        poly(m, [(-.66, -.32), (.66, -.32), (.72, .8), (-.72, .8)])
        poly(m, band(arc(0, -.3, .34, .46, 180, 360), .15))
    m = cv2.resize(m, (S, S), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    cut = cv2.resize(cut, (S, S), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    return m, cut


COIN_OVAL = dict(bBag=1.2)          # the bag's coin is nearly round; the stroke of its colour that runs on from it is not
ICON = dict(bHeart=('heart', -12), bBasket=('basket', 0), bCard=('house', -18), bBag=('bag', 0))


def itogi_badges():
    """the icon badges drawn clean: the mockup crops carry bits of the strokes around them and a line across the heart.
    Each: the coloured disc where the mockup has it, its white icon, a soft glow → BGRA at 4×, its mockup rect, the disc"""
    out = {}
    for n, (bx, by, bw, bh) in ITOGI_BADGES.items():
        a = cv2.imread(os.path.join(ROOT, 'img', 's', 'itogi', f'o_{n}.png'), cv2.IMREAD_UNCHANGED)
        hsv = cv2.cvtColor(a[..., :3], cv2.COLOR_BGR2HSV).astype(np.float32)
        h, w = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]
        core = (np.hypot(xx - w / 2, yy - h / 2) < w * .22) & (hsv[..., 1] > 110) & (hsv[..., 2] > 110)
        h0 = np.median(hsv[..., 0][core])
        dh = np.minimum(abs(hsv[..., 0] - h0), 180 - abs(hsv[..., 0] - h0))
        white = (hsv[..., 2] > 185) & (hsv[..., 1] < 90)
        m = ((dh < 9) & (hsv[..., 1] > 110) & (hsv[..., 2] > 100)) | white
        # the disc: the radius where its colour stops filling the ring around the icon (strokes of the same hue only touch it)
        ys, xs = np.nonzero(white); ex, ey = xs.mean(), ys.mean()
        for _ in range(2):
            dist = np.hypot(xx - ex, yy - ey)
            fr = [m[(dist >= r0) & (dist < r0 + 1)].mean() for r0 in range(4, int(w / 2))]
            rad = 4 + next((i for i, f in enumerate(fr) if f < .78), len(fr))
            sel = m & (dist < rad); ys, xs = np.nonzero(sel); ex, ey = xs.mean(), ys.mean()
        disc = (np.hypot(xx - ex, yy - ey) < rad - 1.5)
        col = np.median(a[..., :3][disc & (dh < 9) & (hsv[..., 1] > 110)], 0).astype(np.float32)
        # the coin of the mockup is seen a little from the side: an ellipse. Strokes of its colour touch it, so they are
        # opened away (they are thinner than the kernel), then the ellipse is fitted to its outline, outliers dropped
        solid = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        ff = np.pad(solid, 1).copy(); cv2.floodFill(ff, None, (0, 0), 2); solid = (ff[1:-1, 1:-1] != 2).astype(np.uint8)  # holes filled
        thick = cv2.morphologyEx(solid, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21)))
        num, lab, st, cen = cv2.connectedComponentsWithStats(thick)
        k = 1 + int(np.argmin(np.hypot(cen[1:, 0] - ex, cen[1:, 1] - ey) - .02 * st[1:, cv2.CC_STAT_AREA]))  # the coin
        comp = (lab == k).astype(np.uint8)
        cs, _ = cv2.findContours(comp, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        pts = max(cs, key=cv2.contourArea)[:, 0].astype(np.float32) + .5
        def resid(e, q):                                                          # 1 on the ellipse
            (x_, y_), (A_, B_), t_ = e; c1, s1 = np.cos(np.deg2rad(t_)), np.sin(np.deg2rad(t_)); u, v = q[:, 0] - x_, q[:, 1] - y_
            return np.hypot((u * c1 + v * s1) / (A_ / 2), (-u * s1 + v * c1) / (B_ / 2))
        rng, best = np.random.default_rng(7), (0, None)                          # RANSAC: the stroke's outline is not the coin's
        for _ in range(600):
            e = cv2.fitEllipse(pts[rng.choice(len(pts), 6, replace=False)])
            if not (np.hypot(e[0][0] - ex, e[0][1] - ey) < 9 and 1.2 * rad < min(e[1]) and max(e[1]) < 3.2 * rad
                    and max(e[1]) < COIN_OVAL.get(n, 1.6) * min(e[1])): continue
            n_in = (abs(resid(e, pts) - 1) < .04).sum()
            if n_in > best[0]: best = (n_in, e)
        e = best[1]
        for _ in range(3):
            f = cv2.fitEllipse(pts[abs(resid(e, pts) - 1) < .05])
            if max(f[1]) > COIN_OVAL.get(n, 1.6) * min(f[1]): break
            e = f
        (cx, cy), (ea, eb), ang = e; c_, s_ = np.cos(np.deg2rad(ang)), np.sin(np.deg2rad(ang))
        a_, b_ = ea / 2 + .5, eb / 2 + .5                                            # semi-axes, a hair over its edge
        Q, G = 4, 16
        R = max(a_, b_) + 1 + G
        X0, Y0 = bx + cx - R, by + cy - R; S = int(round(2 * R * Q))
        Y, X = (np.mgrid[0:S, 0:S].astype(np.float32) + .5) / Q
        U, V = (X - R) * c_ + (Y - R) * s_, -(X - R) * s_ + (Y - R) * c_
        d = np.hypot(U / a_, V / b_)                                                 # 1 at the rim
        mr = min(a_, b_); rf = (a_ + b_) / 2
        inside = np.clip((1 - d) * mr * Q / 1.5 + .5, 0, 1)
        ny = (Y - R) / max(a_, b_)
        shade = col * (1.08 - .2 * (ny + .3))[..., None] + 255 * .16 * np.clip(1 - np.hypot(X - R + .32 * rf, Y - R + .42 * rf) / (.55 * rf), 0, 1)[..., None]
        shade *= (1 - .18 * np.clip((d - .82) / .18, 0, 1))[..., None]               # a darker rim: a coin
        kind, ia = ICON[n]
        ic, cut = icon(kind, S, R * Q, R * Q, mr * Q * .58, ia, True)
        ic = ic * (1 - cut)
        rgb = shade * (1 - ic[..., None]) + 255 * ic[..., None]
        # its halo as the mockup's coins have it (measured clear of the strokes): ~.25 of the coin's light at its edge,
        # ~.07 at 8 px out
        glow = .27 * np.exp(-np.maximum(d - 1, 0) * mr / 5.5) * (1 - inside) * np.clip((R - .5 - np.hypot(X - R, Y - R)) / 6, 0, 1)
        glowc = col
        alpha = inside + glow
        rgb = (rgb * inside[..., None] + glowc * glow[..., None]) / np.maximum(alpha, 1e-4)[..., None]
        img = np.dstack([np.clip(rgb, 0, 255), np.clip(alpha * 255, 0, 255)]).astype(np.uint8)
        # what the mended neon under it must cover: the coin's ellipse (in mockup pixels)
        out[n] = (img, [round(X0, 2), round(Y0, 2), round(2 * R, 2), round(2 * R, 2)], ((bx + cx, by + cy), (2 * a_, 2 * b_), ang))
    return out


def itogi_split():
    """the mockup (source/18.png) → a dark background and the neon on its own, light that adds up exactly to the mockup
    (in linear light, as the 3D page adds it); the strokes under the icon badges are filled in"""
    M = cv2.imread(os.path.join(ROOT, 'source', '18.png'))
    # the phone's home bar (a white pill at the bottom) is painted out with what lies around it — only the pill, so no
    # straight edge is left anywhere (a cut-out rectangle showed as a box when the digits sway)
    hsv = cv2.cvtColor(M, cv2.COLOR_BGR2HSV); bar = np.zeros((H, W), np.uint8)
    bar[830:, 100:290] = ((hsv[830:, 100:290, 2] > 120) & (hsv[830:, 100:290, 1] < 90)).astype(np.uint8)
    M = cv2.inpaint(M, cv2.dilate(bar, np.ones((5, 5), np.uint8)), 7, cv2.INPAINT_TELEA).astype(np.float32)
    yy = np.arange(H, dtype=np.float32)[:, None]
    badge = np.zeros((H, W), np.uint8)
    for _, _, ((cx, cy), (ea, eb), ang) in itogi_badges().values():       # the clean coin covers this, and 1 px more
        cv2.ellipse(badge, ((cx, cy), (ea, eb), ang), 255, -1)
    badge = cv2.dilate(badge, np.ones((3, 3), np.uint8))
    B = cv2.GaussianBlur(cv2.erode(M, np.ones((17, 17), np.uint8)), (0, 0), 9)          # what lies under the strokes
    L = enc(np.clip(lin(M / 255) - lin(B / 255), 0, 1)) * 255
    # nothing from the text block: the strokes (bright) start below it anyway; the dim light shafts behind them were
    # cut off by it, so they fade in slowly — a short ramp would leave a hard horizontal edge across them
    hue = cv2.cvtColor(np.clip(L / 255, 0, 1).astype(np.float32), cv2.COLOR_BGR2HSV)[..., 0]
    st = np.clip((cv2.dilate(L.max(2), np.ones((5, 5), np.uint8)) - 40) / 50, 0, 1) * (1 - np.exp(-((hue - 265) / 32) ** 2))
    st = cv2.GaussianBlur(st.astype(np.float32), (0, 0), 2)                              # (no digit up there is violet)
    sh, lo = np.clip((yy - 333) / 12, 0, 1), np.clip((yy - 333) / 90, 0, 1)
    L *= (st[..., None] * sh[..., None] + (1 - st[..., None]) * (lo * lo * (3 - 2 * lo))[..., None])
    # the mockup's coins glow in their colour: that haze is not neon (its digit's glow would blow it up into a blot over
    # the clean coin) — around each coin keep only the strokes, thinner than the 13 px kernel; the haze is wider
    ring = np.zeros((H, W), np.float32)
    for _, _, ((cx, cy), (ea, eb), ang) in itogi_badges().values():
        cv2.ellipse(ring, ((cx, cy), (ea * 1.9, eb * 1.9), ang), 1, -1)
    ring = cv2.GaussianBlur(ring, (0, 0), 4)[..., None]
    L = L - ring * cv2.morphologyEx(L, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
    L = cv2.inpaint(np.clip(L, 0, 255).astype(np.uint8), badge, 6, cv2.INPAINT_TELEA).astype(np.float32)
    # background: badge glows and the text block painted out, then smoothed
    Bs = cv2.inpaint(np.clip(cv2.GaussianBlur(B, (0, 0), 14), 0, 255).astype(np.uint8), cv2.dilate(badge, np.ones((31, 31), np.uint8)), 12, cv2.INPAINT_TELEA)
    # above the digits (where the headline was): the darkest light around, smoothed far — no text, no blotches
    top = cv2.GaussianBlur(cv2.erode(M, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41))), (0, 0), 24)
    r = np.clip((yy - 300) / 110, 0, 1)[..., None]; r = r * r * (3 - 2 * r)
    bg = cv2.GaussianBlur(top * (1 - r) + Bs.astype(np.float32) * r, (0, 0), 3)
    # the faint haze between the strokes stays in the background; the neon proper lights up on its own
    k = np.clip((L.max(2) - 5) / 14, 0, 1)[..., None]; k = k * k * (3 - 2 * k)
    Ll = lin(L / 255)
    bg = enc(np.clip(lin(bg / 255) + cv2.GaussianBlur(Ll * (1 - k), (0, 0), 12), 0, 1)) * 255
    return bg, enc(Ll * k) * 255


def edge(h, w, m):
    """1 inside, falling smoothly to 0 over the last m px of an h×w layer"""
    f = lambda n: (lambda t: t * t * (3 - 2 * t))(np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / m, 0, 1))
    return (f(h)[:, None] * f(w)[None, :])[..., None].astype(np.float32)


# the mockup is 1× (390 px wide) and the video 2.77×: stretched, its thin neon lines go soft and step. With ESRGAN set to
# realesrgan-ncnn-vulkan (Real-ESRGAN, github.com/xinntao/Real-ESRGAN, its models/ beside it) the digits are upscaled 4×
# by realesr-animevideov3, which redraws the lines sharp and smooth; without it: Lanczos and an unsharp mask
ESRGAN = os.environ.get('ESRGAN')


def upscale4(img):
    if not ESRGAN: return None
    with tempfile.TemporaryDirectory() as t:
        cv2.imwrite(os.path.join(t, 'i.png'), np.clip(img, 0, 255).astype(np.uint8))
        subprocess.run([ESRGAN, '-i', os.path.join(t, 'i.png'), '-o', os.path.join(t, 'o.png'), '-n', 'realesr-animevideov3', '-s', '4'],
                       check=True, capture_output=True, cwd=os.path.dirname(ESRGAN))
        return cv2.imread(os.path.join(t, 'o.png')).astype(np.float32)


def itogi_digits(L):
    """the neon split into its four digits by colour and place (soft weights: the four add up to the whole)"""
    hsv = cv2.cvtColor(np.clip(L / 255, 0, 1).astype(np.float32), cv2.COLOR_BGR2HSV)
    hue, sat = hsv[..., 0], np.clip(hsv[..., 1] * 1.4, 0, 1)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    wts = []
    for n, h0, (x0, y0, x1, y1) in ITOGI_DIGITS:
        box = np.zeros((H, W), np.float32); box[y0:y1, x0:x1] = 1
        box = cv2.GaussianBlur(box, (0, 0), 8) + 1e-4
        dh = np.minimum(abs(hue - h0), 360 - abs(hue - h0))
        wts.append(box * (sat * np.exp(-(dh / 40) ** 2) + (1 - sat) * .5 + .02))
    tot = sum(wts)
    out = {}
    # the layers sway in 3D, so light that reaches the screen edge must go on past it (fading), or a dark gap opens
    P = 220
    out_x = lambda n: (lambda t: 1 - t * t * (3 - 2 * t))(np.clip(np.maximum(P - np.arange(n + 2 * P), np.arange(n + 2 * P) - (P + n - 1)) / 60, 0, 1))
    beyond = (out_x(H)[:, None] * out_x(W)[None, :])[..., None].astype(np.float32)
    for (n, _, _), w in zip(ITOGI_DIGITS, wts):
        d = cv2.copyMakeBorder(L * (w / tot)[..., None], P, P, P, P, cv2.BORDER_REPLICATE) * beyond
        ys, xs = np.nonzero(d.max(2) > 14)
        x0, y0, x1, y1 = xs.min() - 8, ys.min() - 8, xs.max() + 9, ys.max() + 9
        size = ((x1 - x0) * UP, (y1 - y0) * UP)
        hi = upscale4(d[y0:y1, x0:x1])
        if hi is not None: big = cv2.resize(hi, size, interpolation=cv2.INTER_AREA)       # redrawn sharp, then down to 3×
        else:
            big = cv2.resize(d[y0:y1, x0:x1], size, interpolation=cv2.INTER_LANCZOS4)
            big = big + .5 * (big - cv2.GaussianBlur(big, (0, 0), 2.2))                  # crisp lines after the upscale
        big *= edge(*big.shape[:2], 6 * UP)                                             # no hard crop line when it sways
        # the glow, cut where it is ~0 and faded to exactly 0 at its own border: its rectangle must never show
        glow = cv2.GaussianBlur(d, (0, 0), 9) * .6 + cv2.GaussianBlur(d, (0, 0), 26) * .9
        g0, g1, g2, g3 = x0 - 100, y0 - 100, x1 + 100, y1 + 100
        glow = glow[g1:g3, g0:g2] * edge(g3 - g1, g2 - g0, 40)
        out[n] = (np.clip(big, 0, 255), [int(x0 - P), int(y0 - P), int(x1 - x0), int(y1 - y0)],
                  np.clip(glow * 1.6, 0, 255), [int(g0 - P), int(g1 - P), int(g2 - g0), int(g3 - g1)])
    return out


def art():
    """the mockup art the 3D page lights up: itogi neon digits (each with its glow) and icon badges; the gold banknote"""
    jpg = lambda img, q=92: 'data:image/jpeg;base64,' + base64.b64encode(cv2.imencode('.jpg', img.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q])[1].tobytes()).decode()
    png = lambda img: 'data:image/png;base64,' + base64.b64encode(cv2.imencode('.png', img, [cv2.IMWRITE_PNG_COMPRESSION, 9])[1].tobytes()).decode()
    out = {}
    for n, (img, r, glow, gr) in itogi_digits(itogi_split()[1]).items():
        out[n], out[n + '_r'], out[n + '_g'], out[n + '_gr'] = jpg(img), r, jpg(glow, 85), gr
    for n, (img, r, _) in itogi_badges().items():
        out[n], out[n + '_r'] = png(img), r
    bill = 'data:image/jpeg;base64,' + base64.b64encode(open(os.path.join(ROOT, 'stories', 'gold', 'bill-100000.jpg'), 'rb').read()).decode()
    glyphs = json.load(open(os.path.join(ROOT, 'stories', 'award', 'glyphs.json')))       # tools/awardfont.mjs
    open(os.path.join(ROOT, 'stories', 'art.js'), 'w').write('window.WRAPPED_ART = ' + json.dumps({'itogi': out, 'gold': {'bill': bill}, 'award': glyphs}) + ';\n')


def build():
    out = {}
    for sid in ['itogi', 'dinara', 'pays', 'friday', 'purchase', 'taxi', 'gold', 'top', 'streak', 'prime', 'sheikh', 'valeriya', 'yaraslav', 'award']:
        if sid == 'itogi': img = itogi_split()[0]
        elif sid in PAINT: img = paint(*PAINT[sid])
        else:
            src, sg = PLATE[sid]
            img = cv2.GaussianBlur(cv2.imread(os.path.join(ROOT, 'img', 's', src, 'plate.jpg')).astype(np.float32), (0, 0), sg)
        img = np.clip(img, 0, 255).astype(np.uint8)
        d = os.path.join(ROOT, 'stories', sid); os.makedirs(d, exist_ok=True)
        cv2.imwrite(os.path.join(d, 'bg.jpg'), img, [cv2.IMWRITE_JPEG_QUALITY, 95])
        out[sid] = 'data:image/jpeg;base64,' + base64.b64encode(open(os.path.join(d, 'bg.jpg'), 'rb').read()).decode()
    open(os.path.join(ROOT, 'stories', 'bg.js'), 'w').write('window.WRAPPED_BG = ' + json.dumps(out) + ';\n')
    art(); print('bg.jpg ×', len(out), '+ art.js')


if __name__ == '__main__':
    build()
