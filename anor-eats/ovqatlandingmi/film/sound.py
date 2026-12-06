"""Sound design + score for the 40 s "Ovqatlandingmi?" photomatic.  python3 sound.py -> sound.wav

 0.0– 6.0  then: university corridor, the call. No music under the mother's call
 6.0– 8.0  her transfer in Anorbank: typing, send, a soft "sent" chime
 8.0–12.5  two somsa on the steps: a light dutar + doira tune; cut dead on the laugh
12.5–19.5  now: his office, her workshop. No music. Her sewing machine starts again at 16.9
           and he hears it down the line (17.4–19.0)
19.5–25.0  Anor Eats in Anorbank, the courier: a quiet theme comes in
25.0–31.0  her call: music out again. Paper bag, the second somsa
31.0–40.0  he is outside; the stool scrapes; the theme opens up and resolves on the end card
No dialogue here: the lines are subtitled and get recorded with the cast.
"""
import wave
import numpy as np

SR = 44100
DUR = 40.0
N = int(SR * DUR)
rng = np.random.default_rng(11)

music = np.zeros((2, N))
fx = np.zeros((2, N))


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


def fade(x, a=0.05, r=0.05):
    t = np.arange(len(x)) / SR
    d = len(x) / SR
    return x * np.minimum(t / a, 1) * np.clip((d - t) / r, 0, 1)


def slow(d, rate=0.4, depth=0.5):
    """slow random amplitude wander"""
    k = max(2, int(d * rate * 4))
    pts = rng.uniform(1 - depth, 1, k)
    return np.interp(np.linspace(0, k - 1, int(d * SR)), np.arange(k), pts)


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
    t = T(0.6)
    f = 52 + 75 * np.exp(-t / 0.028)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.22)
    s += band(noise(0.6), hi=900) * np.exp(-t / 0.012) * 0.35
    return s


def tak(jingle=1.0):
    t = T(0.35)
    s = band(noise(0.35), lo=1800, hi=7000) * np.exp(-t / 0.03) * 1.5
    s += np.sin(2 * np.pi * 540 * t) * np.exp(-t / 0.035) * 0.3
    s += band(noise(0.35), lo=6000, hi=13000) * np.exp(-t / 0.11) * 0.45 * jingle
    return s


def click(lo=1500, hi=6000, tau=0.006, d=0.05):
    return band(noise(d), lo=lo, hi=hi) * np.exp(-T(d) / tau)


def thud(lo=60, hi=500, tau=0.05, d=0.3):
    return band(noise(d), lo=lo, hi=hi) * np.exp(-T(d) / tau)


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


def bell(m, d=2.5):
    t = T(d)
    f = midi(m)
    s = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / tau)
            for r, a, tau in [(1, 1, 0.9), (2.0, 0.35, 0.5), (2.76, 0.22, 0.35), (5.4, 0.08, 0.15)])
    return s * np.minimum(t / 0.003, 1)


def chime(m1, m2, gap, d, g2=0.8):
    a = bell(m1, d)
    b = np.zeros_like(a)
    k = int(gap * SR)
    b[k:] = bell(m2, d)[:len(a) - k]
    return a + b * g2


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


def sewing(d, spin=0.35, rate=13.0, stop=None):
    """Old cast-iron machine: motor whine + belt + the needle bar's clatter.
    spin: seconds to get up to speed; stop: seconds from start where it winds down."""
    t = T(d)
    sp = np.minimum(t / spin, 1) ** 1.5
    if stop is not None:
        sp *= np.clip(1 - (t - stop) / 0.25, 0, 1)
    f0 = 95 * (0.35 + 0.65 * sp)
    ph = 2 * np.pi * np.cumsum(f0) / SR
    motor = sum(np.sin(ph * h) / h for h in (1, 2, 3, 4, 6)) * 0.25
    motor += band(noise(d), lo=180, hi=900) * 0.18
    # needle strokes
    stroke_ph = np.cumsum(rate * sp) / SR
    strokes = np.flatnonzero(np.diff(np.floor(stroke_ph)) > 0)
    clat = np.zeros(len(t))
    k = click(2200, 7500, 0.004, 0.03) * 0.9 + np.r_[np.sin(2 * np.pi * 210 * T(0.03)) * np.exp(-T(0.03) / 0.008)] * 0.6
    for i in strokes:
        e = min(len(t), i + len(k))
        clat[i:e] += k[:e - i] * rng.uniform(0.75, 1.0)
    s = motor * sp + clat * (0.6 + 0.4 * sp)
    return s


