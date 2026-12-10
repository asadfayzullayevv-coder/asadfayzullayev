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


def itogi_bg():
    """the mockup's glows: its neon digits blurred far, over the cleaned plate"""
    src = cv2.imread(os.path.join(ROOT, 'source', '18.png')).astype(np.float32)
    plate = cv2.GaussianBlur(cv2.imread(os.path.join(ROOT, 'img', 's', 'itogi', 'plate.jpg')).astype(np.float32), (0, 0), 12)
    y = np.arange(H, dtype=np.float32)[:, None, None]
    art = src * np.clip((y - 330) / 60, 0, 1)                    # below the text block only
    glow = cv2.GaussianBlur(art, (0, 0), 38) * .45 + cv2.GaussianBlur(art, (0, 0), 90) * .35
    return np.maximum(plate * .9, glow)


def reveal(rgb, kind):
    """draw-on order of a neon digit (→ alpha channel): 2 top-down ending with the base stroke left → right,
    0 round from the top anticlockwise, 6 its tail first, then the loop"""
    h, w = rgb.shape[:2]; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    m = rgb.max(2) > 60; ys, xs = np.nonzero(m)
    y0, y1 = np.percentile(ys, 2), np.percentile(ys, 98)
    yr = np.clip((yy - y0) / (y1 - y0), 0, 1); xr = xx / w
    ang = lambda cx, cy, a0=0: np.mod(np.arctan2(-(xx - cx), -(yy - cy)) - a0, 2 * np.pi) / (2 * np.pi)
    if kind == '2': t = .85 * yr + .15 * xr
    elif kind == '0': t = ang(xs.mean(), ys.mean())
    else:
        lo = ys > y0 + .45 * (y1 - y0)
        cy = ys[lo].mean(); cx = xs[lo].mean()
        t = np.where(yy < cy - .5 * (y1 - cy), .4 * yr / .45, .4 + .6 * ang(cx, cy, np.pi / 2))
    return np.clip(t * 250, 0, 250).astype(np.uint8)


def art():
    """the mockup art that the 3D page draws on: itogi digits (RGB + draw-on order in alpha) and icon badges"""
    out = {}
    def url(img, ext='.png'):
        ok, b = cv2.imencode(ext, img, [cv2.IMWRITE_PNG_COMPRESSION, 9]); return 'data:image/png;base64,' + base64.b64encode(b.tobytes()).decode()
    for n, st in [('d2a', '2'), ('d0', '0'), ('d2b', '2'), ('d6', '6')]:
        rgb = cv2.imread(os.path.join(ROOT, 'img', 's', 'itogi', f'o_{n}.png'))
        out[n], out[n + '_t'] = url(rgb), url(reveal(rgb, st))        # colour, draw-on order (separate: alpha would eat the colour)
    for n in ['bHeart', 'bBasket', 'bCard', 'bBag']:
        out[n] = url(cv2.imread(os.path.join(ROOT, 'img', 's', 'itogi', f'o_{n}.png'), cv2.IMREAD_UNCHANGED))
    bill = 'data:image/jpeg;base64,' + base64.b64encode(open(os.path.join(ROOT, 'stories', 'gold', 'bill-100000.jpg'), 'rb').read()).decode()
    open(os.path.join(ROOT, 'stories', 'art.js'), 'w').write('window.WRAPPED_ART = ' + json.dumps({'itogi': out, 'gold': {'bill': bill}}) + ';\n')


def build():
    out = {}
    for sid in ['itogi', 'dinara', 'pays', 'friday', 'purchase', 'taxi', 'gold', 'top', 'streak', 'prime', 'sheikh', 'valeriya', 'yaraslav']:
        if sid == 'itogi': img = itogi_bg()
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
