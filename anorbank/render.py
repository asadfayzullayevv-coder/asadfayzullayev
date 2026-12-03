#!/usr/bin/env python3
"""Anorbank "Live Stitches" -- 7 s keynote craftsmanship film.

3840x2160, 60 fps, exactly 420 frames. Built only from the pixels of
source.mp4 (1080x2340, 60 fps, 120 frames):

  0.0-2.0 s  the original animation, frame for frame, at original speed
  2.0-5.5 s  slow-motion replay (optical-flow in-betweens of the real
             frames) while a macro camera pushes in and tracks the
             knitting front up to the crown
  5.5-7.0 s  pull back to the finished winter design and hold

Usage:
  python3 render.py prep              # decode source, compute optical flow
  python3 render.py stills 150 260    # write chosen frames as PNG
  python3 render.py render            # encode the film
"""
import math
import os
import subprocess
import sys
from multiprocessing import Pool

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "source.mp4")
OUT = os.path.join(HERE, "anorbank_live_stitches_keynote_4k60.mp4")
CACHE = os.environ.get("ANOR_CACHE", os.path.join(HERE, ".cache"))

W, H, FPS, NF = 3840, 2160, 60, 420
SW, SH, SN = 1080, 2340, 120
S0 = 1820 / 2340                      # home framing: screen is 840x1820 px
SCR_W, SCR_H = 840, 1820
SCR_X, SCR_Y = (W - SCR_W) // 2, (H - SCR_H) // 2
OCX, OCY = W / 2 - 0.5, H / 2 - 0.5
HOME_CX, HOME_CY = (SW - 1) / 2, (SH - 1) / 2
L0 = math.log(S0)
FOCAL = 1.25 * W                      # lens focal length in output px
RADIUS = 140                          # display corner radius, source px
FLOW_K0 = 4                           # first frame used by the replay
GAMMA = 2.2


# ---------------------------------------------------------------- easing

def bezier(x1, y1, x2, y2):
    """CSS-style cubic-bezier easing."""
    def f(u):
        if u <= 0.0:
            return 0.0
        if u >= 1.0:
            return 1.0
        lo, hi, s = 0.0, 1.0, u
        for _ in range(40):
            x = 3 * (1 - s) ** 2 * s * x1 + 3 * (1 - s) * s * s * x2 + s ** 3
            if x < u:
                lo = s
            else:
                hi = s
            s = 0.5 * (lo + hi)
        return 3 * (1 - s) ** 2 * s * y1 + 3 * (1 - s) * s * s * y2 + s ** 3
    return f


IN_OUT = bezier(0.45, 0.0, 0.25, 1.0)      # push-in
GLIDE = bezier(0.35, 0.0, 0.45, 1.0)       # tracking / creep
SETTLE = bezier(0.50, 0.0, 0.10, 1.0)      # pull-out, long soft landing
SOFT = bezier(0.40, 0.0, 0.20, 1.0)


class Track:
    """Additive layered moves: value = start + sum(delta * ease(u))."""

    def __init__(self, start, moves):
        self.start, self.moves = start, moves

    def __call__(self, t):
        v = self.start
        for t0, t1, delta, ease in self.moves:
            v += delta * ease((t - t0) / (t1 - t0))
        return v


def hermite(keys):
    def f(t):
        if t <= keys[0][0]:
            return keys[0][1]
        for (t0, p0, m0), (t1, p1, m1) in zip(keys, keys[1:]):
            if t <= t1:
                h = t1 - t0
                u = (t - t0) / h
                return ((2 * u ** 3 - 3 * u ** 2 + 1) * p0 + (u ** 3 - 2 * u ** 2 + u) * h * m0
                        + (-2 * u ** 3 + 3 * u ** 2) * p1 + (u ** 3 - u ** 2) * h * m1)
        return keys[-1][1]
    return f


def smoothstep(e0, e1, x):
    u = min(max((x - e0) / (e1 - e0), 0.0), 1.0)
    return u * u * (3 - 2 * u)


# ------------------------------------------------------------ timeline

