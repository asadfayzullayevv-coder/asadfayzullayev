"""Sound design + score for the 60 s Anor Eats photomatic.  python3 sound.py -> sound.wav

Act 1  0.0–13.5  bank: room tone, ticket printer, two little "huh?" plucks on the tickets
Act 2 13.5–33.5  kitchen, 120 BPM: chopping behind glass -> rush through the opening ->
                 doira + dutar groove built from chopping, tearing and tapping; dead stop on the cut
Act 3 33.5–60.0  home: quiet room, slippers, paper; a tender pluck theme that resolves on the end card
No dialogue here: the four lines are subtitled and get recorded with the cast.
"""
import wave
import numpy as np

SR = 44100
DUR = 60.0
N = int(SR * DUR)
rng = np.random.default_rng(7)
BEAT = 0.5  # 120 BPM, every cut in index.html sits on this grid

# buses: act-2 material is gated hard at the cut on the gesture (33.5 s)
music = np.zeros((2, N))
fx = np.zeros((2, N))
kitchen = np.zeros((2, N))
CUT = 33.5


def T(d):
    return np.arange(int(d * SR)) / SR


def add(bus, sig, t0, g=1.0, pan=0.0):
    i0 = int(round(t0 * SR))
    if i0 < 0:
        sig, i0 = sig[-i0:], 0
    if i0 >= N:
        return
    sig = sig[: N - i0]
    bus[0, i0:i0 + len(sig)] += sig * g * np.sqrt(1 - pan)
    bus[1, i0:i0 + len(sig)] += sig * g * np.sqrt(1 + pan)


def band(x, lo=None, hi=None, order=4):
    X = np.fft.rfft(x)
    f = np.maximum(np.fft.rfftfreq(len(x), 1 / SR), 1e-3)
    m = np.ones_like(f)
    if lo:
        m /= np.sqrt(1 + (lo / f) ** order)
    if hi:
        m /= np.sqrt(1 + (f / hi) ** order)
    return np.fft.irfft(X * m, len(x))


def noise(d):
    return rng.standard_normal(int(d * SR))


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


# ---------------- instruments ----------------
def pluck(m, d=1.8, bright=0.55, loss=0.996):
    """Karplus-Strong, voiced like a dutar."""
    f = midi(m)
    P = max(2, int(round(SR / f)))
    n = int(d * SR)
    y = np.zeros(n + P + 1)
    exc = rng.uniform(-1, 1, P + 1)
    exc = np.convolve(exc, np.ones(3) / 3, mode='same') * (1 - bright) + exc * bright
    y[:P + 1] = exc
    k = P + 1
    while k < len(y):
        e = min(k + P, len(y))
        y[k:e] = loss * 0.5 * (y[k - P:e - P] + y[k - P - 1:e - P - 1])
        k = e
    y = y[:n]
    t = T(d)[:n]
    y *= np.minimum(t / 0.002, 1) * np.minimum((d - t) / 0.15, 1)
    y = band(y, lo=110, hi=5200, order=2)
    return y / (np.abs(y).max() + 1e-9)


def dum():
    t = T(0.7)
    f = 52 + 75 * np.exp(-t / 0.028)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.24)
    s += band(noise(0.7), hi=900) * np.exp(-t / 0.012) * 0.35
    return s


def tak(jingle=1.0):
    t = T(0.35)
    s = band(noise(0.35), lo=1800, hi=7000) * np.exp(-t / 0.03) * 1.5
    s += np.sin(2 * np.pi * 540 * t) * np.exp(-t / 0.035) * 0.3
    s += band(noise(0.35), lo=6000, hi=13000) * np.exp(-t / 0.11) * 0.45 * jingle  # doira rings
    return s


def chop(muffled=False):
    t = T(0.2)
    s = np.sin(2 * np.pi * 175 * t) * np.exp(-t / 0.03) * 0.9          # board
    s += band(noise(0.2), lo=900, hi=6500) * np.exp(-t / 0.01) * 1.3    # blade
    if muffled:
        s = band(s, hi=650) * 0.9
    return s


def printer(d):
    t = T(d)
    step = (np.sin(2 * np.pi * 46 * t) > 0).astype(float)
    s = band(noise(d), lo=700, hi=4200) * (0.25 + 0.75 * step)
    s += 0.35 * np.sin(2 * np.pi * 92 * t) * step
    env = np.minimum(t / 0.02, 1) * np.minimum((d - t) / 0.03, 1)
    return band(s * env, lo=140)


