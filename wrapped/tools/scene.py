"""Rebuilds each story as a native vector scene (SVG): the background gradient stays the
mockup's own (it is soft, so it scales cleanly), every object of the illustration becomes a
vector shape with a fitted glass fill, light rim and grain, and the headlines become vector
letters traced from the mockup. Output: scenes/<id>.svg + scenes/<id>.json (layer ids for the
animation).
Usage: python3 tools/scene.py [id,id,...]"""
import os, sys, json, base64
import numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import objects as OB, vector as V, shapes as SH, bgfit as BG, texts as CP

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
src = open(os.path.join(ROOT, 'tools', 'prepare.py')).read()
ns = {'np': np, 'cv2': cv2}
exec(src[src.index('def inpaint'):src.index('manifest = {')], ns)
exec(src[src.index('STORIES = ['):src.index('RECEIPT_PAGES')], ns)
inpaint, STORIES = ns['inpaint'], {s['id']: s for s in ns['STORIES']}
MAN = json.loads(open(os.path.join(ROOT, 'stories.js')).read().split('= ', 1)[1].rstrip().rstrip(';\n'))
MAN = {s['id']: s for s in MAN['stories']}
OUTD = os.path.join(ROOT, 'stories')
W, H = 390, 852

def disk(r): return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
def hexc(c): c = np.clip(np.round(c), 0, 255).astype(int); return '#%02x%02x%02x' % tuple(c)
def b64(path, mime):
    return f'data:{mime};base64,' + base64.b64encode(open(path, 'rb').read()).decode()

def grad_def(gid, g):
    st = ''.join(f'<stop offset="{o:.3f}" stop-color="{hexc(c)}"/>' for o, c in g['stops'])
    if g['kind'] == 'radial':
        return f'<radialGradient id="{gid}" gradientUnits="userSpaceOnUse" cx="{g["cx"]:.1f}" cy="{g["cy"]:.1f}" r="{g["r"]:.1f}">{st}</radialGradient>'
    if g['kind'] == 'linear':
        return f'<linearGradient id="{gid}" gradientUnits="userSpaceOnUse" x1="{g["x1"]:.1f}" y1="{g["y1"]:.1f}" x2="{g["x2"]:.1f}" y2="{g["y2"]:.1f}">{st}</linearGradient>'
    return f'<linearGradient id="{gid}">{st}</linearGradient>'

def rim_def(gid, full, rs, band):
    """rim light as a linear gradient of opacity (3 stops): bright where the mockup's rim is bright"""
    ys, xs = np.where(band)
    if len(xs) < 10:
        return f'<linearGradient id="{gid}"><stop offset="0" stop-color="#fff" stop-opacity=".3"/></linearGradient>', .3
    w = rs[ys, xs]
    fy, fx = np.where(full); cx, cy = fx.mean(), fy.mean()
    best = None
    for th in np.radians(np.arange(0, 360, 15)):
        d = np.array([np.cos(th), np.sin(th)])
        t = (xs - cx) * d[0] + (ys - cy) * d[1]
        c = np.corrcoef(t, w)[0, 1] if w.std() > 1e-4 else 0
        if best is None or c > best[0]: best = (c, d)
    d = best[1]
    pa = (fx - cx) * d[0] + (fy - cy) * d[1]; lo, hi = pa.min(), pa.max()
    t = ((xs - cx) * d[0] + (ys - cy) * d[1] - lo) / max(hi - lo, 1)
    def at(a, b):
        sel = (t >= a) & (t < b)
        return float(np.clip(np.percentile(w[sel], 70) * .9, 0, 1)) if sel.sum() > 5 else None
    vals = [at(0, .3), at(.35, .65), at(.7, 1.01)]
    fill = [v for v in vals if v is not None] or [.2]
    vals = [v if v is not None else float(np.mean(fill)) for v in vals]
    x1, y1 = cx + d[0] * lo, cy + d[1] * lo; x2, y2 = cx + d[0] * hi, cy + d[1] * hi
    stops = ''.join(f'<stop offset="{o}" stop-color="#fff" stop-opacity="{v:.2f}"/>' for o, v in zip((0, .5, 1), vals))
    return (f'<linearGradient id="{gid}" gradientUnits="userSpaceOnUse" x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}">{stops}</linearGradient>'), max(vals)