def phone_line(x):
    """what the other end of a call sounds like"""
    y = band(x, lo=320, hi=3300, order=6)
    y = np.tanh(y * 3) / 3
    return y


def murmur(d, voices=10, lo=200, hi=1100):
    s = np.zeros(int(d * SR))
    for _ in range(voices):
        s += band(noise(d), lo=lo * rng.uniform(.8, 1.2), hi=hi * rng.uniform(.8, 1.2)) * slow(d, rate=3.0, depth=0.95)
    return s / np.sqrt(voices)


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


# ================= THEN =================
# 0–4.8 university corridor: hall reverb, students, footsteps
add(fx, fade(murmur(4.8, 12) * 0.08, 0.3, 0.05), 0.0)
add(fx, fade(room(4.8, 40, 300) * 0.07, 0.3, 0.05), 0.0)
for tt in np.arange(0.2, 4.6, 0.55):                                  # passing footsteps
    add(fx, thud(120, 1800, 0.02, 0.12), tt + rng.normal(0, 0.03), 0.10, pan=float(rng.uniform(-.6, .6)))
add(fx, swish(0.5, 500, 3000), 2.55, 0.10, pan=-0.3)                  # friend leans into the phone
add(fx, crinkle(0.4, 40), 2.75, 0.10, pan=-0.3)                       # his somsa paper

# 4.8–8.0 her workshop, back then: quiet room, street through the window
add(fx, fade(room(3.2, 30, 200) * 0.08 + band(noise(3.2), lo=300, hi=1500) * 0.008, 0.05, 0.05), 4.8)
# 6.0–8.0 the transfer: typing, send, sent
for i in range(16):
    add(fx, click(2500, 7000, 0.004, 0.03), 6.15 + i * 0.039 + rng.normal(0, 0.004), 0.05 + rng.uniform(0, .02))
add(fx, click(1500, 5000, 0.01, 0.05), 6.98, 0.12)
add(fx, swish(0.3, 900, 6000), 7.05, 0.08)
add(music, chime(86, 93, 0.11, 1.4, 0.75) * 0.6, 7.12, 0.14)

# 8.0–12.5 two somsa on the steps: outdoors, paper, a bite that's too hot
add(fx, fade(band(noise(4.5), lo=1200, hi=6000) * slow(4.5, 1.0, 0.7) * 0.012, 0.05, 0.02), 8.0)   # leaves, breeze
add(fx, fade(murmur(4.5, 6, 250, 900) * 0.025, 0.05, 0.02), 8.0)
for tt, f in ((8.6, 3200), (9.4, 3600), (11.2, 3000)):                # a few birds
    tb = T(0.12)
    add(fx, np.sin(2 * np.pi * np.cumsum(f + 900 * np.sin(2 * np.pi * 22 * tb)) / SR) * np.sin(np.pi * tb / 0.12) ** 2, tt, 0.012, pan=0.5)
add(fx, crinkle(0.6, 90), 8.05, 0.22)                                 # paper laid on the step
add(fx, thud(80, 900, 0.03, 0.2), 8.1, 0.12)
add(fx, crinkle(0.18, 400, lo=2500), 10.35, 0.35)                     # bite: flaky crack
add(fx, swish(0.45, 400, 2500), 10.55, 0.20, pan=-0.2)                # "hhah!" too hot

# playful tune, 120 BPM, D dorian, from the somsa landing to the laugh
for bi, b0 in enumerate((8.0, 10.0, 12.0)):
    for p in (0.0, 0.75, 1.25):
        if b0 + p < 12.5:
            add(music, dum(), b0 + p, 0.17)
            add(music, pluck(38, 1.0, 0.2, 0.993), b0 + p, 0.13)
    for p in (0.5, 1.0, 1.5, 1.75):
        if b0 + p < 12.5:
            add(music, tak(0.7), b0 + p, 0.12, pan=0.2)
A = [62, None, 64, 65, 67, None, 65, 64]                              # 8ths, one bar each
B = [69, None, 72, 71, 69, 67, 65, 64]
C = [62, 69]
for b0, pat in ((8.0, A), (10.0, B), (12.0, C)):
    for i, m in enumerate(pat):
        tt = b0 + i * 0.25
        if m is None or tt >= 12.5:
            continue
        add(music, pluck(m, 0.8, 0.6), tt, 0.16, pan=0.15)
add(music, pad([50, 57, 62], 4.6, att=0.4, rel=0.1, cutoff=900), 8.0, 0.10)