def tear(d=0.18):
    t = T(d)
    grain = 0.35 + (rng.random(len(t)) < 0.3)
    s = band(noise(d) * grain, lo=1200, hi=9500)
    return s * np.minimum(t / 0.008, 1) * np.exp(-t / (d * 0.45))


def crinkle(d, density=60, lo=900):
    n = int(d * SR)
    spikes = np.zeros(n)
    idx = rng.integers(0, n, int(density * d))
    spikes[idx] = rng.uniform(0.2, 1.0, len(idx))
    ker = np.exp(-np.arange(int(0.006 * SR)) / (0.0015 * SR))
    amp = np.convolve(spikes, ker)[:n]
    s = band(noise(d), lo=lo, hi=10000) * amp
    t = np.arange(n) / SR
    return s * np.minimum(t / 0.03, 1) * np.minimum((d - t) / 0.05, 1)


def swish(d=0.45, lo=400, hi=3500):
    t = T(d)
    return band(noise(d), lo=lo, hi=hi) * np.sin(np.pi * t / d) ** 2


def whoosh(d):
    t = T(d)
    k = t / d
    lo_, mid, hi_ = band(noise(d), hi=500), band(noise(d), lo=500, hi=2500), band(noise(d), lo=2500, hi=9000)
    s = lo_ * (1 - k) + mid * np.sin(np.pi * k) + hi_ * k ** 2
    return s * k ** 1.6


def bell(m, d=2.5):
    t = T(d)
    f = midi(m)
    s = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / tau)
            for r, a, tau in [(1, 1, 0.9), (2.0, 0.35, 0.5), (2.76, 0.22, 0.35), (5.4, 0.08, 0.15)])
    return s * np.minimum(t / 0.003, 1)


def pad(notes, d, att=1.2, rel=1.4, cutoff=1300):
    t = T(d)
    s = np.zeros(len(t))
    for m in notes:
        f = midi(m)
        for det in (-0.12, 0.0, 0.11):
            ff = f * 2 ** (det / 12)
            ph = rng.uniform(0, 2 * np.pi)
            for h in range(1, 9):
                s += np.sin(2 * np.pi * ff * h * t + ph * h) / h * (0.65 ** (h - 1))
    s = band(s, hi=cutoff, order=2)
    env = np.minimum(t / att, 1) * np.minimum((d - t) / rel, 1)
    return s * env / (len(notes) * 3)


def room(d, lo=35, hi=260):
    return band(noise(d), lo=lo, hi=hi)


def reverb(x, rt=1.6, seed=3):
    r = np.random.default_rng(seed)
    n = int(rt * SR)
    t = np.arange(n) / SR
    out = np.zeros_like(x)
    for c in range(2):
        ir = r.standard_normal(n) * np.exp(-t * 6.9 / rt)
        ir = band(ir, lo=200, hi=6000, order=2)
        ir /= np.sqrt((ir ** 2).sum())
        L = len(x[c]) + n
        nfft = 1 << (L - 1).bit_length()
        out[c] = np.fft.irfft(np.fft.rfft(x[c], nfft) * np.fft.rfft(ir, nfft), nfft)[:len(x[c])]
    return out


# ================= ACT 1: the bank =================
add(fx, room(13.5) * 0.05, 0.0)
add(fx, band(noise(13.5), lo=2500, hi=6000) * 0.006, 0.0)   # air handling
add(fx, printer(1.35), 0.75, 0.22, pan=0.35)
add(fx, tear(0.14), 2.2, 0.16, pan=0.35)
add(fx, crinkle(0.35, 40), 6.45, 0.10)       # he turns the ticket over
add(fx, crinkle(0.3, 35), 11.4, 0.08, pan=0.2)
add(fx, band(noise(0.4), lo=200, hi=1200) * np.exp(-T(0.4) / 0.08) * 0.15, 3.05)  # sits down

add(music, pluck(50, 2.5, 0.3), 3.0, 0.10)                      # soft low D
for i, m in enumerate([57, 62, 65]):                             # "2 ta somsa" — huh?
    add(music, pluck(m, 1.6), 6.65 + i * 0.17, 0.16, pan=-0.2 + i * 0.2)
for i, m in enumerate([58, 62, 67]):                             # "Achchiq lagʻmon" — huh, again
    add(music, pluck(m, 1.6), 11.65 + i * 0.17, 0.16, pan=-0.2 + i * 0.2)
add(music, pad([38, 50], 10.5, att=3.0, rel=1.0, cutoff=500), 3.0, 0.13)