def inner_glow(I, F, full, near):
    """the frosted edge: how much lighter the glass is just inside its outline (opacity, width px)"""
    din = cv2.distanceTransform(full.astype(np.uint8), cv2.DIST_L2, 5)
    L = lambda a: a[..., 0] * .299 + a[..., 1] * .587 + a[..., 2] * .114
    D = L(I) - L(F)
    prof = []
    for d in range(2, 12):
        sel = full & ~near & (din >= d) & (din < d + 1)
        prof.append(float(D[sel].mean()) if sel.sum() > 20 else 0.)
    base = np.mean(prof[-3:])
    g = np.array(prof) - base
    if g[1] < 2.5: return 0., 0.
    half = next((i + 2 for i, v in enumerate(g) if v < g[1] / 2), 8)
    Lm = float(L(F)[full & ~near].mean())
    return float(np.clip(g[1] * 1.2 / max(255 - Lm, 30), 0, .16)), float(min(half, 4))


def complete(m, under, nohull):
    mu = m.astype(np.uint8)
    if nohull:
        pad = 30
        big = cv2.copyMakeBorder(mu, pad, pad, pad, pad, cv2.BORDER_CONSTANT, 0)
        fill = cv2.morphologyEx(big, cv2.MORPH_CLOSE, disk(22))[pad:-pad, pad:-pad].astype(bool)
    else:
        h = np.zeros_like(mu); cv2.fillConvexPoly(h, cv2.convexHull(cv2.findNonZero(mu)), 1)
        fill = h.astype(bool) & cv2.dilate(mu, disk(40)).astype(bool)
    return m | (fill & under)

def glass(defs, Ia, name, full, path, known, near, hp):
    """fill (gradient fitted to the mockup), grain and light rim of one glass object"""
    g = V.fit_gradient(Ia, known, full)
    F = V.smooth_field(Ia, known, 3)
    din = cv2.distanceTransform(full.astype(np.uint8), cv2.DIST_L2, 5)
    band = full & ~near & (din <= 2.5)
    rs = V.rim_strength(Ia, F, band)
    defs.append(grad_def(f'g-{name}', g))
    blobs, e0, e1 = V.fit_blobs(Ia, known, full, g)
    blob_svg = ''
    for bi, b in enumerate(blobs):
        st = ''.join(f'<stop offset="{t:.2f}" stop-color="{hexc(b["color"])}" stop-opacity="{o:.3f}"/>' for t, o in zip(V.BLOB_T, V.BLOB_O))
        defs.append(f'<radialGradient id="b{bi}-{name}" gradientUnits="userSpaceOnUse" cx="{b["cx"]:.1f}" cy="{b["cy"]:.1f}" r="{b["r"]:.1f}">{st}</radialGradient>')
        blob_svg += f'<circle class="blob" cx="{b["cx"]:.1f}" cy="{b["cy"]:.1f}" r="{b["r"]:.1f}" fill="url(#b{bi}-{name})"/>'
    if blobs: g = dict(g, err=e1)
    rdef, _ = rim_def(f'r-{name}', full, rs, band)
    defs.append(rdef)
    defs.append(f'<clipPath id="c-{name}"><path d="{path}"/></clipPath>')
    sd = float(np.sqrt((hp[known] ** 2).mean())) if known.any() else 4.
    # the gradient is fitted away from the edge; the glow is measured against it
    gk = cv2.erode(full.astype(np.uint8), disk(9)).astype(bool) & ~near
    F2 = V.smooth_field(Ia, gk if gk.sum() > 50 else known, 3)
    ga, gw = inner_glow(Ia, F2, full, near)
    glow = ''
    if ga > .02:
        defs.append(f'<filter id="f-{name}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="{gw * .6:.2f}"/></filter>')
        glow = f'<path d="{path}" fill="none" stroke="#fff" stroke-opacity="{ga:.2f}" stroke-width="{gw * 2:.1f}" filter="url(#f-{name})"/>'

    ys, xs = np.where(full)
    box = [int(xs.min()), int(ys.min()), int(xs.max() + 1), int(ys.max() + 1)]
    svg = (f'<g clip-path="url(#c-{name})"><path d="{path}" fill="url(#g-{name})"/>{blob_svg}'
           f'<rect x="{box[0]}" y="{box[1]}" width="{box[2] - box[0]}" height="{box[3] - box[1]}" fill="url(#grain)" opacity="{min(sd / 50, .4):.3f}" style="mix-blend-mode:overlay"/>'
           f'{glow}<path d="{path}" fill="none" stroke="url(#r-{name})" stroke-width="2.4"/></g>')
    return svg, box, float(xs.mean()), float(ys.mean()), g['err']


