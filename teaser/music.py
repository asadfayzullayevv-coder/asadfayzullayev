"""Original score for the Anorbank 2026 teaser. 120 BPM, D Hijaz / G harmonic minor, 13 s.
Synthesised from scratch (no samples): doira, dutar (Karplus-Strong), 808, kick, clap, supersaw, risers.
Cue points match timeline.js: numbers 0,1,2,3,4 s; build hits 4.5..5.375; pause 5.5; drop 6.0; words 6.0/6.5/7.0/7.5;
lockup 8.0; zoom-through 9.55-10.0; end card 10.0; logo 11.0.
"""
import numpy as np
from scipy import signal
from pedalboard import Pedalboard, Reverb, Compressor, Limiter, LadderFilter, Distortion, HighpassFilter, Delay, Chorus

SR = 48000
DUR = 13.0
N = int(SR * DUR)
rng = np.random.default_rng(2026)
L = np.zeros(N); R = np.zeros(N)
bus = {k: np.zeros((2, N)) for k in ['drums', 'bass', 'music', 'fx']}


def note(n):  # 'D4' -> Hz
    names = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}
    o = int(n[-1]); k = names[n[:-1]]
    return 440 * 2 ** ((k + 12 * (o + 1) - 69) / 12)


def tt(d):
    return np.arange(int(SR * d)) / SR


def add(b, t0, x, gain=1.0, pan=0.0):
    """add mono (or stereo 2xn) signal x to bus b at time t0 with constant-power pan"""
    i = int(round(t0 * SR))
    if x.ndim == 1:
        a = (pan + 1) * np.pi / 4
        x = np.stack([x * np.cos(a), x * np.sin(a)])
    if i < 0:
        x = x[:, -i:]; i = 0
    n = min(x.shape[1], N - i)
    if n > 0:
        bus[b][:, i:i + n] += x[:, :n] * gain


def env(n, a, d, curve=6.0):
    t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-6), np.exp(-(t - a) * curve / max(d, 1e-6)))
    return e


def noise(d):
    return rng.standard_normal(int(SR * d))


def bp(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, hi], 'bandpass', fs=SR, output='sos')
    return signal.sosfilt(sos, x)


def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, 'highpass', fs=SR, output='sos'), x)


def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, 'lowpass', fs=SR, output='sos'), x)


def fx(x, board):
    """run mono or stereo through a pedalboard chain"""
    st = x if x.ndim == 2 else np.stack([x, x])
    return board(st.astype(np.float32), SR).astype(np.float64)


# ---------------------------------------------------------------- drums
def kick(d=0.45, f0=160, f1=46):
    t = tt(d)
    f = f1 + (f0 - f1) * np.exp(-t * 32)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * np.exp(-t * 7.5)
    x += 0.5 * lp(noise(d), 3000) * np.exp(-t * 180)  # beater click
    return np.tanh(x * 1.8) * 0.9


def b808(f, d, glide_from=None):
    t = tt(d)
    fr = np.full_like(t, f)
    if glide_from:
        fr = f + (glide_from - f) * np.exp(-t * 18)
    ph = 2 * np.pi * np.cumsum(fr) / SR
    e = np.minimum(t / 0.004, 1) * np.exp(-t * 1.6) * np.clip((d - t) / 0.05, 0, 1)
    x = np.sin(ph) + 0.25 * np.sin(2 * ph)
    return np.tanh(x * e * 2.2) * 0.7


def clap():
    d = 0.5; t = tt(d); x = np.zeros_like(t)
    nz = bp(noise(d), 900, 4200)
    for k, off in enumerate([0, 0.011, 0.022, 0.031]):
        i = int(off * SR)
        e = np.exp(-(t[: len(t) - i]) * (140 if k < 3 else 16))
        x[i:] += nz[i:] * e
    return x * 0.5


def hat(d=0.06, open_=False):
    t = tt(d if not open_ else 0.35)
    x = hp(noise(len(t) / SR), 7000, 4)
    return x * np.exp(-t * (60 if not open_ else 9)) * 0.35


def doira_dum():
    d = 0.6; t = tt(d)
    f = 88 + 40 * np.exp(-t * 40)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6)
    x += 0.3 * bp(noise(d), 120, 600) * np.exp(-t * 30)
    j = jingles(0.5); x[:len(j)] += j * 0.35
    return x * 0.8