# Replay clock: source frame index as a function of film time, in source
# frames and source frames per second (60 = original speed). Speed ramps
# from ~0.3x into ~0.17x slow motion, then back up through ~1.6x and lands
# on the final frame at 6.62 s.
K_OF_T = hermite([
    (2.00, 5.0, 19.2),
    (2.60, 13.4, 10.2),
    (4.90, 36.9, 10.2),
    (5.50, 44.0, 15.0),
    (6.62, 119.0, 0.0),
])

DISSOLVE = (2.0, 2.45)  # finished frame -> replay

# Camera (source-pixel centre, log zoom, tilt in degrees).
CAM_L = Track(L0, [
    (2.00, 3.90, 1.72, IN_OUT),     # push in to the base of the logo
    (3.40, 5.50, 0.30, GLIDE),      # slow macro creep
    (5.50, 6.80, -2.02, SETTLE),    # pull back to home
])
CAM_CY = Track(HOME_CY, [
    (2.00, 3.50, 175.0, IN_OUT),
    (3.00, 5.45, -440.0, GLIDE),    # follow the knitting front upward
    (5.50, 6.80, 265.0, SETTLE),
])
CAM_CX = Track(HOME_CX, [
    (2.00, 3.60, -18.0, IN_OUT),
    (3.20, 5.50, 40.0, GLIDE),
    (5.50, 6.80, -22.0, SETTLE),
])
CAM_TILT = Track(0.0, [
    (2.20, 3.80, 9.0, SOFT),
    (5.50, 6.60, -9.0, SOFT),
])

# Knitting front (top of the white yarn, source px) measured per frame.
_FRONT_K = [6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42]
_FRONT_Y = [1463, 1444, 1403, 1386, 1378, 1355, 1329, 1277, 1233, 1169, 1118, 1072,
            1025, 939, 916, 871, 859, 837, 816]


def front_y(k):
    """Focal row: just behind the needle line while knitting, then the crown."""
    lag = 85.0 - 55.0 * smoothstep(38.0, 46.0, k)
    return float(np.interp(k, _FRONT_K, _FRONT_Y)) + lag


def content_k(t, n=None):
    if n is not None and n < SN:
        return float(n)
    if t < 2.0:
        return t * FPS
    return min(K_OF_T(t), SN - 1.0)


def camera(t):
    if t <= 2.0 or t >= 6.80:
        return HOME_CX, HOME_CY, L0, 0.0
    return CAM_CX(t), CAM_CY(t), CAM_L(t), CAM_TILT(t)


def homography(cx, cy, L, tilt_deg):
    """Source px -> output px for a camera on a (possibly tilted) plane."""
    s = math.exp(L)
    th = math.radians(tilt_deg)
    sn, cs = math.sin(th), math.cos(th)
    q = sn * s / FOCAL
    wrow = np.array([0.0, -q, 1.0 + cy * q])
    urow = np.array([s, 0.0, -s * cx]) + OCX * wrow
    vrow = np.array([0.0, s * cs, -s * cs * cy]) + OCY * wrow
    return np.stack([urow, vrow, wrow])


def project(M, x, y):
    p = M @ np.array([x, y, 1.0])
    return p[0] / p[2], p[1] / p[2]


def scale_from(a):
    """Matrix mapping pixel coords of an image downscaled by `a` to source px."""
    o = 0.5 / a - 0.5
    return np.array([[1 / a, 0, o], [0, 1 / a, o], [0, 0, 1.0]])


# ------------------------------------------------------------ assets

def rounded_mask(w, h, r, ss=4):
    m = np.zeros((h * ss, w * ss), np.uint8)
    rr = int(r * ss)
    cv2.rectangle(m, (rr, 0), (w * ss - 1 - rr, h * ss - 1), 255, -1)
    cv2.rectangle(m, (0, rr), (w * ss - 1, h * ss - 1 - rr), 255, -1)
    for cx, cy in [(rr, rr), (w * ss - 1 - rr, rr), (rr, h * ss - 1 - rr),
                   (w * ss - 1 - rr, h * ss - 1 - rr)]:
        cv2.circle(m, (cx, cy), rr, 255, -1, lineType=cv2.LINE_AA)
    return cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0


def to_lin(img_u8):
    return np.power(img_u8.astype(np.float32) / 255.0, GAMMA)


def to_srgb(lin):
    return np.power(np.clip(lin, 0.0, 1.0), 1.0 / GAMMA)


