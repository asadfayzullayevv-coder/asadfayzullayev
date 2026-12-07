"""Splits the flat story mockups into animatable layers.

For every screen it produces
  plate.jpg   – the screen with headline/subtitle removed (smoothly filled) and the
                static progress bar cleaned; the art area is softly blurred
                (the sharp art layer fades in over it)
  blur.jpg    – out-of-focus copy of the plate for the focus-pull at the start
  l<k>.png    – each text line as its own layer: solid text colour + exact
                anti-aliased alpha recovered from the original pixels
  art.png     – the original art area with feathered top/bottom edges
  ui_*.png    – logo, close and share buttons (white + alpha), kept crisp and still
and for the receipt story one continuous receipt strip (from the 5 receipt
screens) + the "pull" hint; plus the phone status bar / home indicator as
fixed overlays.
Usage: python3 tools/prepare.py [folder with 1.png … 18.png]   (default: source/)
"""
import json, sys, os
import numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import objects as OB

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = (sys.argv[1] if len(sys.argv) > 1 else os.path.join(OUT, 'source')).rstrip('/') + '/'
IMG = os.path.join(OUT, 'img', 's')
os.makedirs(IMG, exist_ok=True)

# (y0, y1, kind) bands; a glyph belongs to the band that holds its centre
STORIES = [
    dict(id='itogi', src=18, acc='b5214f', lines=[(126, 198, 'acc'), (198, 280, 'h'), (281, 302, 'sub'), (303, 324, 'sub')], art=(326, 828)),
    dict(id='dinara', src=16, acc='e8a800', lines=[(124, 172, 'acc'), (176, 226, 'h'), (226, 270, 'h'), (281, 302, 'sub'), (303, 323, 'sub')], art=(330, 752)),
    dict(id='pays', src=17, acc='e8a800', lines=[(318, 402, 'acc'), (402, 480, 'h'), (488, 509, 'sub'), (509, 529, 'sub'), (529, 550, 'sub')], art=None),
    dict(id='friday', src=14, acc='7828f8', lines=[(124, 174, 'acc'), (174, 226, 'h'), (226, 273, 'h'), (281, 302, 'sub'), (302, 323, 'sub')], art=(330, 752)),
    dict(id='kfc', src=15, acc='f87010', lines=[(124, 172, 'acc'), (176, 226, 'h'), (226, 271, 'h'), (271, 314, 'h'), (325, 346, 'sub'), (346, 367, 'sub')], art=(372, 752)),
    dict(id='coffee', src=12, acc='d83030', lines=[(124, 172, 'acc'), (176, 226, 'h'), (226, 271, 'h'), (271, 314, 'h'), (325, 346, 'sub'), (346, 367, 'sub')], art=(372, 752)),
    dict(id='gold', src=13, acc='e8a800', lines=[(116, 172, 'acc'), (176, 229, 'h'), (236, 257, 'sub'), (257, 277, 'sub'), (277, 299, 'sub')], art=None),
    dict(id='top', src=7, acc='d83030', lines=[(124, 252, 'acc'), (252, 312, 'h'), (323, 346, 'sub'), (346, 367, 'sub')], art=(372, 752)),
    dict(id='streak', src=5, acc='e000e8', lines=[(128, 153, 'pre'), (153, 210, 'acc'), (210, 258, 'acc'), (263, 285, 'sub'), (285, 305, 'sub'), (305, 325, 'sub')], art=(330, 752)),
    dict(id='prime', src=4, acc='f87010', lines=[(124, 168, 'acc'), (168, 226, 'h'), (226, 272, 'h'), (281, 302, 'sub'), (302, 324, 'sub')], art=(330, 752)),
    dict(id='days', src=3, acc='e8a800', lines=[(116, 176, 'acc'), (176, 225, 'h'), (225, 273, 'h'), (281, 302, 'sub'), (302, 324, 'sub')], art=(330, 752)),
    dict(id='valeriya', src=2, acc='7828f8', lines=[(124, 172, 'acc'), (176, 226, 'h'), (226, 273, 'h'), (281, 302, 'sub'), (302, 324, 'sub')], art=(330, 752)),
    dict(id='yaraslav', src=1, acc='d83030', lines=[(124, 172, 'acc'), (176, 225, 'h'), (225, 270, 'h'), (281, 302, 'sub'), (302, 324, 'sub')], art=(330, 752)),
]
RECEIPT_PAGES = [11, 10, 9, 8, 6]          # Korzinka, Uzum, Baraka, Olma, Embassy
RY0, RY1 = 332, 709                       # receipt band rows
W, H = 390, 852
rng = np.random.default_rng(7)