CUT = 12.5   # cut on the laugh: everything from "then" stops dead

# ================= NOW =================
# 12.5–15.0 his office: air handling, keyboards, far-off colleagues
add(fx, fade(band(noise(2.5), lo=80, hi=400) * 0.05 + band(noise(2.5), lo=2500, hi=7000) * 0.005, 0.01, 0.02), 12.5)
add(fx, fade(murmur(2.5, 6, 250, 900) * 0.03, 0.01, 0.02), 12.5)
for tt in np.arange(12.6, 14.9, 0.11):
    if rng.random() < 0.55:
        add(fx, click(1800, 6000, 0.004, 0.03), tt, 0.03, pan=-0.6)
# 17.4–19.5 same office, him at the window
add(fx, fade(band(noise(2.1), lo=80, hi=400) * 0.05, 0.02, 0.05), 17.4)

# 15.0–17.4 her workshop: the machine is stopped for the call, then starts again
add(fx, fade(room(2.4, 30, 200) * 0.08 + band(noise(2.4), lo=300, hi=1500) * 0.008, 0.01, 0.02), 15.0)
add(fx, band(noise(2.4), lo=4000, hi=9000) * 0.002, 15.0)
for tt in np.arange(15.2, 17.4, 1.0):                                 # wall clock
    add(fx, click(2500, 6000, 0.006, 0.05), tt, 0.03, pan=0.5)
add(fx, swish(0.3, 300, 2000), 16.55, 0.10, pan=-0.1)                 # fabric under the presser foot
add(fx, click(500, 3000, 0.01, 0.05), 16.82, 0.10)                    # foot on the treadle
m1 = sewing(0.5, spin=0.35)
add(fx, m1, 16.9, 0.22)
# ...and he hears it through the phone, where it keeps going until she hangs up
m2 = sewing(1.6, spin=0.01, stop=1.35)
add(fx, phone_line(m2), 17.4, 0.28)
add(fx, click(300, 2000, 0.01, 0.04), 19.0, 0.05)                     # call ends
add(fx, phone_line(band(noise(0.25), lo=400, hi=3000)) * 0.15, 18.75, 0.04)

# 19.5–23.0 Anor Eats inside Anorbank
for tt in (20.0, 20.95, 21.7):
    add(fx, click(1500, 5000, 0.01, 0.05), tt, 0.12)
add(fx, swish(0.32, 1000, 6000), 20.25, 0.06)                         # page slides in
add(music, chime(81, 88, 0.12, 1.6, 0.83) * 0.6, 21.85, 0.13)  # order placed
# 23.0–25.0 courier at the workshop door
add(fx, fade(room(8.0, 30, 200) * 0.08 + band(noise(8.0), lo=300, hi=1500) * 0.008, 0.02, 0.05), 23.0)  # workshop room, through 31.0
add(fx, chime(93, 96, 0.07, 1.2, 0.8) * 0.5, 23.0, 0.05, pan=0.4)  # shop door bell
add(fx, crinkle(0.8, 70), 23.5, 0.20, pan=0.2)                        # bag handed over
add(fx, swish(0.35, 300, 2500), 23.4, 0.10, pan=0.3)

# 25.0–31.0 her call: bag, steam, the second somsa
add(fx, crinkle(1.2, 90), 25.2, 0.26)                                 # opens the bag
add(fx, crinkle(0.8, 150, lo=2500), 26.2, 0.10)                       # hot pastry crackle
add(fx, crinkle(0.7, 80), 28.65, 0.24)                                # takes out the second
add(fx, crinkle(0.5, 160, lo=2500), 28.9, 0.12)
add(fx, thud(80, 700, 0.03, 0.2), 29.4, 0.10)                         # sets it on the paper

# 31.0–33.0 outside her window: street, plane trees
add(fx, fade(band(noise(2.0), lo=60, hi=400) * 0.03 + band(noise(2.0), lo=1200, hi=6000) * slow(2.0, 1.0, 0.7) * 0.01, 0.02, 0.05), 31.0)
for tt in (31.2, 31.7, 32.2):                                         # his steps on the pavement
    add(fx, thud(150, 2500, 0.015, 0.1), tt, 0.10, pan=-0.1)