class Assets:
    def __init__(self):
        self.frames = np.load(os.path.join(CACHE, "frames.npy"), mmap_mode="r")
        self.flows = np.load(os.path.join(CACHE, "flows.npy"), mmap_mode="r")
        self.mask_full = rounded_mask(SW, SH, RADIUS)
        self.mask_small = rounded_mask(SCR_W, SCR_H, RADIUS * S0)
        yy, xx = np.mgrid[0:SH, 0:SW].astype(np.float32)
        self.grid = (xx, yy)
        self.lin_cache = {}

        # Backdrop: near-black with a warm centre, in linear light.
        y, x = np.mgrid[0:H, 0:W].astype(np.float32)
        r = np.sqrt(((x - OCX) / (0.62 * W)) ** 2 + ((y - OCY - 0.05 * H) / (0.62 * W)) ** 2)
        g = np.clip(1.0 - r, 0.0, 1.0) ** 1.6
        inner = to_lin(np.array([[[12, 8, 14]]], np.uint8))[0, 0]   # BGR
        outer = to_lin(np.array([[[4, 3, 4]]], np.uint8))[0, 0]
        self.backdrop = (outer + (inner - outer) * g[..., None]).astype(np.float32)
        self.vig_r = (np.sqrt((x - OCX) ** 2 + (y - OCY) ** 2) / math.hypot(OCX, OCY)).astype(np.float32)
        self.xs = x[0]
        self.ys = y[:, 0]

        # Soft burgundy spill from the screen, as a blurred sprite (1/8 res).
        self.glow_a = 1 / 8
        pad = 700
        gw, gh = int((SW + 2 * pad) * self.glow_a), int((SH + 2 * pad) * self.glow_a)
        spr = np.zeros((gh, gw), np.float32)
        p = int(pad * self.glow_a)
        spr[p:p + int(SH * self.glow_a), p:p + int(SW * self.glow_a)] = 1.0
        spr = cv2.GaussianBlur(spr, (0, 0), 230 * self.glow_a)
        self.glow_sprite = spr / spr.max()
        self.glow_pad = pad
        self.glow_col = (to_lin(np.array([[[40, 14, 108]]], np.uint8))[0, 0] * 0.16).astype(np.float32)

    # -- content -----------------------------------------------------
    def frame_lin(self, i):
        if i not in self.lin_cache:
            if len(self.lin_cache) > 6:
                self.lin_cache.pop(next(iter(self.lin_cache)))
            self.lin_cache[i] = to_lin(np.asarray(self.frames[i]))
        return self.lin_cache[i]

    def content(self, k):
        """Linear-light source frame at fractional index k (flow in-between)."""
        i = int(math.floor(k + 1e-6))
        f = k - i
        if f < 1e-3 or i >= SN - 1:
            return self.frame_lin(min(i, SN - 1))
        if f > 1 - 1e-3:
            return self.frame_lin(i + 1)
        A, B = self.frame_lin(i), self.frame_lin(i + 1)
        fl = self.flows[i - FLOW_K0].astype(np.float32)
        f01, f10 = fl[0], fl[1]
        ft0 = -(1 - f) * f * f01 + f * f * f10
        ft1 = (1 - f) * (1 - f) * f01 - f * (1 - f) * f10
        xx, yy = self.grid
        wa = cv2.remap(A, xx + ft0[..., 0], yy + ft0[..., 1], cv2.INTER_CUBIC,
                       borderMode=cv2.BORDER_REFLECT)
        wb = cv2.remap(B, xx + ft1[..., 0], yy + ft1[..., 1], cv2.INTER_CUBIC,
                       borderMode=cv2.BORDER_REFLECT)
        # trust each side where its forward/backward flows agree (occlusions)
        ea = np.linalg.norm(f01 + cv2.remap(f10, xx + f01[..., 0], yy + f01[..., 1],
                                            cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE), axis=2)
        eb = np.linalg.norm(f10 + cv2.remap(f01, xx + f10[..., 0], yy + f10[..., 1],
                                            cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE), axis=2)
        va = (1 - f) * np.exp(-cv2.remap(ea, xx + ft0[..., 0], yy + ft0[..., 1], cv2.INTER_LINEAR,
                                         borderMode=cv2.BORDER_REPLICATE) / 2.0)
        vb = f * np.exp(-cv2.remap(eb, xx + ft1[..., 0], yy + ft1[..., 1], cv2.INTER_LINEAR,
                                   borderMode=cv2.BORDER_REPLICATE) / 2.0)
        den = va + vb
        va = np.where(den > 1e-4, va / np.maximum(den, 1e-4), 1 - f)[..., None]
        return np.clip(va * wa + (1 - va) * wb, 0.0, 1.0)

    def finish(self, lin, m):
        """Macro look in source space: fine detail + raking yarn relief."""
        if m <= 0.01:
            return lin
        srgb = to_srgb(lin)
        blur = cv2.GaussianBlur(srgb, (0, 0), 1.1)
        srgb = np.clip(srgb + 0.55 * m * (srgb - blur), 0.0, 1.0)
        lum = cv2.cvtColor(srgb, cv2.COLOR_BGR2GRAY)
        lum = cv2.GaussianBlur(lum, (0, 0), 0.9)
        gx = cv2.Sobel(lum, cv2.CV_32F, 1, 0, ksize=3) / 8.0
        gy = cv2.Sobel(lum, cv2.CV_32F, 0, 1, ksize=3) / 8.0
        # soft-limit slopes so the logo outline is not embossed
        gx = 0.09 * np.tanh(gx / 0.09)
        gy = 0.09 * np.tanh(gy / 0.09)
        hk = 4.0
        nx, ny = -hk * gx, -hk * gy
        lx, ly, lz = -0.48, -0.62, 0.62
        ln = math.sqrt(lx * lx + ly * ly + lz * lz)
        lx, ly, lz = lx / ln, ly / ln, lz / ln
        shade = (nx * lx + ny * ly + lz) / (np.sqrt(nx * nx + ny * ny + 1.0) * lz)
        shade = 1.0 + 0.6 * m * np.clip(shade - 1.0, -0.35, 0.35)
        return np.power(srgb, GAMMA) * shade[..., None]

    # -- compositing ---------------------------------------------------
    def warp_screen(self, lin, M, interp):
        """Premultiplied BGRA screen warped into the 4K frame."""
        s = math.hypot(M[0, 0], M[1, 0]) / max(M[2, 2], 1e-6)
        if s < 1.0:
            small = cv2.resize(lin, (SCR_W, SCR_H), interpolation=cv2.INTER_AREA)
            src = np.dstack([small * self.mask_small[..., None], self.mask_small])
            Mx = M @ scale_from(S0)
        else:
            src = np.dstack([lin * self.mask_full[..., None], self.mask_full])
            Mx = M
        out = cv2.warpPerspective(src, Mx, (W, H), flags=interp,
                                  borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        return out

    def static_screen(self, lin):
        small = cv2.resize(lin, (SCR_W, SCR_H), interpolation=cv2.INTER_AREA)
        out = np.zeros((H, W, 4), np.float32)
        out[SCR_Y:SCR_Y + SCR_H, SCR_X:SCR_X + SCR_W, :3] = small * self.mask_small[..., None]
        out[SCR_Y:SCR_Y + SCR_H, SCR_X:SCR_X + SCR_W, 3] = self.mask_small
        return out

    def glow(self, M):
        a = self.glow_a
        pad = self.glow_pad
        # sprite px -> source px
        S = np.array([[1 / a, 0, -pad], [0, 1 / a, -pad], [0, 0, 1.0]])
        D = np.array([[a, 0, 0], [0, a, 0], [0, 0, 1.0]])   # output px -> low-res
        g = cv2.warpPerspective(self.glow_sprite, D @ M @ S, (int(W * a), int(H * a)),
                                flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
        g = cv2.resize(g, (W, H), interpolation=cv2.INTER_CUBIC)
        return np.clip(g, 0.0, 1.0)


A = None


def init_worker():
    global A
    cv2.setNumThreads(1)
    A = Assets()


# ------------------------------------------------------------ one frame

def macro_amount(L):
    return smoothstep(math.log(1.25), math.log(4.2), L)


def dof(img, m, v_focus, tilt):
    """Lens blur that grows with distance from the focal plane (rows)."""
    bmax = 15.0 * m
    if bmax < 0.6:
        return img
    v = np.arange(H, dtype=np.float32)
    d = v - v_focus
    band = 0.11 * H
    reach = 0.38 * H
    u = np.clip((np.abs(d) - band) / reach, 0.0, 1.0)
    u = u * u * (3 - 2 * u)
    near = np.where(d > 0, 1.0 + 0.012 * tilt, 1.0 - 0.006 * tilt)
    b = np.minimum(bmax * u * near, 15.0)                 # blur sigma per row
    levels = [0.0, 3.0, 7.0, 15.0]
    stack = [img,
             cv2.GaussianBlur(img, (0, 0), 3.0)]
    half = cv2.resize(img, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
    stack.append(cv2.resize(cv2.GaussianBlur(half, (0, 0), 3.5), (W, H), interpolation=cv2.INTER_LINEAR))
    q = cv2.resize(half, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    stack.append(cv2.resize(cv2.GaussianBlur(q, (0, 0), 3.75), (W, H), interpolation=cv2.INTER_LINEAR))
    out = np.empty_like(img)
    for i in range(len(levels) - 1):
        lo, hi = levels[i], levels[i + 1]
        rows = (b >= lo) & ((b < hi) if i < len(levels) - 2 else (b <= hi + 1e-3))
        if not rows.any():
            continue
        w = ((b[rows] - lo) / (hi - lo))[:, None, None]
        out[rows] = stack[i][rows] * (1 - w) + stack[i + 1][rows] * w
    return out


def render_frame(n):
    t = n / FPS
    rng = np.random.default_rng(1000 + n)
    static = n < SN or t >= 6.80

    if static:
        k = content_k(t, n)
        lin = A.content(k)
        scr = A.static_screen(lin)
        M = homography(HOME_CX, HOME_CY, L0, 0.0)
        m = 0.0
        tilt = 0.0
        L = L0
    else:
        # shutter: 180 degrees, sub-frame samples for camera + content blur
        t_a, t_b = t - 0.25 / FPS, t + 0.25 / FPS
        Ma, Mb = homography(*camera(t_a)), homography(*camera(t_b))
        disp = 0.0
        for (ox, oy) in [(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1), (OCX, OCY)]:
            sx, sy = project(np.linalg.inv(Ma), ox, oy)
            px, py = project(Mb, sx, sy)
            disp = max(disp, math.hypot(px - ox, py - oy))
        dk = abs(content_k(t_b) - content_k(t_a))
        N = int(min(24, max(1, math.ceil(disp / 2.0), math.ceil(dk / 0.15))))
        Nc = int(min(N, max(1, math.ceil(dk / 0.15))))
        cx, cy, L, tilt = camera(t)
        m = macro_amount(L)
        interp = cv2.INTER_LANCZOS4 if N == 1 else (cv2.INTER_CUBIC if N <= 4 else cv2.INTER_LINEAR)
        acc = None
        contents = {}
        for j in range(N):
            tj = t_a + (j + 0.5) / N * (t_b - t_a) if N > 1 else t
            cj = int(j * Nc / N)
            if cj not in contents:
                tc = t_a + (cj + 0.5) / Nc * (t_b - t_a) if Nc > 1 else t
                lin = A.content(content_k(tc))
                d0, d1 = DISSOLVE
                if tc < d1:
                    dmix = SOFT((tc - d0) / (d1 - d0))
                    lin = A.frame_lin(SN - 1) * (1 - dmix) + lin * dmix
                contents[cj] = A.finish(lin, m)
            Mj = homography(*camera(tj))
            w = A.warp_screen(contents[cj], Mj, interp)
            acc = w if acc is None else acc + w
        scr = acc / N
        M = homography(cx, cy, L, tilt)

    # backdrop + screen spill
    back = A.backdrop + A.glow(M)[..., None] * A.glow_col
    alpha = np.clip(scr[..., 3:4], 0.0, 1.0)
    img = scr[..., :3] + back * (1.0 - alpha)

    if m > 0.0:
        # focus follows the rows being knitted
        k = content_k(t)
        _, vf = project(M, CAM_CX(t) if not static else HOME_CX, front_y(k))
        vf = float(np.clip(vf, 0.30 * H, 0.70 * H))
        img = dof(img, m, vf, tilt)
        # soft key light drifting across the fabric + gentle falloff
        lx = W * (0.22 + 0.42 * smoothstep(2.3, 5.6, t))
        ly = 0.26 * H
        gx = np.exp(-((A.xs - lx) ** 2) / (2 * (0.55 * W) ** 2)).astype(np.float32)
        gy = np.exp(-((A.ys - ly) ** 2) / (2 * (0.55 * W) ** 2)).astype(np.float32)
        key = gy[:, None] * gx[None, :]
        field = 1.0 + m * (0.16 * key - 0.07) - m * 0.20 * A.vig_r ** 2.4
        img = img * field[..., None]

    out = to_srgb(img)
    # fine photographic grain; on the screen only once the camera is in macro
    gs = (0.55 + 1.6 * m) / 255.0
    grain = rng.standard_normal((H // 2, W // 2), dtype=np.float32)
    grain = cv2.resize(grain, (W, H), interpolation=cv2.INTER_LINEAR) * gs
    gmask = (1.0 - alpha[..., 0]) + alpha[..., 0] * m
    out = out + (grain * gmask)[..., None]
    return np.clip(out * 255.0 + 0.5, 0, 255).astype(np.uint8)


# ------------------------------------------------------------ commands

def prep():
    os.makedirs(CACHE, exist_ok=True)
    cmd = ["ffmpeg", "-v", "error", "-i", SRC, "-vf",
           "scale=in_color_matrix=bt709:in_range=tv:out_range=pc:"
           "flags=spline+accurate_rnd+full_chroma_int,format=bgr24",
           "-f", "rawvideo", "-"]
    raw = subprocess.run(cmd, check=True, capture_output=True).stdout
    frames = np.frombuffer(raw, np.uint8).reshape(-1, SH, SW, 3)
    assert frames.shape[0] == SN, frames.shape
    np.save(os.path.join(CACHE, "frames.npy"), frames)
    print("frames", frames.shape)
    pairs = list(range(FLOW_K0, SN - 1))
    with Pool(os.cpu_count()) as pool:
        res = pool.map(_flow_pair, pairs)
    flows = np.stack(res).astype(np.float16)
    np.save(os.path.join(CACHE, "flows.npy"), flows)
    print("flows", flows.shape)


def _flow_pair(i):
    cv2.setNumThreads(1)
    fr = np.load(os.path.join(CACHE, "frames.npy"), mmap_mode="r")
    a = cv2.cvtColor(np.asarray(fr[i]), cv2.COLOR_BGR2GRAY)
    b = cv2.cvtColor(np.asarray(fr[i + 1]), cv2.COLOR_BGR2GRAY)
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    dis.setFinestScale(0)
    dis.setPatchSize(12)
    dis.setPatchStride(3)
    dis.setGradientDescentIterations(40)
    dis.setVariationalRefinementIterations(10)
    dis.setVariationalRefinementAlpha(10.0)
    f01 = dis.calc(a, b, None)
    f10 = dis.calc(b, a, None)
    return np.stack([f01, f10])


def stills(ns, outdir):
    os.makedirs(outdir, exist_ok=True)
    init_worker()
    for n in ns:
        img = render_frame(n)
        cv2.imwrite(os.path.join(outdir, f"still_{n:03d}.png"), img)
        print("wrote", n, flush=True)


def render():
    enc = subprocess.Popen([
        "ffmpeg", "-v", "error", "-y",
        "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=spline+accurate_rnd+full_chroma_int,"
               "format=yuv420p",
        "-c:v", "libx264", "-preset", "slow", "-crf", "15", "-tune", "film",
        "-profile:v", "high", "-level:v", "5.2", "-g", "60", "-bf", "2",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-color_range", "tv", "-r", str(FPS), "-frames:v", str(NF),
        "-movflags", "+faststart", OUT,
    ], stdin=subprocess.PIPE)
    with Pool(os.cpu_count(), initializer=init_worker) as pool:
        for n, img in enumerate(pool.imap(render_frame, range(NF), chunksize=1)):
            enc.stdin.write(img.tobytes())
            if n % 20 == 0:
                print("frame", n, flush=True)
    enc.stdin.close()
    enc.wait()
    print("wrote", OUT)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "render"
    if cmd == "prep":
        prep()
    elif cmd == "stills":
        stills([int(x) for x in sys.argv[2:]], os.path.join(CACHE, "stills"))
    else:
        render()