def doira_tak(bright=1.0):
    d = 0.25; t = tt(d)
    x = 0.6 * np.sin(2 * np.pi * 410 * t) * np.exp(-t * 45)
    x += bp(noise(d), 1500, 6000) * np.exp(-t * 70) * bright
    j = jingles(0.25); x[:len(j)] += j * 0.6
    return x * 0.5


def jingles(d):
    """frame-drum zils: a cloud of tiny metallic pings"""
    t = tt(d); x = np.zeros_like(t)
    for _ in range(14):
        i = int(rng.uniform(0, 0.02) * SR)
        f = rng.uniform(5200, 9800)
        x[i:] += np.sin(2 * np.pi * f * t[: len(t) - i] + rng.uniform(0, 6)) * np.exp(-t[: len(t) - i] * rng.uniform(25, 45))
    return hp(x, 4000) * 0.12


# ---------------------------------------------------------------- tonal
def dutar(f, d=0.9, bright=0.5):
    """Karplus-Strong plucked string with a soft body resonance"""
    n = int(SR * d); p = int(SR / f)
    buf = rng.uniform(-1, 1, p)
    buf = lp(buf, 2500 + 5000 * bright)
    x = np.zeros(n); x[:p] = buf
    a = np.zeros(p + 2); a[0] = 1; a[p] = -0.498; a[p + 1] = -0.498
    out = signal.lfilter([1.0], a, x)
    out = out + 0.4 * bp(out, 180, 900)
    return out * np.minimum(np.arange(n) / 30, 1) * 0.6


def supersaw(freqs, d, cutoff=3000, attack=0.005, rel=6.0, voices=7, spread=0.18):
    t = tt(d)
    st = np.zeros((2, len(t)))
    for f in freqs:
        for v in range(voices):
            det = (v - (voices - 1) / 2) / ((voices - 1) / 2) * spread
            ff = f * 2 ** (det / 12)
            ph = rng.uniform(0, 1)
            saw = 2 * ((ff * t + ph) % 1) - 1
            pan = (v / (voices - 1)) * 2 - 1
            a = (pan * .8 + 1) * np.pi / 4
            st[0] += saw * np.cos(a); st[1] += saw * np.sin(a)
    st /= (len(freqs) * voices) ** 0.6
    e = np.minimum(t / attack, 1) * np.exp(-t * rel / max(d, 1e-3))
    st = np.stack([lp(s, cutoff, 2) for s in st]) * e
    return st


def pad(freqs, d, cutoff_from, cutoff_to, gain=0.25):
    """slow detuned pad with an automated ladder filter"""
    st = supersaw(freqs, d, cutoff=12000, attack=0.6, rel=0.01, voices=5, spread=0.12)
    t = tt(d)
    st *= np.minimum(1, (d - t) / 0.4).clip(0, 1)
    lf = LadderFilter(mode=LadderFilter.Mode.LPF24, cutoff_hz=cutoff_from, resonance=0.15)
    out = np.zeros_like(st); blk = 1024
    for i in range(0, st.shape[1], blk):
        k = i / st.shape[1]
        lf.cutoff_hz = float(cutoff_from * (cutoff_to / cutoff_from) ** k)
        out[:, i:i + blk] = lf(st[:, i:i + blk].astype(np.float32), SR, reset=False)
    return out * gain


def bell(f, d=2.5):
    t = tt(d)
    mod = np.sin(2 * np.pi * f * 3.5 * t) * 2.2 * np.exp(-t * 3)
    x = np.sin(2 * np.pi * f * t + mod) * np.exp(-t * 2.2)
    x += 0.3 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 5)
    return x * np.minimum(t / 0.002, 1) * 0.3


# ---------------------------------------------------------------- fx
def sweep_noise(d, f_from, f_to, q=0.6, shape=None):
    """noise through a moving resonant band (ladder BPF automated in blocks)"""
    x = noise(d).astype(np.float32)
    lf = LadderFilter(mode=LadderFilter.Mode.BPF12, cutoff_hz=f_from, resonance=q)
    out = np.zeros(len(x)); blk = 512
    for i in range(0, len(x), blk):
        k = i / len(x)
        lf.cutoff_hz = float(f_from * (f_to / f_from) ** k)
        out[i:i + blk] = lf(np.stack([x[i:i + blk]] * 2), SR, reset=False)[0]
    t = tt(d)
    e = shape(t / d) if shape else np.ones_like(t)
    return out * e