# ================= ACT 2: the kitchen (120 BPM) =================
# 13.5–17.5 chopping heard through frosted glass
for i in range(16):
    tt = 13.5 + i * 0.25
    if tt < 15.5 and i % 2:
        continue
    add(kitchen, chop(muffled=True), tt + rng.normal(0, 0.006), 0.55)
add(kitchen, band(noise(4.0), lo=200, hi=700) * 0.02, 13.5)

# 17.5–20.0 through the opening: the chopping comes into focus, a rush of air
for i in range(10):
    tt = 17.5 + i * 0.25
    k = i / 9
    add(kitchen, chop(muffled=False) * k + chop(muffled=True) * (1 - k), tt, 0.5)
add(kitchen, whoosh(1.4), 18.6, 0.28)
add(kitchen, np.sin(2 * np.pi * np.cumsum(np.linspace(180, 760, int(1.4 * SR))) / SR) * np.linspace(0, 1, int(1.4 * SR)) ** 2, 18.6, 0.04)
for i in range(8):  # doira roll into the downbeat
    add(kitchen, tak(0.6), 19.0 + i * 0.125, 0.12 + 0.05 * i)

# 20.0–33.5 the groove
add(kitchen, band(noise(13.5), lo=3000, hi=10000) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.3 * T(13.5))) * 0.02, 20.0)  # sizzle
add(kitchen, band(noise(13.5), lo=250, hi=900) * 0.02, 20.0)                                                     # murmur
bars = np.arange(20.0, CUT, 2.0)
for bi, b0 in enumerate(bars):
    build = min(1.0, 0.55 + bi * 0.08)
    for p in (0.0, 0.75, 1.25):
        if b0 + p < CUT:
            add(kitchen, dum(), b0 + p, 0.75 * build)
            add(music, pluck(38, 1.0, 0.2, 0.993), b0 + p, 0.32 * build)
    for p in (0.5, 1.0, 1.5, 1.75):
        if b0 + p < CUT:
            add(kitchen, tak(), b0 + p, 0.32 * build, pan=0.15)
    for i in range(16):  # chopping 16ths, accents on the beat
        tt = b0 + i * 0.125
        if tt < CUT:
            add(kitchen, chop(), tt + rng.normal(0, 0.004), (0.24 if i % 4 == 0 else 0.12) * build, pan=-0.25)

A = [62, None, 63, 66, 67, None, 66, 63, 62, None, 57, None, 62, 63, 62, None]
B = [69, None, 70, 69, 67, None, 66, 67, 69, None, 72, 70, 69, 67, 66, 63]
for bi, b0 in enumerate(np.arange(20.0, CUT, 4.0)):
    for half, pat in enumerate((A, B)):
        for i, m in enumerate(pat):
            tt = b0 + half * 2.0 + i * 0.25
            if m is None or tt >= CUT:
                continue
            add(music, pluck(m, 0.9), tt, 0.20, pan=0.2)
            if tt >= 28.0:
                add(music, pluck(m + 12, 0.7, 0.7), tt, 0.09, pan=-0.3)

# hits on the cuts
add(kitchen, band(noise(0.5), lo=60, hi=2500) * np.exp(-T(0.5) / 0.09), 24.0, 0.35)          # somsa slapped on the tandir wall
fire = crinkle(2.0, 90, lo=1500) + band(noise(2.0), lo=40, hi=220) * 0.6
add(kitchen, fire, 23.5, 0.22, pan=0.3)
for tt in (25.9, 26.9):                                                                        # noodles hit the table
    add(kitchen, band(noise(0.3), lo=80, hi=3000) * np.exp(-T(0.3) / 0.05), tt, 0.4)
add(kitchen, printer(0.8), 27.5, 0.30, pan=-0.3)
add(kitchen, tear(0.2), 28.5, 0.40, pan=-0.3)
add(kitchen, crinkle(1.6, 70), 29.6, 0.30)
add(kitchen, crinkle(0.6, 140), 32.4, 0.38)                                                    # top folded
add(kitchen, pad([50, 57, 62], 5.0, att=4.5, rel=0.1, cutoff=1800), 28.5, 0.35)                # build to the cut

# dead stop on the gesture
g = np.ones(N)
i_cut = int(CUT * SR)
g[i_cut:] = 0
g[i_cut - int(0.03 * SR):i_cut] = np.linspace(1, 0, int(0.03 * SR))

# ================= ACT 3: home =================
add(fx, room(26.5, 30, 200) * 0.04, CUT)
for tt in np.arange(34.0, 41.0, 1.0):                                 # kitchen clock
    add(fx, band(noise(0.05), lo=2500, hi=6000) * np.exp(-T(0.05) / 0.006), tt, 0.035, pan=-0.5)