def component_style(defs, I, cname, insts, hp, C=64):
    """one look for repeated parts (keys, bubbles...): every visible pixel of every instance is mapped
    to a C×C normalised canvas, the fill and rim are fitted there and used in objectBoundingBox units,
    so instances hidden behind other objects get exactly the same material"""
    acc = np.zeros((C, C, 3)); n = np.zeros((C, C)); racc = np.zeros((C, C)); rn = np.zeros((C, C)); hs = []
    for it in insts:
        full, known, near = it['full'], it['known'], it['near']
        ys, xs = np.where(full); x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
        F = V.smooth_field(I, known, 3) if known.sum() > 30 else None
        din = cv2.distanceTransform(full.astype(np.uint8), cv2.DIST_L2, 5)
        band = full & ~near & (din <= 2.5)
        ky, kx = np.where(known)
        u = np.clip(((kx - x0) / (x1 - x0) * C).astype(int), 0, C - 1); v = np.clip(((ky - y0) / (y1 - y0) * C).astype(int), 0, C - 1)
        np.add.at(acc, (v, u), I[ky, kx]); np.add.at(n, (v, u), 1)
        if F is not None:
            rs = V.rim_strength(I, F, band); by, bx = np.where(band)
            u = np.clip(((bx - x0) / (x1 - x0) * C).astype(int), 0, C - 1); v = np.clip(((by - y0) / (y1 - y0) * C).astype(int), 0, C - 1)
            np.add.at(racc, (v, u), rs[by, bx]); np.add.at(rn, (v, u), 1)
            hs.append(hp[known])
    Ic = (acc / np.maximum(n, 1)[..., None]).astype(np.float32)
    kc = n > 0
    fullc = np.zeros((C, C), np.uint8); cv2.rectangle(fullc, (0, 0), (C - 1, C - 1), 1, -1)
    fullc = cv2.erode(fullc, disk(1)).astype(bool) | kc
    g = V.fit_gradient(Ic, kc, fullc)
    sc = lambda v, a: v / C
    if g['kind'] == 'linear':
        defs.append(f'<linearGradient id="g-{cname}" x1="{g["x1"] / C:.3f}" y1="{g["y1"] / C:.3f}" x2="{g["x2"] / C:.3f}" y2="{g["y2"] / C:.3f}">'
                    + ''.join(f'<stop offset="{o:.3f}" stop-color="{hexc(c)}"/>' for o, c in g['stops']) + '</linearGradient>')
    elif g['kind'] == 'radial':
        defs.append(f'<radialGradient id="g-{cname}" cx="{g["cx"] / C:.3f}" cy="{g["cy"] / C:.3f}" r="{g["r"] / C:.3f}">'
                    + ''.join(f'<stop offset="{o:.3f}" stop-color="{hexc(c)}"/>' for o, c in g['stops']) + '</radialGradient>')
    else:
        defs.append(f'<linearGradient id="g-{cname}">' + ''.join(f'<stop offset="{o}" stop-color="{hexc(c)}"/>' for o, c in g['stops']) + '</linearGradient>')
    rsc = racc / np.maximum(rn, 1); bandc = rn > 0
    rdef, _ = rim_def(f'r-{cname}', fullc, rsc, bandc)
    import re
    rdef = re.sub(r' gradientUnits="userSpaceOnUse"', '', rdef)
    rdef = re.sub(r'(x1|y1|x2|y2)="(-?[\d.]+)"', lambda m: f'{m.group(1)}="{float(m.group(2)) / C:.3f}"', rdef)
    defs.append(rdef)
    sd = float(np.sqrt((np.concatenate(hs) ** 2).mean())) if hs else 4.
    return dict(name=cname, grain=min(sd / 50, .4), err=g['err'])