def riser(d, f0=180, f1=6000):
    t = tt(d); k = t / d
    nz = sweep_noise(d, 300, 9000, 0.5, lambda k: k ** 2.2)
    f = f0 * (f1 / f0) ** (k ** 1.6)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.12 * k ** 2
    return (nz * 0.5 + tone)


def whoosh(d, up=True):
    shape = (lambda k: np.sin(np.pi * k ** (0.6 if up else 1.6)) ** 2)
    a, b = (400, 7000) if up else (7000, 300)
    return sweep_noise(d, a, b, 0.55, shape) * 0.9


def impact(big=1.0):
    d = 2.8; t = tt(d)
    boom = np.sin(2 * np.pi * np.cumsum(55 + 70 * np.exp(-t * 12)) / SR) * np.exp(-t * 1.8)
    crack = lp(noise(d), 6000) * np.exp(-t * 25)
    body = bp(noise(d), 80, 800) * np.exp(-t * 4) * 0.5
    x = np.tanh((boom * 1.4 + crack * 0.6 + body) * 1.5) * big
    return x


def reverse_swell(d=0.5, f=None):
    """reversed reverb tail of a hit, ending exactly at t0+d"""
    src = np.zeros(int(SR * (d + 0.1)))
    hit = doira_tak(1.5) if f is None else bell(f, 0.4)
    src[: len(hit)] += hit[: len(src)]
    wet = fx(src, Pedalboard([Reverb(room_size=0.9, damping=0.3, wet_level=1.0, dry_level=0.0, width=1.0)]))
    wet = wet[:, : int(SR * d)][:, ::-1]
    return wet * np.linspace(0, 1, wet.shape[1]) ** 2


# ================================================================ arrangement
BEAT = 0.5
NUMS = [0.0, 1.0, 2.0, 3.0, 4.0]
HITS1 = [4.5, 4.75, 5.0, 5.125, 5.25, 5.375]

# --- countdown: each number lands on a sub boom + doira dum, with a reversed swell into it
for i, t0 in enumerate(NUMS):
    add('bass', t0, b808(note('D2') if i % 2 == 0 else note('G1'), 0.42, glide_from=note('D3')), 0.35)
    add('drums', t0, doira_dum(), 0.7)
    add('drums', t0, kick(0.3, 140, 55), 0.3)
    if t0 > 0:
        add('fx', t0 - 0.5, reverse_swell(0.5), 0.6)
# ticking pulse: doira taks on off-beats, getting denser
for k in range(16):
    t0 = 0.25 + k * 0.25
    if t0 >= 4.0: break
    if k % 2 == 0 or t0 > 2.0:
        add('drums', t0, doira_tak(0.6 + t0 * 0.1), 0.25 + 0.05 * t0, pan=0.3 if k % 2 else -0.3)
# camera moves
add('fx', 0.62, whoosh(0.4), 0.5, pan=-0.2)      # dive into the 5
add('fx', 2.62, whoosh(0.4), 0.5, pan=0.2)       # spiral zoom out of 3
add('fx', 3.76, whoosh(0.3), 0.6, pan=-0.5)      # whip to 1
# dark drone bed (D + A + Eb rub), filter slowly opening through the build
add('music', 0.0, pad([note('A2'), note('D3'), note('Eb3'), note('A3')], 5.5, 350, 2400, 0.26))
# dutar ostinato on the countdown, sparse: D - Eb - D - C# (hijaz colour)
seq = ['D3', None, 'D3', 'Eb3', None, 'D3', 'F#3', None] * 2
for k, n in enumerate(seq):
    t0 = 1.0 + k * 0.25
    if n and t0 < 4.0:
        add('music', t0, dutar(note(n), 0.7, 0.4), 0.45, pan=-0.25)

