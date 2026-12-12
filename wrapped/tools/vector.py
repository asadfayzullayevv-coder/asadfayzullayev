"""Turns masks from the mockups into clean vector paths (potrace) and fits glass fills."""
import numpy as np, cv2, potrace

def trace_hi(big, up, alphamax=1.0, turd=8, opttol=.2):
    """trace an already high-resolution bool mask (up× the mockup) → path in 1x coordinates"""
    bm = potrace.Bitmap(~big.astype(bool))
    pl = bm.trace(turdsize=turd * up * up // 4, alphamax=alphamax, opticurve=True, opttolerance=opttol)
    f = lambda p: f'{p.x / up:.2f} {p.y / up:.2f}'
    out = []
    for c in pl:
        out.append(f'M{f(c.start_point)}')
        for s in c.segments:
            out.append(f'L{f(s.c)}L{f(s.end_point)}' if s.is_corner else f'C{f(s.c1)} {f(s.c2)} {f(s.end_point)}')
        out.append('Z')
    return ''.join(out)


def trace(mask, up=4, smooth=1.0, alphamax=1.0, turd=8, opttol=.2):
    """bool/float mask (1x) → SVG path data in 1x coordinates. The mask is upsampled and
    smoothed first, so the outline follows the anti-aliased edge, not the pixel stairs."""
    m = mask.astype(np.float32)
    if smooth:
        m = cv2.GaussianBlur(m, (0, 0), smooth)
    big = cv2.resize(m, None, fx=up, fy=up, interpolation=cv2.INTER_CUBIC) > .5
    bm = potrace.Bitmap(~big)                     # potracer traces the False pixels
    pl = bm.trace(turdsize=turd * up * up // 4, alphamax=alphamax, opticurve=True, opttolerance=opttol)
    f = lambda p: f'{p.x / up:.2f} {p.y / up:.2f}'
    out = []
    for c in pl:
        out.append(f'M{f(c.start_point)}')
        for s in c.segments:
            if s.is_corner:
                out.append(f'L{f(s.c)}L{f(s.end_point)}')
            else:
                out.append(f'C{f(s.c1)} {f(s.c2)} {f(s.end_point)}')
        out.append('Z')
    return ''.join(out)


def smooth_field(I, known, sigma=4):
    """normalised Gaussian smoothing of the colours inside `known` (removes grain and thin lines)"""
    w = known.astype(np.float32)
    num = cv2.GaussianBlur(I * w[..., None], (0, 0), sigma)
    den = cv2.GaussianBlur(w, (0, 0), sigma)[..., None]
    return num / np.maximum(den, 1e-4)


def fit_gradient(I, known, full, nstops=6):
    """best linear or radial gradient (in 1x coordinates) for the colours of an object.
    returns dict(kind, x1,y1,x2,y2 | cx,cy,r, stops=[(offset, rgb)], err)"""
    F = smooth_field(I, known, 3)
    ys, xs = np.where(known)
    if len(xs) < 20:
        c = I[full].mean(0)
        return dict(kind='solid', stops=[(0, c), (1, c)], err=0)
    if len(xs) > 6000:
        k = np.random.default_rng(0).choice(len(xs), 6000, replace=False); xs, ys = xs[k], ys[k]
    C = F[ys, xs]
    best = None
    fy, fx = np.where(full)
    def stops_for(t):                                     # t in 0..1 per sample
        b = np.clip((t * (nstops - 1)).round().astype(int), 0, nstops - 1)
        st = []
        for i in range(nstops):
            sel = b == i
            if sel.any(): st.append((i / (nstops - 1), C[sel].mean(0)))
        pred = np.array([dict(st).get(i / (nstops - 1), None) if False else None for i in range(0)])
        # residual: piecewise-linear interpolation between stops
        offs = np.array([o for o, _ in st]); cols = np.array([c for _, c in st])
        P = np.stack([np.interp(t, offs, cols[:, ch]) for ch in range(3)], 1)
        return st, float(np.abs(P - C).mean())
    for th in np.radians(np.arange(0, 180, 10)):
        d = np.array([np.cos(th), np.sin(th)])
        pa = fx * d[0] + fy * d[1]; lo, hi = pa.min(), pa.max()
        t = (xs * d[0] + ys * d[1] - lo) / max(hi - lo, 1)
        st, e = stops_for(t)
        if best is None or e < best['err']:
            cx, cy = (fx.min() + fx.max()) / 2, (fy.min() + fy.max()) / 2
            best = dict(kind='linear', x1=float(fx.mean() + d[0] * (lo - (fx.mean() * d[0] + fy.mean() * d[1]))),
                        y1=float(fy.mean() + d[1] * (lo - (fx.mean() * d[0] + fy.mean() * d[1]))),
                        x2=float(fx.mean() + d[0] * (hi - (fx.mean() * d[0] + fy.mean() * d[1]))),
                        y2=float(fy.mean() + d[1] * (hi - (fx.mean() * d[0] + fy.mean() * d[1]))), stops=st, err=e)
    x0, x1_, y0, y1_ = fx.min(), fx.max(), fy.min(), fy.max()
    for gx in np.linspace(x0, x1_, 7):
        for gy in np.linspace(y0, y1_, 7):
            r = np.sqrt((fx - gx) ** 2 + (fy - gy) ** 2).max()
            t = np.sqrt((xs - gx) ** 2 + (ys - gy) ** 2) / r
            st, e = stops_for(t)
            if e < best['err'] * .9:
                best = dict(kind='radial', cx=float(gx), cy=float(gy), r=float(r), stops=st, err=e)
    return best


def rim_strength(I, F, band):
    """how bright the light rim is, relative to the fill (0..1), on the band pixels"""
    L = lambda a: a[..., 0] * .299 + a[..., 1] * .587 + a[..., 2] * .114
    Lr = cv2.dilate(L(I), np.ones((3, 3), np.uint8))
    Lf = L(F)
    return np.clip((Lr - Lf) / np.maximum(255 - Lf, 20), 0, 1) * band


def render_gradient(g, H, W):
    """the gradient dict of fit_gradient as an H×W×3 image"""
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
    if g['kind'] == 'linear':
        dx, dy = g['x2'] - g['x1'], g['y2'] - g['y1']
        t = ((xs - g['x1']) * dx + (ys - g['y1']) * dy) / max(dx * dx + dy * dy, 1e-6)
    elif g['kind'] == 'radial':
        t = np.sqrt((xs - g['cx']) ** 2 + (ys - g['cy']) ** 2) / g['r']
    else:
        t = np.zeros((H, W), np.float32)
    t = np.clip(t, 0, 1)
    offs = np.array([o for o, _ in g['stops']]); cols = np.array([c for _, c in g['stops']])
    return np.stack([np.interp(t, offs, cols[:, ch]) for ch in range(3)], -1).astype(np.float32)


BLOB_T = np.linspace(0, 1, 6)
BLOB_O = np.exp(-3.2 * BLOB_T ** 2) * (BLOB_T < 1)


def fit_blobs(I, known, full, g, n=2):
    """soft glows on top of the base gradient where the mockup is lit from inside (radial, Gaussian falloff)"""
    H, W = known.shape
    F = smooth_field(I, known, 3)
    cur = render_gradient(g, H, W)
    err0 = np.abs(cur - F)[known].mean()
    blobs = []
    ys, xs = np.mgrid[0:H, 0:W]
    for _ in range(n):
        R = (F - cur); mag = np.abs(R).sum(2)
        num = cv2.GaussianBlur(np.where(known, mag, 0).astype(np.float32), (0, 0), 8)
        den = cv2.GaussianBlur(known.astype(np.float32), (0, 0), 8)
        M = np.where(den > .5, num / np.maximum(den, 1e-6), 0)
        py, px = np.unravel_index(np.argmax(M), M.shape)
        if M[py, px] < 18: break
        d = np.sqrt((xs - px) ** 2 + (ys - py) ** 2)
        best = None
        col = smooth_field(I, known, 6)[py, px]
        for r in np.arange(20, max(H, W), 8):
            if r > 1.6 * np.sqrt(full.sum()): break
            o = np.interp(d / r, BLOB_T, BLOB_O)[..., None]
            comp = cur * (1 - o) + col * o
            e = np.abs(comp - F)[known].mean()
            if best is None or e < best[0]: best = (e, r, comp)
        e, r, comp = best
        if e > np.abs(cur - F)[known].mean() * .93: break
        blobs.append(dict(cx=float(px), cy=float(py), r=float(r), color=col))
        cur = comp
    return blobs, float(err0), float(np.abs(cur - F)[known].mean())