def instance(defs, name, full, path, st):
    """one instance of a component: own outline, shared material"""
    c = st['name']
    defs.append(f'<clipPath id="c-{name}"><path d="{path}"/></clipPath>')
    ys, xs = np.where(full)
    box = [int(xs.min()), int(ys.min()), int(xs.max() + 1), int(ys.max() + 1)]
    svg = (f'<g clip-path="url(#c-{name})"><path d="{path}" fill="url(#g-{c})"/>'
           f'<rect x="{box[0]}" y="{box[1]}" width="{box[2] - box[0]}" height="{box[3] - box[1]}" fill="url(#grain)" opacity="{st["grain"]:.3f}" style="mix-blend-mode:overlay"/>'
           f'<path d="{path}" fill="none" stroke="url(#r-{c})" stroke-width="2.4"/></g>')
    return svg, box, float(xs.mean()), float(ys.mean()), st['err']


def baseline(a):
    """baseline row of a text line image: the last row that most letters reach (descenders are sparse)"""
    p = (a > .5).sum(1); rows = np.where(p > .35 * p.max())[0]
    return float(rows.max() + 1)

_DIG = {}
def _glyph_groups(a, n):
    """the first n glyphs of a line image, left to right: [(x0, x1, y0, y1, mask)]"""
    m = (a > .3).astype(np.uint8)
    cnt, lab, st, _ = cv2.connectedComponentsWithStats(m)
    comps = sorted([(st[i, 0], st[i, 0] + st[i, 2], i) for i in range(1, cnt) if st[i, 4] > 8])
    groups = []
    for x0, x1, i in comps:
        if groups and x0 < groups[-1][1] - .5 * (x1 - x0): groups[-1][1] = max(groups[-1][1], x1); groups[-1][2].append(i)
        else: groups.append([x0, x1, [i]])
    out = []
    for x0, x1, ids in groups[:n]:
        mk = np.isin(lab, ids); ys = np.where(mk.any(1))[0]
        out.append((x0, x1, ys.min(), ys.max() + 1, mk))
    return out

def _split_italic(g, n):
    """cut one blob of n touching italic glyphs: deslant (x + s·(y − bottom)), then cut at ink minima"""
    X0, X1, Y0, Y1, mk = g
    ys, xs = np.nonzero(mk)
    best = None
    for sl in np.linspace(0, .5, 51):
        u = xs + sl * (ys - Y1)
        lo = u.min(); P = np.bincount((u - lo).astype(int)); Wd = len(P)
        cuts, cost = [], 0
        for i in range(1, n):
            a0, a1 = int((i / n - .2) * Wd), int((i / n + .2) * Wd)
            c = a0 + int(np.argmin(P[a0:a1])); cuts.append(c + lo + .5); cost += P[c]
        if best is None or cost < best[0]: best = (cost, sl, cuts)
    _, sl, cuts = best
    seg = np.searchsorted(np.array(cuts), xs + sl * (ys - Y1))
    out = []
    for i in range(n):
        m = np.zeros_like(mk); m[ys[seg == i], xs[seg == i]] = True
        yy, xx = np.nonzero(m)
        out.append((xx.min(), xx.max() + 1, yy.min(), yy.max() + 1, m))
    return out