# --- "1" build: accelerating hits + riser, 808 climbing
for j, h in enumerate(HITS1):
    add('drums', h, doira_tak(1.4), 0.55 + 0.06 * j, pan=(-1) ** j * 0.2)
    add('drums', h, kick(0.25, 180, 60), 0.35 + 0.05 * j)
    add('music', h, dutar(note(['D4', 'Eb4', 'F#4', 'G4', 'A4', 'Bb4'][j]), 0.5, 0.8), 0.5, pan=0.2)
add('fx', 4.0, riser(1.5), 0.65)
add('music', 4.0, pad([note('D3'), note('F#3'), note('A3'), note('C4')], 1.5, 400, 7000, 0.28))
add('bass', 4.0, b808(note('D2'), 1.4, glide_from=note('D1')), 0.3)

# --- pause: hard cut, two heartbeat thumps (5.62 / 5.8), suck-back into the drop
for h in [5.62, 5.80]:
    add('drums', h, kick(0.35, 120, 40), 0.7 if h < 5.7 else 0.55)
add('fx', 5.62, reverse_swell(0.38, note('D5')), 0.5)
add('fx', 5.72, whoosh(0.3, up=True), 0.35)

# --- DROP 6.0 - 10.0: four-on-the-floor + doira groove + dutar riff + supersaw stabs on the words
add('fx', 6.0, impact(1.0), 0.8)
for k in range(8):  # beats 6.0 .. 9.5
    t0 = 6.0 + k * BEAT
    if t0 >= 9.55: break
    add('drums', t0, kick(), 0.9)
    if k % 2 == 1: add('drums', t0, clap(), 0.55)
    add('drums', t0 + 0.25, hat(open_=(k % 2 == 1)), 0.32 if k % 2 else 0.45, pan=0.25)
    add('drums', t0 + 0.125, doira_tak(1.0), 0.22, pan=-0.35)
    add('drums', t0 + 0.375, doira_tak(0.8), 0.18, pan=-0.35)
    for s in (0.0625, 0.1875, 0.3125, 0.4375):
        add('drums', t0 + s, hat(0.03), 0.16, pan=0.4)
# 808 line (G harmonic minor): G - G - Eb - D
for t0, n, d in [(6.0, 'G1', 0.9), (7.0, 'G1', 0.45), (7.5, 'Bb1', 0.45), (8.0, 'Eb1', 0.9), (9.0, 'D1', 0.55)]:
    add('bass', t0, b808(note(n), d, glide_from=note(n) * 1.5), 0.75)
# stabs on each word slam
STABS = [(6.0, ['G3', 'Bb3', 'D4', 'G4']), (6.5, ['G3', 'Bb3', 'D4', 'G4']), (7.0, ['Eb3', 'G3', 'Bb3', 'Eb4']), (7.5, ['D3', 'F#3', 'A3', 'D4']),
         (8.0, ['G3', 'Bb3', 'D4', 'G4', 'D5'])]
for t0, ch in STABS:
    add('music', t0, supersaw([note(n) for n in ch], 0.45, cutoff=4200, rel=7), 0.55)
# dutar riff in 16ths (hijaz on D / G harmonic minor)
RIFF = ['G4', None, 'G4', 'A4', 'Bb4', None, 'A4', 'G4', 'F#4', None, 'G4', None, 'D4', 'Eb4', 'D4', None,
        'G4', None, 'G4', 'A4', 'Bb4', 'C5', 'D5', None, 'Eb5', 'D5', 'C5', 'Bb4', 'A4', None, 'F#4', None]
for k, n in enumerate(RIFF):
    t0 = 8.0 + k * 0.0625 * 2  # 8th-note riff over the lockup
    if n and t0 < 9.55:
        add('music', t0, dutar(note(n), 0.5, 0.7), 0.5, pan=-0.3)
        add('music', t0 + 0.004, dutar(note(n) * 1.003, 0.5, 0.5), 0.3, pan=0.35)
add('music', 6.0, pad([note('G2'), note('D3'), note('Bb3')], 2.0, 900, 2500, 0.18))
add('music', 8.0, pad([note('Eb2'), note('Bb2'), note('G3'), note('D4')], 1.55, 1200, 4000, 0.2))
add('fx', 8.0, impact(0.6), 0.45)

# --- zoom-through 9.55 -> 10.0
add('fx', 9.4, riser(0.6, 300, 8000), 0.6)
add('fx', 9.55, whoosh(0.45), 0.7)
add('fx', 9.5, reverse_swell(0.5, note('G5')), 0.5)