def load(n):
    return cv2.imread(SRC + f'{n}.png', cv2.IMREAD_COLOR)[:, :, ::-1].astype(np.float32)


def hexrgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


def save_rgb(path, a, q=93):
    cv2.imwrite(path, np.clip(a, 0, 255).astype(np.uint8)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, q,
                cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])


def save_rgba(path, rgb, alpha):
    out = np.dstack([np.clip(rgb, 0, 255), np.clip(alpha * 255, 0, 255)]).astype(np.uint8)
    cv2.imwrite(path, cv2.cvtColor(out, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_PNG_COMPRESSION, 9])


def inpaint(img, mask, r=None):
    """smooth membrane fill of the masked pixels (coarse-to-fine, then relaxed).
    the backgrounds are soft gradients with no grain, so this leaves no seams or smears"""
    M = mask.astype(bool)
    if not M.any():
        return img.copy()
    K = np.array([[0, .25, 0], [.25, 0, .25], [0, .25, 0]], np.float32)

    def solve(I, M):
        h, w = M.shape
        I = I.copy()
        if min(h, w) > 6:
            wt = (~M).astype(np.float32)
            sz = (max(w // 2, 1), max(h // 2, 1))
            Is = cv2.resize(I * wt[:, :, None], sz, interpolation=cv2.INTER_AREA)
            Ws = cv2.resize(wt, sz, interpolation=cv2.INTER_AREA)
            Mc = Ws < 1e-3
            Ic = Is / np.maximum(Ws, 1e-3)[:, :, None]
            if Mc.any():
                Ic = solve(Ic, Mc)
            up = cv2.resize(Ic, (w, h), interpolation=cv2.INTER_LINEAR)
            I[M] = up[M]
        else:
            I[M] = I[~M].mean(0) if (~M).any() else 0
        for _ in range(40):
            A = cv2.filter2D(I, -1, K, borderType=cv2.BORDER_REPLICATE)
            I[M] = A[M]
        return I

    return solve(img.astype(np.float32), M)


manifest = {'stories': [], 'size': [W, H]}

# ---- phone chrome: status bar and home indicator are identical on every screen; they become
# fixed overlays (so they do not slide with the stories) and are removed from the plates
def chrome_layers():
    I = load(18)                                   # dark screen: cleanest matte
    zone = np.zeros((H, W), bool); zone[14:40, :] = True; zone[834:847, 100:290] = True
    bright = (I.mean(2) > 45) & zone
    m = cv2.dilate(bright.astype(np.uint8), np.ones((5, 5), np.uint8))
    B = inpaint(I, m)
    F = np.array([255, 255, 255], np.float32)
    a = np.clip(((I - B) * (F - B)).sum(2) / np.maximum(((F - B) ** 2).sum(2), 1), 0, 1) * m
    a[a < .04] = 0
    os.makedirs(os.path.join(IMG, 'ui'), exist_ok=True)
    white = np.full((H, W, 3), 255, np.float32)
    save_rgba(os.path.join(IMG, 'ui', 'status.png'), white[:47], a[:47])
    save_rgba(os.path.join(IMG, 'ui', 'home.png'), white[830:852], a[830:852])
    return cv2.dilate(m, np.ones((3, 3), np.uint8))
CHROME = chrome_layers()
manifest['ui'] = dict(status=dict(src='img/s/ui/status.png', y=0, h=47), home=dict(src='img/s/ui/home.png', y=830, h=22))
for st in STORIES:
    I = load(st['src'])
    d = os.path.join(IMG, st['id']); os.makedirs(d, exist_ok=True)
    acc = hexrgb(st['acc'])
    def med(img):
        u8 = np.clip(img, 0, 255).astype(np.uint8)
        return cv2.medianBlur(u8, 41).astype(np.float32)

    def candidates(img):
        bg = med(img)                                  # good on bright backgrounds
        gb = cv2.GaussianBlur(img, (0, 0), 9)          # good inside big glyphs
        mn, mx = img.min(2), img.max(2)
        whiteish = (mn > 182) & ((mx - mn) < 75)
        white = whiteish & (((img - bg).mean(2) > 20) | ((mn > 200) & ((img.mean(2) - gb.mean(2)) > 14)) | (mn >= 253))
        near = np.linalg.norm(img - acc, axis=2) < 72
        accm = near & ((np.linalg.norm(bg - acc, axis=2) > 48) | (np.abs(img - gb).sum(2) > 30))
        return white, accm

    y_lo = min(l[0] for l in st['lines']); y_hi = max(l[1] for l in st['lines'])
    band = np.zeros((H, W), bool); band[y_lo:y_hi] = True
    white_core, acc_core = candidates(I)
    lines = {k: [kind, np.zeros((H, W), np.uint8)] for k, (_, _, kind) in enumerate(st['lines'])}
    # assign connected glyph pieces to the line whose band holds their centre
    for core, kind_ok in ((white_core & band, ('h', 'sub', 'pre')), (acc_core & band, ('acc',))):
        n, lab, stats, cent = cv2.connectedComponentsWithStats(core.astype(np.uint8), 8)
        for c in range(1, n):
            if stats[c, cv2.CC_STAT_AREA] < 2:
                continue
            cy = cent[c][1]
            for k, (y0, y1, kind) in enumerate(st['lines']):
                if kind in kind_ok and y0 <= cy < y1:
                    lines[k][1][lab == c] = 1
                    break

    def grow(m, kind):
        r = cv2.dilate(m, np.ones((7, 7) if kind in ('sub', 'pre') else (5, 5), np.uint8))
        if kind in ('sub', 'pre') and r.any():           # small text: clear the whole line box
            ys, xs = np.where(r)
            r[ys.min():ys.max() + 1, xs.min():xs.max() + 1] = 1
            return r
        cs, _ = cv2.findContours(r, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        cv2.drawContours(r, cs, -1, 1, -1)
        return r

    pb = np.zeros((H, W), np.uint8); pb[54:60, 10:381] = 1   # static progress bar
    pb |= CHROME
    # app UI baked into the screen (logo, close button, share button) becomes its own crisp layer,
    # so the background can blur and drift underneath without dragging the UI along
    uim = np.zeros((H, W), np.uint8)
    glyph = ((I.mean(2) - cv2.GaussianBlur(I, (0, 0), 6).mean(2)) > 10) | (I.min(2) > 200)
    hz = np.zeros((H, W), bool); hz[68:104, 100:292] = True
    uim |= cv2.dilate((glyph & hz).astype(np.uint8), np.ones((5, 5), np.uint8))
    uim[69:103, 345:380] = 1                                     # close button
    has_share = bool(abs(I[781, 200].mean() - I[750, 200].mean()) > 8)
    if has_share:
        uim[753:810, 12:379] = 1                                 # "Поделиться"
    pb |= uim
    for it in range(3):
        union = np.zeros((H, W), np.uint8)
        for kind, m in lines.values():
            union |= grow(m, kind)
        plate = inpaint(I, union | pb, 7)
        # anything text-like still left in the cleaned plate goes back into its line
        rw, ra = candidates(plate)
        resid = (rw | ra) & band & (union == 0)
        if resid.sum() < 3:
            break
        ys, xs = np.where(resid)
        for y, x in zip(ys, xs):
            for k, (y0, y1, kind) in enumerate(st['lines']):
                if y0 <= y < y1 and ((kind == 'acc') == bool(ra[y, x])):
                    lines[k][1][y, x] = 1
                    break
    lines = {k: v for k, v in lines.items() if v[1].any()}
    if st['id'] == 'gold':                     # the closed receipt is drawn live on top
        er = np.zeros((H, W), np.uint8); er[RY0 - 3:RY1 + 3, 312:W] = 1
        plate = inpaint(plate, er)
    plate_clean = plate

    out_lines = []
    C = plate_clean.copy()            # running composite: later lines are matted over earlier ones
    for k in sorted(lines):
        kind, m = lines[k]
        reg = grow(m, kind).astype(bool)                 # glyphs + interiors; alpha decides per pixel
        if not reg.any():
            print('  !! empty line', st['id'], k); continue
        core = m.astype(bool)
        F = np.median(I[core], axis=0)
        if kind != 'acc':
            F = np.maximum(F, np.array([246, 246, 246], np.float32)) if F.min() > 225 else F
        B = C
        diff = F - B
        a = ((I - B) * diff).sum(2) / np.maximum((diff * diff).sum(2), 1)
        a = np.clip(a, 0, 1) * reg
        a[a < .06] = 0
        C = C * (1 - a[:, :, None]) + F * a[:, :, None]
        ys, xs = np.where(a > 0)
        x0, x1, y0, y1 = max(xs.min() - 2, 0), min(xs.max() + 3, W), max(ys.min() - 2, 0), min(ys.max() + 3, H)
        rgb = np.broadcast_to(F, (y1 - y0, x1 - x0, 3))
        save_rgba(os.path.join(d, f'l{k}.png'), rgb, a[y0:y1, x0:x1])
        line = dict(src=f'img/s/{st["id"]}/l{k}.png', x=int(x0), y=int(y0), w=int(x1 - x0), h=int(y1 - y0), kind=kind)
        if kind in ('acc', 'h'):                     # word boxes for the word-by-word animation
            col = (a[y0:y1, x0:x1] > .12).any(0)
            gap = 4                                  # word spaces are 5–6 px, letter gaps ≤ 3 px
            words, start, last = [], None, None
            for xx in np.where(col)[0]:
                if start is None: start = last = xx
                elif xx - last > gap: words.append([int(start), int(last + 1)]); start = xx
                last = xx
            words.append([int(start), int(last + 1)])
            line['words'] = words
        out_lines.append(line)

    ui = []
    Fw = np.array([255, 255, 255], np.float32)
    ua = np.clip(((I - C) * (Fw - C)).sum(2) / np.maximum(((Fw - C) ** 2).sum(2), 1), 0, 1) * uim
    ua[ua < .03] = 0
    for name, (r0, r1) in (('ui_top', (60, 112)), ('ui_share', (748, 814))):
        sub = ua[r0:r1]
        if not sub.any():
            continue
        ys, xs = np.where(sub > 0)
        y0, y1, x0, x1 = r0 + ys.min(), r0 + ys.max() + 1, xs.min(), xs.max() + 1
        save_rgba(os.path.join(d, name + '.png'), np.broadcast_to(Fw, (y1 - y0, x1 - x0, 3)), ua[y0:y1, x0:x1])
        ui.append(dict(src=f'img/s/{st["id"]}/{name}.png', x=int(x0), y=int(y0), w=int(x1 - x0), h=int(y1 - y0)))

    objects = []
    if st['art']:
        ay0, ay1 = st['art']
        if st['id'] == 'itogi':
            plate, parts = OB.neon(I, plate, ay0, ay1, inpaint)
            for name, motion, kind, L in parts:
                if kind == 'add':                          # light: stored opaque, added in the player
                    lum = L.max(2)
                    ys, xs = np.where(lum > 1.5)
                    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
                    cv2.imwrite(os.path.join(d, f'o_{name}.png'), np.clip(L[y0:y1, x0:x1], 0, 255).astype(np.uint8)[:, :, ::-1], [cv2.IMWRITE_PNG_COMPRESSION, 9])
                    wy, wx = np.where(lum > 30)
                else:                                      # icon disc: plain RGBA
                    rgb, al = L
                    ys, xs = np.where(al > 0)
                    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
                    save_rgba(os.path.join(d, f'o_{name}.png'), rgb[y0:y1, x0:x1], al[y0:y1, x0:x1])
                    wy, wx = ys, xs
                o = dict(name=name, motion=motion, src=f'img/s/{st["id"]}/o_{name}.png', x=int(x0), y=int(y0), w=int(x1 - x0), h=int(y1 - y0),
                         cx=float(wx.mean()), cy=float(wy.mean()))
                if kind == 'add': o['add'] = True
                objects.append(o)
        elif st['id'] in OB.OBJECTS:
            cfg = OB.OBJECTS[st['id']]
            Ia, extra = OB.hands(I, cfg, inpaint) if 'hands' in cfg else (I, [])
            objs = OB.segment(Ia, ay0, ay1, cfg)
            plate, parts = OB.layers(Ia, plate, objs, inpaint, cfg.get('nohull', ()))
            parts = extra + parts
            masks = [al > .3 for (_, _, _, al) in extra] + [m for (_, _, m) in objs]
            for (name, motion, rgb, al), m in zip(parts, masks):
                ys, xs = np.where(al > .01)
                y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
                save_rgba(os.path.join(d, f'o_{name}.png'), rgb[y0:y1, x0:x1], al[y0:y1, x0:x1])
                my, mx = np.where(m)
                objects.append(dict(name=name, motion=motion, src=f'img/s/{st["id"]}/o_{name}.png', x=int(x0), y=int(y0), w=int(x1 - x0), h=int(y1 - y0),
                                    cx=float(mx.mean()), cy=float(my.mean()), bx=[int(mx.min()), int(my.min()), int(mx.max()), int(my.max())]))
            objects.reverse()                                   # back→front for painting
        if st['id'] == 'prime':
            for o in objects:
                if o['name'] in ('handM', 'handH', 'hub'):
                    o['cx'], o['cy'] = OB.OBJECTS['prime']['hands']['center']
    save_rgb(os.path.join(d, 'plate.jpg'), plate)
    save_rgb(os.path.join(d, 'blur.jpg'), cv2.GaussianBlur(plate, (0, 0), 14, borderType=cv2.BORDER_REFLECT), 82)
    manifest['stories'].append(dict(id=st['id'], plate=f'img/s/{st["id"]}/plate.jpg', blur=f'img/s/{st["id"]}/blur.jpg', ui=ui, lines=out_lines, objects=objects, share=has_share))
    print(st['id'], 'lines:', [(l['kind'], l['y'], l['h']) for l in out_lines])

# ---- receipt strip for "Золотой состав" ----
# The five screenshots show one long receipt scrolled to each merchant. Panels repeat every
# 307 px (divider 274 px + gap 33 px); content starts at RL[i] on screenshot i.
RL = [104, 99, 83, 83, 66]
PITCH, CUT = 307, 16
d = os.path.join(IMG, 'gold'); parts = []
for i, n in enumerate(RECEIPT_PAGES):
    I = load(n)[RY0:RY1]
    a = np.ones(I.shape[:2], np.float32)
    whiteness = np.clip((I.min(2) - 120) / (245 - 120), 0, 1)
    if i == 0:
        a[:, :30] = whiteness[:, :30]
    if i == len(RECEIPT_PAGES) - 1:
        a[:, 360:] = whiteness[:, 360:]
    x0 = 0 if i == 0 else RL[i] - CUT
    x1 = W if i == len(RECEIPT_PAGES) - 1 else RL[i] - CUT + PITCH
    rgb, al = I[:, x0:min(x1, W)], a[:, x0:min(x1, W)]
    if x1 > W:                                         # extend the paper a few px
        pad = x1 - W
        rgb = np.concatenate([rgb, np.repeat(rgb[:, -1:], pad, 1)], 1)
        al = np.concatenate([al, np.repeat(al[:, -1:], pad, 1)], 1)
    parts.append((rgb, al))
strip_rgb = np.concatenate([p[0] for p in parts], 1)
strip_a = np.concatenate([p[1] for p in parts], 1)
save_rgba(os.path.join(d, 'strip.png'), strip_rgb, strip_a)
starts = np.cumsum([0] + [p[0].shape[1] for p in parts[:-1]])
content = [int(starts[i] + (RL[i] if i == 0 else CUT)) for i in range(len(RL))]
snaps = [int(RL[i] - content[i]) for i in range(len(RL))]     # strip x that reproduces screenshot i
T = load(13)[RY0:RY1]
closed = 326 - 24                                              # closed receipt edge on the intro screen
hint = np.concatenate([T[:, 336:W], np.repeat(T[:, W - 1:W], 80, 1)], 1)     # paper continues to the right
save_rgba(os.path.join(d, 'hint.png'), hint, np.ones(hint.shape[:2], np.float32))
manifest['receipt'] = dict(strip=f'img/s/gold/strip.png', w=int(strip_rgb.shape[1]), y=RY0, h=RY1 - RY0,
                           closed=closed, snaps=snaps, hint=dict(src='img/s/gold/hint.png', x=336))
print('receipt', strip_rgb.shape[1], snaps)

with open(os.path.join(OUT, 'stories.js'), 'w') as f:
    f.write('// generated by tools/prepare.py\nwindow.STORIES = ' + json.dumps(manifest, ensure_ascii=False) + ';\n')
# The backgrounds are also inlined as data URLs: WebGL may read them even when index.html is opened
# straight from disk (file://), where reading img/*.jpg into a texture is blocked by the browser.
import base64
with open(os.path.join(OUT, 'plates.js'), 'w') as f:
    f.write('// generated by tools/prepare.py\nwindow.PLATES = {\n')
    for st in manifest['stories']:
        b = base64.b64encode(open(os.path.join(OUT, st['plate']), 'rb').read()).decode()
        f.write(f"  {st['id']}: 'data:image/jpeg;base64,{b}',\n")
    f.write('};\n')
print('ok')