# 33.0–40.0 inside: she hooks the stool out with her foot
add(fx, fade(room(7.0, 30, 200) * 0.05, 0.05, 0.5), 33.0)
sc = band(noise(0.55), lo=250, hi=1800) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 38 * T(0.55)))) * np.sin(np.pi * T(0.55) / 0.55)
add(fx, sc, 33.45, 0.30, pan=0.1)                                     # stool scrapes the floor
add(fx, thud(60, 600, 0.05, 0.3), 34.0, 0.22, pan=0.1)                # and stops
add(fx, crinkle(0.5, 160, lo=2500), 35.25, 0.18)                      # they bite in
add(fx, swish(0.25, 1500, 7000), 36.25, 0.06)                         # she brushes the flakes off
add(fx, swish(0.25, 1500, 7000), 36.6, 0.05)

# the theme: quiet under the app and the courier, out for her call, back when he's outside
CH = [(19.6, 21.0, [50, 57, 62, 65]), (21.0, 22.4, [46, 53, 58, 62]), (22.4, 23.8, [41, 53, 57, 60]), (23.8, 25.1, [43, 55, 58, 62]),
      (31.0, 33.0, [46, 53, 58, 62]), (33.0, 35.0, [41, 53, 57, 65]), (35.0, 36.4, [43, 55, 58, 62]), (36.4, 37.6, [48, 55, 58, 64]),
      (37.6, 40.0, [41, 53, 57, 60, 65])]
for a, b, notes in CH:
    g = 0.14 if a < 30 else (0.2 if a < 33 else 0.26)
    add(music, pad(notes, b - a + 1.0, att=0.8 if a > 30 else 1.0, rel=1.2, cutoff=1400 if a < 37 else 2200), a - 0.1, g)
    bass = np.sin(2 * np.pi * midi(notes[0] - 12) * T(b - a + 1)) * np.minimum(T(b - a + 1) / 0.5, 1) * np.minimum((b - a + 1 - T(b - a + 1)) / 0.8, 1)
    add(music, bass, a, 0.06 if a < 30 else 0.09)
MEL = [(19.9, 69), (20.6, 65), (21.3, 67), (21.85, 70), (22.7, 69), (23.4, 65), (24.1, 67),
       (31.15, 65), (31.6, 67), (32.05, 69), (32.7, 70), (33.45, 72), (34.0, 69), (34.6, 65),
       (35.1, 67), (35.6, 69), (36.1, 70), (36.6, 67), (37.1, 64)]
for tt, m in MEL:
    add(music, pluck(m, 2.2, 0.45, 0.997), tt, 0.13 if tt < 30 else 0.19, pan=0.15)
for i, m in enumerate([65, 69, 72, 77]):                              # end card: resolve, logo sting
    add(music, pluck(m, 3.0, 0.5, 0.998), 37.6 + i * 0.06, 0.16, pan=-0.3 + i * 0.2)
add(music, bell(89, 2.4), 37.95, 0.06)
add(music, bell(84, 2.0), 38.9, 0.045)

# ================= mix =================
def gate(points):
    """piecewise-linear gain over time: [(t, g), ...]"""
    tt = np.arange(N) / SR
    xs, ys = zip(*points)
    return np.interp(tt, xs, ys)

wet = reverb(music, 1.8)
music_mix = music + wet * 0.32
# music: none under her call (0–7.1), dead stop on the laugh (12.5), none in the present-day calls,
# soft under the app and the courier, out again for her call at 25, back at 31
mg = gate([(0, 0), (7.05, 0), (7.1, 1), (12.47, 1), (12.5, 0), (19.45, 0), (19.6, 1), (24.6, 1), (25.0, 0),
           (30.9, 0), (31.0, 1), (DUR, 1)])
music_mix *= mg
fx_mix = fx + reverb(fx, 0.9, seed=9) * 0.15
# the corridor is a big hard hall
hall = reverb(fx, 1.4, seed=4) * 0.25
hall *= gate([(0, 1), (4.78, 1), (4.8, 0), (DUR, 0)])
fx_mix += hall
# kill reverb tails that would leak across the cut on the laugh
fx_rev_only = fx_mix - fx
fx_mix = fx + fx_rev_only * gate([(0, 1), (CUT - 0.02, 1), (CUT, 0), (CUT + 0.3, 0), (CUT + 0.6, 1), (DUR, 1)])

mix = music_mix * 0.9 + fx_mix
t = np.arange(N) / SR
mix *= np.minimum(t / 0.3, 1) * np.clip((DUR - t) / 1.4, 0, 1)
mix = np.tanh(mix * 1.15) / np.tanh(1.15)
mix *= 0.89 / np.abs(mix).max()

pcm = (mix.T * 32767).astype(np.int16)
with wave.open('sound.wav', 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('sound.wav', DUR, 's')