# --- end card 10.0 - 13.0
add('fx', 10.0, impact(0.9), 0.75)
add('bass', 10.0, b808(note('G1'), 1.6, glide_from=note('G2')), 0.55)
add('music', 10.0, pad([note('D3'), note('G3'), note('Bb3'), note('D4')], 3.0, 3000, 700, 0.3))
add('music', 10.0, supersaw([note(n) for n in ['G3', 'Bb3', 'D4', 'G4']], 1.5, cutoff=3500, rel=4), 0.45)
for k, (t0, n) in enumerate([(10.25, 'D5'), (10.5, 'Bb4'), (10.75, 'G4')]):
    add('music', t0, dutar(note(n), 0.9, 0.6), 0.4, pan=(k - 1) * 0.4)
# logo at 11.0: bell motif + soft doira
for t0, n in [(11.0, 'G5'), (11.12, 'D6'), (11.24, 'Bb5'), (11.5, 'G6')]:
    add('music', t0, bell(note(n), 2.0), 0.35, pan=0.15)
add('drums', 11.0, doira_dum(), 0.45)
add('bass', 11.0, b808(note('G1'), 1.2), 0.25)

# ================================================================ mix
t = np.arange(N) / SR
# sidechain: duck music + bass under each drop kick
duck = np.ones(N)
for k in range(8):
    t0 = 6.0 + k * BEAT
    if t0 >= 9.55: break
    i = int(t0 * SR); n = int(0.22 * SR)
    duck[i:i + n] = np.minimum(duck[i:i + n], 1 - 0.55 * np.exp(-np.arange(n) / SR * 16))
bus['music'] *= duck; bus['bass'] *= 0.6 + 0.4 * duck

rev_short = Pedalboard([Reverb(room_size=0.35, damping=0.5, wet_level=0.18, dry_level=1.0, width=0.9)])
rev_long = Pedalboard([Reverb(room_size=0.85, damping=0.4, wet_level=0.35, dry_level=1.0, width=1.0)])
drums = fx(bus['drums'], Pedalboard([Compressor(threshold_db=-14, ratio=3, attack_ms=3, release_ms=80)]))
drums = fx(drums, rev_short)
music = fx(bus['music'], Pedalboard([HighpassFilter(140), Chorus(rate_hz=0.4, depth=0.15, mix=0.25)]))
music = fx(music, rev_long)
fxb = fx(bus['fx'], Pedalboard([HighpassFilter(60), Reverb(room_size=0.7, wet_level=0.3, dry_level=1.0, width=1.0)]))
bass = fx(bus['bass'], Pedalboard([Distortion(drive_db=4)]))
bass = np.stack([lp(b, 160, 2) + 0.12 * b for b in bass])
bass = np.stack([hp(b, 32, 2) for b in bass])

mix = drums * 0.9 + music * 0.75 + fxb * 0.7 + bass * 0.9
# pause before the drop: everything but the heartbeat hushes
gate = np.ones(N)
a, b = int(5.5 * SR), int(5.98 * SR)
gate[a:b] = 0.18
gate[a - 480:a] = np.linspace(1, 0.18, 480)
mix[:, :] *= gate
# section dynamics: countdown restrained, build swells, drop hits hardest
sec = np.interp(t, [0, 3.9, 4.0, 5.45, 5.5, 5.99, 6.0, 9.9, 10.0, 13], [.5, .58, .62, .95, .95, .95, 1.0, 1.0, .9, .85])
mix *= sec
# fade in / out
mix *= np.clip(t / 0.03, 0, 1)
mix *= np.clip((DUR - t) / 1.2, 0, 1) ** 1.5

master = Pedalboard([HighpassFilter(28), Compressor(threshold_db=-12, ratio=2.5, attack_ms=10, release_ms=120),
                     Limiter(threshold_db=-1.0, release_ms=80)])
mix = fx(mix, master)
mix /= np.max(np.abs(mix)) / 0.93

from scipy.io import wavfile
wavfile.write('music.wav', SR, (mix.T * 32767).astype(np.int16))
print('music.wav', mix.shape, 'peak', np.max(np.abs(mix)), 'rms dB', 20 * np.log10(np.sqrt(np.mean(mix ** 2))))