for tt, p in ((33.75, -0.2), (34.35, 0.0), (35.0, 0.2)):             # slippers on the floor
    add(fx, swish(0.28, 900, 4500), tt, 0.10, pan=p)
add(fx, crinkle(0.7, 50), 35.3, 0.20)                                # she takes the bag
add(fx, band(noise(0.3), lo=60, hi=400) * np.exp(-T(0.3) / 0.06), 36.4, 0.25)  # door closes
add(fx, crinkle(0.5, 40), 37.2, 0.10)                                # bag on the table
add(fx, band(noise(0.05), lo=1500, hi=5000) * np.exp(-T(0.05) / 0.01), 44.95, 0.10)  # screen tap
add(fx, bell(81, 1.6) * 0.6 + np.r_[np.zeros(int(0.12 * SR)), bell(84, 1.5)][:int(1.6 * SR)] * 0.5, 45.62, 0.16)  # delivered
add(fx, crinkle(1.0, 90), 47.6, 0.30)                                # opens the bag
add(fx, crinkle(0.7, 160, lo=2500), 48.3, 0.14)                      # hot pastry crackle
add(fx, swish(0.55, 300, 2500), 51.75, 0.35, pan=-0.2)               # grabs the jacket
add(fx, band(noise(0.2), lo=80, hi=600) * np.exp(-T(0.2) / 0.05), 52.1, 0.18)  # chair

CH = [(37.0, 40.0, [50, 53, 57, 64]), (40.0, 43.0, [46, 53, 57, 62]), (43.0, 46.0, [45, 53, 57, 60]),
      (46.0, 49.0, [48, 52, 55, 62]), (49.0, 51.5, [50, 53, 57, 64]), (51.5, 55.0, [46, 50, 53, 62]),
      (55.0, 60.0, [41, 53, 57, 60, 65])]
for a, b, notes in CH:
    add(music, pad(notes, b - a + 1.2, att=1.0, rel=1.4, cutoff=1500 if a < 55 else 2200), a - 0.2, 0.2 if a < 51.5 else (0.26 if a < 55 else 0.3))
    add(music, np.sin(2 * np.pi * midi(notes[0] - 12) * T(b - a + 1)) * np.minimum(T(b - a + 1) / 0.6, 1) * np.minimum((b - a + 1 - T(b - a + 1)) / 0.8, 1), a, 0.08)

MEL = [(37.5, 69), (38.25, 67), (39.0, 65), (39.75, 62), (40.5, 65), (41.25, 67), (42.0, 65), (42.75, 62),
       (43.5, 69), (44.25, 72), (45.0, 69), (46.0, 67), (46.75, 64), (49.2, 74), (49.9, 65), (50.6, 69),
       (51.6, 70), (52.35, 69), (53.1, 67), (53.85, 65), (54.25, 67), (54.5, 69), (54.75, 72)]
for tt, m in MEL:
    add(music, pluck(m, 2.4, 0.45, 0.997), tt, 0.20, pan=0.15)
# end card: resolve, logo sting
for i, m in enumerate([65, 69, 72, 77]):
    add(music, pluck(m, 3.5, 0.5, 0.998), 55.0 + i * 0.06, 0.16, pan=-0.3 + i * 0.2)
add(music, bell(89, 3.0), 55.35, 0.07)
add(music, bell(84, 3.0), 56.6, 0.05)

# ================= mix =================
kitchen *= g
wet = reverb(music, 1.9)
music_mix = (music + wet * 0.35)
# act-2 music is cut dead too; act-3 music starts at 36.8 s
gate2 = np.ones(N)
gate2[i_cut:int(36.8 * SR)] = 0
gate2[i_cut - int(0.03 * SR):i_cut] = np.linspace(1, 0, int(0.03 * SR))
music_mix *= gate2
kitchen_mix = (kitchen + reverb(kitchen, 0.7, seed=5) * 0.2) * g
fx_mix = fx + reverb(fx, 0.9, seed=9) * 0.15

mix = music_mix * 0.9 + kitchen_mix * 0.85 + fx_mix
t = np.arange(N) / SR
mix *= np.minimum(t / 0.6, 1) * np.clip((DUR - t) / 1.6, 0, 1)
mix = np.tanh(mix * 1.15) / np.tanh(1.15)
mix *= 0.89 / np.abs(mix).max()

pcm = (mix.T * 32767).astype(np.int16)
with wave.open('sound.wav', 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('sound.wav', DUR, 's')
