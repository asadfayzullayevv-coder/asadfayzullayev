"""Rebuild a story background as live vector light: a dark base colour plus soft elliptical
glows (Gaussian light, drawn in SVG as ellipses with a radial gradient, added with
mix-blend-mode: plus-lighter). The glows are fitted to the mockup pixels that are not covered
by objects, text or UI, so the hidden area behind the illustration is filled by the model
itself instead of an inpaint. Each glow can then move on its own (sway, drift, breathe).

    fit(sid, n) -> dict(base, glows=[dict(cx, cy, sx, sy, a, c), ...], err)
"""
import numpy as np, cv2
from scipy.optimize import least_squares

DS = 6          # fit on a 1/DS grid

def model(p, X, Y, n, base):
    out = np.repeat(base[None, None], X.shape[0] * X.shape[1], 0).reshape(X.shape + (3,)).copy()
    for i in range(n):
        cx, cy, lsx, lsy, a, r, g, b = p[i * 8:(i + 1) * 8]
        ca, sa = np.cos(a), np.sin(a)
        u = (X - cx) * ca + (Y - cy) * sa
        v = -(X - cx) * sa + (Y - cy) * ca
        k = np.exp(-.5 * ((u / np.exp(lsx)) ** 2 + (v / np.exp(lsy)) ** 2))
        out += k[..., None] * np.array([r, g, b])
    return out

def fit(I, known, n=20, seed_sigma=22, iters=3):
    """I: HxWx3 RGB float 0..1 (1x mockup), known: HxW bool (pixels to trust)"""
    H, W = known.shape
    Is = cv2.resize(I, (W // DS, H // DS), interpolation=cv2.INTER_AREA)
    ks = cv2.resize(known.astype(np.float32), (W // DS, H // DS), interpolation=cv2.INTER_AREA) > .98
    ys, xs = np.mgrid[0:Is.shape[0], 0:Is.shape[1]]
    X = (xs + .5) * DS; Y = (ys + .5) * DS
    base = np.percentile(Is[ks], 3, axis=0)
    p = []
    # greedy seeding at residual peaks (smoothed, known pixels only)
    for i in range(n):
        R = Is - (model(np.array(p), X, Y, len(p) // 8, base) if p else base)
        L = R.sum(2)
        num = cv2.GaussianBlur(np.where(ks, L, 0).astype(np.float32), (0, 0), 3)
        den = cv2.GaussianBlur(ks.astype(np.float32), (0, 0), 3)
        Lm = np.where(den > .3, num / np.maximum(den, 1e-6), -9)
        y, x = np.unravel_index(np.argmax(Lm), Lm.shape)
        c = np.clip(R[y, x], 0, 1)
        p += [X[y, x], Y[y, x], np.log(seed_sigma), np.log(seed_sigma * 2), 0., *c]
    p = np.array(p, float)
    lo, hi = [], []
    for i in range(n):
        lo += [-120, -120, np.log(6), np.log(6), -np.pi, 0, 0, 0]
        hi += [W + 120, H + 120, np.log(400), np.log(700), np.pi, 1, 1, 1]
    lo, hi = np.array(lo), np.array(hi)
    p = np.clip(p, lo + 1e-6, hi - 1e-6)
    m = ks.ravel()

    def res(q):
        return (model(q, X, Y, n, base) - Is).reshape(-1, 3)[m].ravel()

    sol = least_squares(res, p, bounds=(lo, hi), x_scale='jac', max_nfev=60 * iters)
    p = sol.x
    err = np.abs(res(p)).mean() * 255
    glows = []
    for i in range(n):
        cx, cy, lsx, lsy, a, r, g, b = p[i * 8:(i + 1) * 8]
        if max(r, g, b) < .01: continue
        glows.append(dict(cx=float(cx), cy=float(cy), sx=float(np.exp(lsx)), sy=float(np.exp(lsy)),
                          a=float(np.degrees(a)), c=[float(r), float(g), float(b)]))
    return dict(base=[float(v) for v in base], glows=glows, err=float(err), p=p, n=n)

def render(f, W=390, H=852):
    ys, xs = np.mgrid[0:H, 0:W]
    return np.clip(model(f['p'], xs + .5, ys + .5, f['n'], np.array(f['base'])), 0, 1)

def svg(f, pid, W=390, H=852):
    """defs + body for the glows; one radial gradient per colour"""
    hx = lambda c: '#%02x%02x%02x' % tuple(int(round(min(max(v, 0), 1) * 255)) for v in c)
    stops = [(t, np.exp(-.5 * (3 * t) ** 2)) for t in np.linspace(0, 1, 9)]
    defs, body = [], [f'<rect width="{W}" height="{H}" fill="{hx(f["base"])}"/>']
    for i, g in enumerate(f['glows']):
        gid = f'{pid}-bgg{i}'
        st = ''.join(f'<stop offset="{t:.3f}" stop-color="{hx(g["c"])}" stop-opacity="{0 if t == 1 else o:.3f}"/>' for t, o in stops)
        defs.append(f'<radialGradient id="{gid}">{st}</radialGradient>')
        body.append(f'<g class="glow" id="{pid}-glow{i}" style="mix-blend-mode:plus-lighter">'
                    f'<ellipse cx="{g["cx"]:.1f}" cy="{g["cy"]:.1f}" rx="{3 * g["sx"]:.1f}" ry="{3 * g["sy"]:.1f}" '
                    f'transform="rotate({g["a"]:.1f} {g["cx"]:.1f} {g["cy"]:.1f})" fill="url(#{gid})"/></g>')
    return ''.join(defs), ''.join(body)