def digit_lib():
    """brand-font digits cut from every mockup that shows them: char → (alpha crop, digit height)"""
    if _DIG: return _DIG
    for ssid, k, chars in CP.DIGIT_SOURCES:
        l = MAN[ssid]['lines'][k]
        a = cv2.imread(os.path.join(ROOT, l['src']), cv2.IMREAD_UNCHANGED)[:, :, 3].astype(np.float32) / 255
        gs = _glyph_groups(a, len(chars))
        if len(chars) > 1 and (gs[0][1] - gs[0][0]) > .85 * (gs[0][3] - gs[0][2]):
            gs = _split_italic(gs[0], len(chars))       # italic digits touch: one blob for the whole number
        hd = np.median([g[3] - g[2] for g in gs])
        for ch, (x0, x1, y0, y1, mk) in zip(chars, gs):
            if ch.isdigit() and ch not in _DIG:
                _DIG[ch] = ((a * mk)[y0:y1, x0:x1], hd, y1)
    return _DIG

def counter(defs, sid, a, L0, R0, l, count):
    """a number in the headline as glyph slots; the player swaps the digits while it counts up"""
    k, chars, frm = count
    gs = _glyph_groups(a[:, L0:R0], len(chars))
    hd = float(np.median([g[3] - g[2] for g in gs])); base = max(g[3] for g in gs)
    lib = digit_lib()
    for ch in '0123456789':
        src = lib.get(ch)
        if src is None: continue
        crop, sh, _ = src
        sc = hd / sh
        g = cv2.resize(crop, None, fx=sc, fy=sc, interpolation=cv2.INTER_CUBIC) if abs(sc - 1) > .01 else crop
        d = V.trace(np.pad(g, 4), up=6, smooth=.55, alphamax=.9, turd=2)
        defs.append(f'<g id="dg-{ch}"><path transform="translate({-4 - g.shape[1] / 2:.2f} {-4 - g.shape[0]:.2f})" d="{d}"/></g>')
    slots = ''
    for i, (ch, (x0, x1, y0, y1, mk)) in enumerate(zip(chars, gs)):
        cx = l['x'] + L0 + (x0 + x1) / 2; by = l['y'] + y1
        slots += f'<use class="dg" href="#{sid}-dg-{ch}" x="{cx:.2f}" y="{by:.2f}"/>'
    return (f'<g class="w num" data-to="{chars}" data-from="{frm}" data-cx="{l["x"] + L0 + (gs[0][0] + gs[-1][1]) / 2:.2f}">'
            f'<g class="numwrap">{slots}</g></g>')

def teaser_svg(tz, col):
    """step 1 text: the hook (large, accent colour) and the beat line (small), word by word"""
    from PIL import ImageFont
    hook, beat = tz; f = CP.TEASER
    font = ImageFont.truetype('/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf', f['size'])
    sp = font.getlength(' ')
    c = np.clip(col * .35 + 255 * .65, 0, 255) if col.mean() < 140 else col     # lift dark accents for the dark room
    n = len(hook); y0 = 420 - (n - 1) * f['lh'] / 2
    out, words = [], 0
    for i, line in enumerate(hook):
        ws = line.split(' '); wl = [font.getlength(w) for w in ws]
        x = W / 2 - (sum(wl) + sp * (len(ws) - 1)) / 2
        g = []
        for w, L in zip(ws, wl):
            g.append(f'<text class="tw" x="{x:.1f}" y="{y0 + i * f["lh"]:.1f}">{w}</text>'); x += L + sp; words += 1
        out.append(f'<g class="tl">{"".join(g)}</g>')
    yb = y0 + (n - 1) * f['lh'] + 32
    svg = (f'<g id="teaser" font-family="{f["family"]}" font-weight="{f["weight"]}" letter-spacing="-.4">'
           f'<g id="hook" fill="{hexc(c)}" font-size="{f["size"]}">{"".join(out)}</g>'
           f'<text id="beat" x="{W / 2}" y="{yb:.1f}" text-anchor="middle" fill="#fff" fill-opacity=".72" font-size="{f["beat"]}" font-weight="500" letter-spacing="0">{beat}</text></g>')
    return svg, dict(lines=n, words=words)


