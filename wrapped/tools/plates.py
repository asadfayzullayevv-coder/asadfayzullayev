"""Background of every story, as in the mockup: stories/<id>/bg.jpg (390×852) and stories/bg.js (data URLs for the 3D page).
Mockups on disk (source/ → img/s/<id>/plate.jpg, art and text removed by tools/prepare.py): the plate, softened.
The newer mockups (sent as screenshots): painted from soft colour blobs measured by eye on the screenshot.
The 3D page lets this picture flow (scene3d.js), so the video keeps the colours and the light of the mockup.

    python3 tools/plates.py
"""
import os, json, base64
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


def itogi_split():
    """the mockup (source/18.png) → a dark background and the neon on its own, light that adds up exactly to the mockup
    (in linear light, as the 3D page adds it); the strokes under the icon badges are filled in"""
    M = cv2.imread(os.path.join(ROOT, 'source', '18.png')).astype(np.float32)
    yy = np.arange(H, dtype=np.float32)[:, None]
    badge = np.zeros((H, W), np.uint8)
    for n, (x, y, w, h) in ITOGI_BADGES.items():
        a = cv2.imread(os.path.join(ROOT, 'img', 's', 'itogi', f'o_{n}.png'), cv2.IMREAD_UNCHANGED)[..., 3]
        badge[y:y + h, x:x + w] = np.maximum(badge[y:y + h, x:x + w], (a > 40).astype(np.uint8) * 255)
    badge = cv2.dilate(badge, np.ones((7, 7), np.uint8))
    B = cv2.GaussianBlur(cv2.erode(M, np.ones((17, 17), np.uint8)), (0, 0), 9)          # what lies under the strokes
    L = enc(np.clip(lin(M / 255) - lin(B / 255), 0, 1)) * 255
    L *= np.clip((yy - 333) / 12, 0, 1)[..., None]                                       # nothing from the text block
    L[835:, 95:295] = 0                                                                  # nor the home bar
    L = cv2.inpaint(np.clip(L, 0, 255).astype(np.uint8), badge, 6, cv2.INPAINT_TELEA).astype(np.float32)
    # background: badge glows and the text block painted out, then smoothed
    Bs = cv2.inpaint(np.clip(cv2.GaussianBlur(B, (0, 0), 14), 0, 255).astype(np.uint8), cv2.dilate(badge, np.ones((31, 31), np.uint8)), 12, cv2.INPAINT_TELEA)
    lum = M.max(2); txt = ((lum > 40) & (yy < 340)).astype(np.uint8) * 255
    q = 4; small = cv2.resize(M.astype(np.uint8), (W // q, H // q), interpolation=cv2.INTER_AREA)
    tm = (cv2.resize(cv2.dilate(txt, np.ones((9, 9), np.uint8)), (W // q, H // q), interpolation=cv2.INTER_AREA) > 0).astype(np.uint8) * 255
    top = cv2.resize(cv2.inpaint(small, tm, 6, cv2.INPAINT_TELEA), (W, H), interpolation=cv2.INTER_CUBIC).astype(np.float32)
    top = cv2.GaussianBlur(top, (0, 0), 10)
    r = np.clip((yy - 330) / 25, 0, 1)[..., None]
    bg = cv2.GaussianBlur(top * (1 - r) + Bs.astype(np.float32) * r, (0, 0), 3)
    # the faint haze between the strokes stays in the background; the neon proper lights up on its own
    k = np.clip((L.max(2) - 5) / 14, 0, 1)[..., None]; k = k * k * (3 - 2 * k)
    Ll = lin(L / 255)
    bg = enc(np.clip(lin(bg / 255) + cv2.GaussianBlur(Ll * (1 - k), (0, 0), 12), 0, 1)) * 255
    return bg, enc(Ll * k) * 255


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
    for (n, _, _), w in zip(ITOGI_DIGITS, wts):
        d = L * (w / tot)[..., None]
        ys, xs = np.nonzero(d.max(2) > 14)
        x0, y0 = max(xs.min() - 8, 0), max(ys.min() - 8, 0); x1, y1 = min(xs.max() + 9, W), min(ys.max() + 9, H)
        crop = d[y0:y1, x0:x1]
        big = cv2.resize(crop, ((x1 - x0) * UP, (y1 - y0) * UP), interpolation=cv2.INTER_LANCZOS4)
        big = big + .5 * (big - cv2.GaussianBlur(big, (0, 0), 2.2))                    # crisp lines after the upscale
        g0, g1 = max(x0 - 50, 0), max(y0 - 50, 0); g2, g3 = min(x1 + 50, W), min(y1 + 50, H)
        glow = cv2.GaussianBlur(d, (0, 0), 9) * .6 + cv2.GaussianBlur(d, (0, 0), 26) * .9
        out[n] = (np.clip(big, 0, 255), [int(x0), int(y0), int(x1 - x0), int(y1 - y0)],
                  np.clip(glow[g1:g3, g0:g2] * 1.6, 0, 255), [int(g0), int(g1), int(g2 - g0), int(g3 - g1)])
    return out


def art():
    """the mockup art the 3D page lights up: itogi neon digits (each with its glow) and icon badges; the gold banknote"""
    jpg = lambda img, q=92: 'data:image/jpeg;base64,' + base64.b64encode(cv2.imencode('.jpg', img.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q])[1].tobytes()).decode()
    png = lambda img: 'data:image/png;base64,' + base64.b64encode(cv2.imencode('.png', img, [cv2.IMWRITE_PNG_COMPRESSION, 9])[1].tobytes()).decode()
    out = {}
    for n, (img, r, glow, gr) in itogi_digits(itogi_split()[1]).items():
        out[n], out[n + '_r'], out[n + '_g'], out[n + '_gr'] = jpg(img), r, jpg(glow, 85), gr
    for n, r in ITOGI_BADGES.items():
        out[n], out[n + '_r'] = png(cv2.imread(os.path.join(ROOT, 'img', 's', 'itogi', f'o_{n}.png'), cv2.IMREAD_UNCHANGED)), list(r)
    bill = 'data:image/jpeg;base64,' + base64.b64encode(open(os.path.join(ROOT, 'stories', 'gold', 'bill-100000.jpg'), 'rb').read()).decode()
    open(os.path.join(ROOT, 'stories', 'art.js'), 'w').write('window.WRAPPED_ART = ' + json.dumps({'itogi': out, 'gold': {'bill': bill}}) + ';\n')


def build():
    out = {}
    for sid in ['itogi', 'dinara', 'pays', 'friday', 'purchase', 'taxi', 'gold', 'top', 'streak', 'prime', 'sheikh', 'valeriya', 'yaraslav']:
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