def build(sid):
    st, man = STORIES[sid], MAN[sid]
    I = cv2.imread(os.path.join(ROOT, f'source/{st["src"]}.png'))[:, :, ::-1].astype(np.float32)
    defs, body, layers = [], [], []
    hp = I - cv2.GaussianBlur(I, (0, 0), 1.2)
    # background: the mockup's own soft gradient with the art and text taken out
    bgj = os.path.join(ROOT, 'tools', 'bg', f'{sid}.json')
    if os.path.exists(bgj):                                           # live vector light (tools/bgfit.py)
        bdefs, bbody = BG.svg(json.load(open(bgj)), 'bgl')
        defs.append(bdefs); body.append(f'<g id="bg">{bbody}</g>')
    else:
        body.append(f'<g id="bg"><image href="{b64(os.path.join(ROOT, man["plate"]), "image/jpeg")}" x="0" y="0" width="{W}" height="{H}"/></g>')
    body.append(f'<rect id="dim" width="{W}" height="{H}" fill="#060408" opacity="0"/>')   # teaser: the room is dark
    objs_svg = []
    if sid in SH.SHAPES:                                              # measured geometry
        Ia = I
        front = np.zeros((H, W), bool)
        items = []
        for name, motion, spec, *more in SH.SHAPES[sid]:              # front → back
            big = SH.render(spec)
            full = cv2.resize(big.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA) > .5
            near = cv2.dilate(front.astype(np.uint8), disk(4)).astype(bool)
            known = cv2.erode(full.astype(np.uint8), disk(3)).astype(bool) & ~near
            if known.sum() < 60:                                      # thin or mostly hidden: use what shows
                known = cv2.erode(full.astype(np.uint8), disk(1)).astype(bool) & ~cv2.dilate(front.astype(np.uint8), disk(2)).astype(bool)
            items.append(dict(name=name, motion=motion, big=big, full=full, near=near, known=known,
                              parts=more[0] if more else [], comp=SH.COMPONENT.get((sid, motion))))
            front |= full
        styles = {}
        for c in {it['comp'] for it in items if it['comp']}:          # one shared style per component
            styles[c] = component_style(defs, Ia, c, [it for it in items if it['comp'] == c], hp)
        for it in items:
            name, full, near, known, big = it['name'], it['full'], it['near'], it['known'], it['big']
            path = V.trace_hi(big, SH.UP, alphamax=1.0, opttol=.4)
            if it['comp']:
                svg, box, cx, cy, err = instance(defs, name, full, path, styles[it['comp']])
            else:
                svg, box, cx, cy, err = glass(defs, Ia, name, full, path, known, near, hp)
            for sub, sspec, *opt in it['parts']:                      # parts with their own fill
                opt = opt[0] if opt else {}
                sb = SH.render(sspec) & big
                sf = cv2.resize(sb.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA) > .5
                sk = cv2.erode(sf.astype(np.uint8), disk(3)).astype(bool) & ~near
                g = V.fit_gradient(Ia, sk, sf)
                defs.append(grad_def(f'g-{name}-{sub}', g))
                pd = V.trace_hi(sb, SH.UP, opttol=.4)
                bl = opt.get('blur', 6)
                if bl:
                    defs.append(f'<filter id="fs-{name}-{sub}"><feGaussianBlur stdDeviation="{bl}"/></filter>')
                part = f'<path d="{pd}" fill="url(#g-{name}-{sub})"' + (f' filter="url(#fs-{name}-{sub})"' if bl else '') + '/>'
                if opt.get('rim'):
                    part += f'<path d="{pd}" fill="none" stroke="#fff" stroke-opacity="{opt["rim"]}" stroke-width="1.6"/>'
                svg = svg.replace('<rect x=', part + '<rect x=', 1)        # over the fill and glows, under the grain
            D = int(np.hypot(box[2] - box[0], box[3] - box[1])) + 40
            gl = (f'<g class="gl" clip-path="url(#c-{name})"><g transform="rotate(22 {cx:.0f} {cy:.0f})">'
                  f'<rect id="gl-{name}" class="sweep" x="{box[0] - 110}" y="{cy - D / 2:.0f}" width="80" height="{D}" fill="url(#glint)"/></g></g>')
            bl = SH.BLUR.get((sid, name))
            if bl:
                defs.append(f'<filter id="dof-{name}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="{bl}"/></filter>')
                svg = f'<g filter="url(#dof-{name})">{svg}</g>'
            objs_svg.append((name, f'<g id="o-{name}" class="ob">{svg}{gl}</g>'))
            layers.append(dict(id=f'o-{name}', name=name, motion=it['motion'], box=box, cx=cx, cy=cy, err=round(err, 1),
                               glint=dict(id=f'gl-{name}', travel=box[2] - box[0] + 220)))
    elif st['art'] and sid in OB.OBJECTS:                              # automatic (to be replaced)
        cfg = OB.OBJECTS[sid]
        Ia, extra = OB.hands(I, cfg, inpaint) if 'hands' in cfg else (I, [])
        objs = OB.segment(Ia, st['art'][0], st['art'][1], cfg)
        front = np.zeros((H, W), bool)
        for name, motion, m in objs:
            m = cv2.erode(m.astype(np.uint8), disk(1)).astype(bool)
            under = cv2.dilate(front.astype(np.uint8), disk(3)).astype(bool)
            near = cv2.dilate(front.astype(np.uint8), disk(5)).astype(bool)
            full = complete(m, under, name in cfg.get('nohull', ()))
            din = cv2.distanceTransform(full.astype(np.uint8), cv2.DIST_L2, 5)
            known = m & ~near & (din > 3)
            path = V.trace(full, smooth=1.2)
            svg, box, cx, cy, err = glass(defs, Ia, name, full, path, known, near, hp)
            objs_svg.append((name, f'<g id="o-{name}" class="ob">{svg}</g>'))
            layers.append(dict(id=f'o-{name}', name=name, motion=motion, box=box, cx=cx, cy=cy, err=round(err, 1)))
            front |= m
    body.append('<g id="art">' + ''.join(svg for _, svg in reversed(objs_svg)) + '</g>')   # back → front
    layers.reverse()
    # headlines: vector letters traced from the mockup, one path per word
    lines = []
    cp = CP.COPY.get(sid, {})
    subs = [k for k, l in enumerate(man['lines']) if l['kind'] == 'sub']
    acc_col = None
    for k, l in enumerate(man['lines']):
        im = cv2.imread(os.path.join(ROOT, l['src']), cv2.IMREAD_UNCHANGED).astype(np.float32)
        a = im[:, :, 3] / 255.
        col = im[:, :, :3][a > .9].mean(0)[::-1] if (a > .9).any() else np.array([255, 255, 255.])
        if l['kind'] == 'acc' and acc_col is None: acc_col = col
        if l['kind'] in ('acc', 'h'):
            ws = l.get('words') or [[0, l['w']]]
            words = []
            for j, (w0, w1) in enumerate(ws):
                L0 = 0 if j == 0 else (ws[j - 1][1] + w0) // 2
                R0 = l['w'] if j == len(ws) - 1 else (w1 + ws[j + 1][0]) // 2
                sub = np.zeros_like(a); sub[:, L0:R0] = a[:, L0:R0]
                if cp.get('count') and cp['count'][0] == k and j == 0:          # a number that counts up
                    words.append(counter(defs, sid, a, L0, R0, l, cp['count']))
                    continue
                d = V.trace(np.pad(sub, 4), up=6, smooth=.55, alphamax=.9, turd=2)
                words.append(f'<g transform="translate({l["x"] - 4} {l["y"] - 4})"><path class="w" d="{d}"/></g>')
            defs.append(f'<clipPath id="cl{k}"><rect x="{l["x"] - 6}" y="{l["y"] - 3}" width="{l["w"] + 12}" height="{l["h"] + 6}"/></clipPath>')
            clip = '' if l['kind'] == 'acc' else f' clip-path="url(#cl{k})"'      # the accent line snaps in scaled, unclipped
            body.append(f'<g id="t{k}" class="tx {l["kind"]}"{clip} fill="{hexc(col)}">{"".join(words)}</g>')
            lines.append(dict(id=f't{k}', kind=l['kind'], box=[l['x'], l['y'], l['w'], l['h']], words=len(words)))
        elif cp.get('sub') and l['kind'] == 'sub' and subs.index(k) < len(cp['sub']):
            txt = cp['sub'][subs.index(k)]
            y = l['y'] + baseline(a)
            f = CP.SUB
            if '{n}' in txt:
                txt = txt.replace('{n}', f'<tspan class="n" data-to="{cp["n"]}">{cp["n"]}</tspan>')
            body.append(f'<g id="t{k}" class="tx sub"><text x="{W / 2}" y="{y:.1f}" text-anchor="middle" fill="#fff" style="font-variant-numeric:tabular-nums" '
                        f'font-family="{f["family"]}" font-size="{f["size"]}" font-weight="{f["weight"]}" letter-spacing="{f["spacing"]}">{txt}</text></g>')
            lines.append(dict(id=f't{k}', kind='sub', box=[l['x'], l['y'], l['w'], l['h']], text=cp['sub'][subs.index(k)]))
        else:
            body.append(f'<g id="t{k}" class="tx {l["kind"]}"><image href="{b64(os.path.join(ROOT, l["src"]), "image/png")}" x="{l["x"]}" y="{l["y"]}" width="{l["w"]}" height="{l["h"]}"/></g>')
            lines.append(dict(id=f't{k}', kind=l['kind'], box=[l['x'], l['y'], l['w'], l['h']]))
    teaser = None
    if cp.get('teaser'):
        tsvg, teaser = teaser_svg(cp['teaser'], acc_col if acc_col is not None else np.array([255, 255, 255.]))
        body.append(tsvg)
    # film grain over everything (it jitters, so even a still frame is alive)
    body.append(f'<rect id="grainfx" x="-80" y="-80" width="{W + 160}" height="{H + 160}" fill="url(#grain)" opacity=".3" style="mix-blend-mode:overlay;pointer-events:none"/>')
    rng = np.random.default_rng(3)
    tile = np.clip(128 + rng.standard_normal((160, 160)) * 60, 0, 255).astype(np.uint8)
    tmp = os.path.join(ROOT, 'tools', '_grain.png'); cv2.imwrite(tmp, tile)
    defs.insert(0, '<linearGradient id="glint" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/>'
                   '<stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>')
    defs.insert(0, f'<pattern id="grain" patternUnits="userSpaceOnUse" width="80" height="80"><image href="{b64(tmp, "image/png")}" width="80" height="80"/></pattern>')
    os.remove(tmp)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><defs>{"".join(defs)}</defs>{"".join(body)}</svg>')
    svg = svg.replace('id="', f'id="{sid}-').replace('url(#', f'url(#{sid}-')   # ids stay unique when scenes share a page
    od = os.path.join(OUTD, sid); os.makedirs(od, exist_ok=True)
    open(os.path.join(od, 'scene.svg'), 'w').write(svg)
    meta = dict(id=sid, objects=layers, lines=lines, teaser=teaser)
    json.dump(meta, open(os.path.join(od, 'scene.json'), 'w'), indent=1, ensure_ascii=False)
    print(sid, [(l['name'], l['err']) for l in layers])
    return svg, meta


def bundle():
    """stories/bundle.js: every scene + timeline + content, so index.html also works from file://"""
    out = ['// generated by tools/scene.py — do not edit; edit stories/<id>/*.json and rebuild\nwindow.WRAPPED = {']
    for sid in STORIES:
        d = os.path.join(OUTD, sid)
        if not os.path.exists(os.path.join(d, 'scene.svg')): continue
        e = dict(scene=json.load(open(os.path.join(d, 'scene.json'))))
        e['scene']['svg'] = open(os.path.join(d, 'scene.svg')).read()
        for k in ('timeline', 'content'):
            f = os.path.join(d, k + '.json')
            if os.path.exists(f): e[k] = json.load(open(f))
        out.append(f'  {json.dumps(sid)}: {json.dumps(e, ensure_ascii=False)},')
    out.append('};\n')
    open(os.path.join(OUTD, 'bundle.js'), 'w').write('\n'.join(out))


if __name__ == '__main__':
    for sid in (sys.argv[1].split(',') if len(sys.argv) > 1 else STORIES):
        build(sid)
    bundle()
