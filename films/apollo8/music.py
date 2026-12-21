"""The Apollo 8 film's score and its sounds, written with NumPy. Original synthesis, no samples, no recordings.
The Earth theme is our own. Under "there is a Santa Claus" a music box plays the opening of "Jingle Bells"
(James Lord Pierpont, 1857), which is in the public domain. The radio beeps are plain sine tones at the Quindar
frequencies NASA used (2525 Hz and 2475 Hz).
Run inside films/apollo8:  python music.py  ->  media/music.wav (the score), media/head.wav (its first hit) and media/fx.wav (the sounds)
Times are film seconds and follow the shot list in src/index.tsx (88 s, 18 shots)."""
import os, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
os.makedirs('media', exist_ok=True)
SR = 48000; T = 88.0; N = int(SR * T); rng = np.random.default_rng(1968)
f = lambda m: 440 * 2 ** ((m - 69) / 12)
tt = lambda d: np.arange(int(d * SR)) / SR
def lp(x, c, o=2): return sosfilt(butter(o, c, 'low', fs=SR, output='sos'), x)
def hp(x, c, o=2): return sosfilt(butter(o, c, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
def nr(x): return x / (np.sqrt(np.mean(x ** 2)) + 1e-9)
def env(d, a=.01, r=.05):
    t = tt(d); return np.minimum(t / max(a, 1e-4), 1) * np.clip((d - t) / max(r, 1e-4), 0, 1)
# two stems, each with a dry and a reverb send: the score (music) and the sounds (fx)
BUS = {k: [np.zeros((N, 2)), np.zeros((N, 2))] for k in ('mu', 'fx', 'hd')}
def put(x, t, g=1, pan=0, rv=.3, bus='mu'):
    i = int(t * SR)
    if i < 0: x = x[-i:]; i = 0
    x = x[:N - i]
    if len(x) <= 0: return
    st = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * g
    BUS[bus][0][i:i + len(x)] += st; BUS[bus][1][i:i + len(x)] += st * rv
def fx(x, t, g=1, pan=0, rv=.15): put(x, t, g, pan, rv, 'fx')

# ================= instruments =================
def pad(ms, t0, d, v=.2, pan=0, rv=.6, cut=1100, att=1.0, rel=1.4):
    """a soft string pad: detuned saws, filtered dark, slow in and out"""
    t = tt(d + rel); x = np.zeros(len(t))
    for m in ms:
        for k in range(3):
            F = f(m) * 2 ** (rng.normal(0, 7) / 1200); ph = np.cumsum(F * (1 + .003 * np.sin(2 * np.pi * 4.6 * t + rng.random() * 6))) / SR + rng.random()
            x += 2 * (ph % 1) - 1
    x = lp(x, cut, 2) / (3 * len(ms))
    e = np.minimum(t / att, 1) * np.clip((d + rel - t) / rel, 0, 1)
    put(x * e, t0, v, pan, rv)
def piano(m, d=3.5, v=1):
    t = tt(d); F = f(m)
    x = sum(np.sin(2 * np.pi * F * k * np.sqrt(1 + .0004 * k * k) * t) * np.exp(-t * (.9 + .7 * k)) / k ** 1.3 for k in range(1, 7))
    return (x + lp(rng.normal(0, 1, len(t)), 2500) * np.exp(-t * 120) * .15) * np.minimum(t / .004, 1) * np.minimum((d - t) / .2, 1) * v
def bell(m, d=3, v=1):
    """music box and celesta"""
    t = tt(d); F = f(m)
    x = sum(np.sin(2 * np.pi * F * r * t) * np.exp(-t * (1.6 + 1.6 * i)) * a for i, (r, a) in enumerate([(1, 1), (2.0, .35), (3.01, .18), (4.2, .08)]))
    return x * np.minimum(t / .002, 1) * v
def voice(m, d, v=1, n=5, spread=9):
    """a soft choir 'ah': detuned voices, slow vibrato, vowel formants"""
    t = tt(d + .5); x = np.zeros(len(t))
    for k in range(n):
        F = f(m) * 2 ** (rng.normal(0, spread) / 1200)
        vib = 1 + .006 * np.sin(2 * np.pi * (5.2 + rng.uniform(-.4, .4)) * t + rng.random() * 6) * np.minimum(t / .5, 1)
        ph = np.cumsum(F * vib) / SR + rng.random(); x += 2 * (ph % 1) - 1
    form = bp(x, 600, 860) + .55 * bp(x, 980, 1250) + .22 * bp(x, 2300, 2700) + .08 * lp(x, 300)
    e = np.minimum(t / .35, 1) * np.clip((d + .5 - t) / .6, 0, 1)
    return form * e * v / n
def brass(ms, t0, d, v=.2, rv=.5):
    """a warm horn swell for the launch: a brighter pad that opens up as it grows"""
    t = tt(d + 1); x = np.zeros(len(t))
    for m in ms:
        for k in range(2):
            F = f(m) * 2 ** (rng.normal(0, 5) / 1200); ph = np.cumsum(F * np.ones(len(t))) / SR + rng.random(); x += 2 * (ph % 1) - 1
    sw = np.minimum(t / (d * .7), 1)
    y = lp(x, 500, 2) * (1 - sw) + lp(x, 1800, 2) * sw
    put(y / (2 * len(ms)) * sw ** 1.5 * np.clip((d + 1 - t) / 1, 0, 1), t0, v, 0, rv)
def drum(v=1, lo=46):
    t = tt(2.4); return (np.sin(2 * np.pi * (lo * t + 8 * (1 - np.exp(-t * 9)))) * np.exp(-t * 2.2) + lp(rng.normal(0, 1, len(t)), 200) * np.exp(-t * 6) * .6) * v
def pulse(v=1, lo=55):
    """a soft low heartbeat-like pulse"""
    t = tt(.7); return lp(np.sin(2 * np.pi * (lo * t + 2 * (1 - np.exp(-t * 20)))) * np.exp(-t * 9), 200) * v
def ring(m, d, v=1):
    """bowed metal: inharmonic partials that swell and fade, cold"""
    t = tt(d); F = f(m)
    x = sum(np.sin(2 * np.pi * F * r * t + rng.random() * 6) * a * (1 + .2 * np.sin(2 * np.pi * (.3 + i * .17) * t)) for i, (r, a) in enumerate([(1, 1), (2.76, .5), (5.40, .3), (8.93, .18)]))
    return x * np.minimum(t / (d * .4), 1) * np.clip((d - t) / (d * .4), 0, 1) * v
def jingle(v=1, d=.35):
    """one shake of sleigh bells: a few small bells struck at once"""
    t = tt(d); x = np.zeros(len(t))
    for k in range(6):
        F = rng.uniform(3200, 7200); o = int(rng.uniform(0, .03) * SR)
        y = np.sin(2 * np.pi * F * t) * np.exp(-t * rng.uniform(14, 30)) + .4 * np.sin(2 * np.pi * F * 2.4 * t) * np.exp(-t * 40)
        x[o:] += y[:len(t) - o]
    return (x / 6 + hp(rng.normal(0, 1, len(t)), 5000) * np.exp(-t * 60) * .3) * v

def melody(notes, t0, q, inst, g, pan=0, rv=.7, **kw):
    """notes: (midi or None, beats); q: seconds per beat. Returns the end time"""
    u = t0
    for m, b in notes:
        if m is not None: put(inst(m, **kw), u, g, pan, rv)
        u += b * q
    return u

# the Earth theme (ours), D major
THEME_A = [(78, 2), (76, 1), (74, 1), (69, 2), (71, 1), (74, 1), (76, 4)]
THEME_B = [(78, 2), (81, 1), (79, 1), (78, 2), (76, 1), (74, 1), (74, 4)]
up = lambda ns, k: [(None if m is None else m + k, b) for m, b in ns]

# ================= the score =================
# 0.0-3.2  S1 the far side: a deep drone, a hit as the title lands, high glass
pad([26, 33, 38], 0, 3.6, .3, 0, .5, 380, .05, 1.0)
# the hit and the first bell go in their own file (head.wav): the assembler fades the music in over 0.8 s, and these land at 0.12 s
put(drum(1.0, 38), .12, .55, 0, .6, 'hd'); put(bell(86, 4.5, .7), .2, .05, -.4, .95, 'hd')
for t_, m, p in [(.95, 93, .35), (1.8, 90, -.1)]: put(bell(m, 4.5, .7), t_, .05, p, .95)
# 3.2-8.0  S2 three men behind the Moon: D minor to B flat, a slow pulse
pad([38, 41, 45, 50], 3.2, 2.5, .17, 0, .6, 900, .6, 1.0)
pad([34, 38, 41, 46], 5.7, 2.4, .17, 0, .6, 900, .6, .9)
for k in range(6): put(pulse(.9), 3.35 + k * .8, .5, 0, .2)
# 8.0-10.8  S3 the fox: the Earth theme on a music box, the book lights up
u = melody(up(THEME_A[:6], 12), 8.25, .3, bell, .1, .25, .7, d=2.4)
for k, m in enumerate([86, 90, 93, 98, 102]): put(bell(m, 2.0, .7), 10.05 + k * .07, .05, .3 - k * .1, .9)
# 10.8-17.7  S4 liftoff: a horn swell D - G - A under the roar, drums on the cuts
brass([38, 45, 50, 54], 10.8, 3.3, .3)
brass([43, 50, 55, 59], 14.0, 1.9, .3)
brass([45, 52, 57, 61], 15.8, 1.7, .32)
put(drum(1, 40), 10.82, .5, 0, .5); put(drum(1, 44), 14.0, .45, 0, .5)
# 17.7-22.6  S5 leaving Earth: sudden open space, the theme on piano, left hanging
pad([50, 57, 62, 66], 17.75, 2.4, .14, 0, .8, 1500, 1.2, 1.2); pad([43, 55, 59, 62], 20.15, 2.4, .14, 0, .8, 1500, 1.0, 1.2)
melody(THEME_A[:6], 17.8, .6, piano, .2, -.1, .7, d=3.4)
put(piano(64, 3), 22.1, .17, -.1, .7)
# 22.6-28.2  S6 behind the Moon: B minor to G, the pulse quickens
pad([35, 42, 47, 50], 22.6, 2.7, .17, 0, .6, 900, .5, .8); pad([31, 38, 47, 50], 25.2, 3.0, .19, 0, .6, 1000, .4, .8)
for k in range(10): put(pulse(1), 22.75 + k * .55, .45 + .03 * k, 0, .2)
# 28.2-35.0  S7 Earthrise: the whole theme, choir and celesta, D - G - A
for t_, ch in [(28.3, [38, 50, 54, 57]), (30.55, [43, 50, 55, 59]), (32.8, [45, 52, 57, 61])]:
    pad(ch, t_, 2.4, .17, 0, .8, 1600, .8, 1.0)
    for m in ch[1:]: put(voice(m, 2.2), t_, .13, 0, .95)
melody(THEME_A, 28.35, .56, bell, .11, .2, .8, d=3)
melody(THEME_A, 28.35, .56, piano, .1, -.2, .7, d=3)
# 35.0-38.5  S8 Christmas in orbit: sleigh bells, the theme's answer on celesta
pad([38, 50, 54, 57], 35.0, 1.8, .13, 0, .8, 1700, .4, .8); pad([45, 52, 57, 61], 36.8, 1.7, .13, 0, .8, 1700, .4, .9)
melody(THEME_B[:6], 35.05, .44, bell, .1, .2, .8, d=2.5)
for k in range(8): put(jingle(.6 + .4 * (k % 2 == 0)), 35.05 + k * .44, .05, -.3, .5)
# 38.5-44.0  S9 losing the signal: the music thins to one low note
pad([38, 45], 38.5, 5.2, .15, 0, .6, 500, .4, .6)
put(bell(74, 4), 38.55, .04, .2, .9)
# 44.0-50.0  S10 one engine: cold, a clashing drone, bowed metal, a clock
pad([26, 27, 38], 44.0, 6.0, .22, 0, .5, 380, 1.2, .5)
put(ring(62, 5.6), 44.2, .06, -.3, .9); put(ring(69, 4.0), 46.0, .04, .3, .9)
# 50.0-53.6  S11 Houston waits: the clock goes on, a low D minor
pad([38, 41, 45], 50.0, 3.6, .14, 0, .5, 700, .3, .5)
def tick(v=1):
    t = tt(.05); return hp(rng.normal(0, 1, len(t)), 2500) * np.exp(-t * 180) * v + np.sin(2 * np.pi * 2100 * t) * np.exp(-t * 120) * .3 * v
for k in range(19): put(tick(.6 if k % 2 == 0 else .4), 44.3 + k * .5, .11, .35, .2)
# 53.6-59.2  S12 the burn home: building, D minor - B flat - C - A, the pulse doubles, then a hard stop
for t_, ch in [(53.6, [38, 45, 50, 53]), (55.0, [34, 41, 50, 53]), (56.4, [36, 43, 52, 55]), (57.8, [33, 45, 52, 57, 61])]:
    pad(ch, t_, 1.4, .16 + .03 * (t_ - 53.6), 0, .5, 900 + 250 * (t_ - 53.6), .15, .05)
u = 53.65; gap = .5
while u < 59.1:
    put(pulse(1, 52), u, .5 + .06 * (u - 53.6), 0, .15); u += gap; gap = max(.2, gap * .93)
put(drum(1, 42), 53.9, .5, 0, .5)
# 59.2-62.3  S13 a voice: half a second of nothing, then a high, held breath
pad([69, 74, 78], 59.8, 2.5, .05, 0, .9, 2500, 1.5, .4)
# 62.3-65.9  S14 "there is a Santa Claus": warm D major, sleigh bells, a music box plays Jingle Bells
pad([38, 50, 54, 57, 62], 62.3, 3.6, .16, 0, .8, 1800, .3, 1.2)
for m in [62, 66, 69]: put(voice(m, 3.2), 62.35, .1, 0, .95)
JB = [(78, 1), (78, 1), (78, 2), (78, 1), (78, 1), (78, 2), (78, 1), (81, 1), (74, 1.5), (76, .5), (78, 4)]
melody(JB, 62.35, .24, bell, .1, .25, .7, d=1.8)
for k in range(14): put(jingle(.5 + .5 * (k % 2 == 0)), 62.35 + k * .24, .06, -.3, .5)
# 65.9-69.8  S15 splashdown: gentle, the theme's first notes on piano
pad([43, 50, 55, 59], 65.9, 2.0, .12, 0, .8, 1400, .6, 1.0); pad([38, 50, 54, 57], 67.9, 2.0, .12, 0, .8, 1400, .6, 1.0)
melody(THEME_A[:3], 66.0, .6, piano, .15, -.1, .7, d=3)
# 69.8-77.4  S16 the Earth: the theme's answer, everything together, rising to the title
for t_, ch in [(69.85, [38, 50, 54, 57]), (71.65, [35, 50, 54, 59]), (73.45, [43, 50, 55, 59]), (75.25, [45, 52, 57, 61])]:
    pad(ch, t_, 1.9, .16 + .01 * (t_ - 69.8), 0, .8, 1500 + 60 * (t_ - 69.8), .5, .9)
    for m in ch[1:]: put(voice(m, 1.8), t_, .12 + .006 * (t_ - 69.8), 0, .95)
melody(THEME_B, 69.9, .6, piano, .2, -.15, .7, d=3.5)
melody(up(THEME_B, 12), 69.9, .6, bell, .07, .25, .8, d=3)
# 77.4-82.0  S17 the title: the theme comes home on D, a low drum, a bell
pad([26, 38, 50, 54, 57, 62], 77.4, 3.8, .24, 0, .9, 1700, .1, 1.4)
for m in [62, 66, 69, 74]: put(voice(m, 3.6), 77.4, .12, 0, .95)
put(drum(1, 38), 77.42, .5, 0, .7); put(bell(74, 5), 77.9, .1, .1, .95); put(bell(86, 5), 77.92, .05, -.2, .95)
put(piano(50, 4.5), 77.4, .2, 0, .7); put(piano(62, 4.5), 77.4, .14, 0, .7)
# 82.0-88.0  S18 the fox: the theme on the music box, a last chime
pad([50, 57, 62, 66], 82.0, 5.0, .1, 0, .8, 1600, .8, 1.0)
melody(up(THEME_A[:6], 12), 82.4, .42, bell, .1, .25, .7, d=2.6)
for t_, m in [(85.9, 86), (86.05, 90), (86.2, 93)]: put(bell(m, 2.0), t_, .06, .3, .8)

# ================= sounds =================
def rocket(d, near=1.0):
    """the Saturn V: a ground-shaking rumble, a roar, and the crackle of the exhaust"""
    t = tt(d); n = rng.normal(0, 1, len(t))
    flutter = 1 + .25 * nr(lp(rng.normal(0, 1, len(t)), 5))
    rumble = nr(lp(n, 85, 4)) * 1.0 * flutter
    roar = nr(bp(rng.normal(0, 1, len(t)), 120, 900)) * .55 * flutter
    sp = (rng.random(len(t)) < 420 / SR) * rng.pareto(2.2, len(t))
    crk = nr(bp(np.convolve(sp, np.exp(-np.arange(240) / 30), 'same'), 250, 4200)) * .45 * near
    hiss = nr(bp(rng.normal(0, 1, len(t)), 1500, 6000)) * .12 * near
    return rumble + roar + crk + hiss
def ignite(lo=34):
    """an engine lighting, felt through the hull: a deep push and a short burst"""
    t = tt(1.6); return np.sin(2 * np.pi * (lo * t + 10 * (1 - np.exp(-t * 12)))) * np.exp(-t * 2.2) + nr(lp(rng.normal(0, 1, len(t)), 500)) * np.exp(-t * 9) * .4
def burn(d):
    """the engine running, heard only as a low rumble in the structure"""
    t = tt(d); n = rng.normal(0, 1, len(t))
    return nr(lp(n, 70, 4)) * .8 + nr(bp(rng.normal(0, 1, len(t)), 80, 320)) * .3 * (1 + .3 * np.sin(2 * np.pi * 7 * t))
def static(d):
    """radio static: band-limited hiss, flutter and crackles"""
    t = tt(d); n = bp(rng.normal(0, 1, len(t)), 400, 3200)
    sp = (rng.random(len(t)) < 30 / SR) * rng.uniform(.5, 2, len(t))
    crk = hp(np.convolve(sp, np.exp(-np.arange(300) / 20), 'same'), 1200)
    return nr(n) * (.7 + .3 * nr(lp(rng.normal(0, 1, len(t)), 3)) * .3) + crk * 1.5
def quindar(fq): return np.sin(2 * np.pi * fq * tt(.25)) * env(.25, .005, .005)
def hum(d):
    """the cabin: fans and pumps"""
    t = tt(d); x = sum(np.sin(2 * np.pi * 118 * k * t + k) * a for k, a in [(1, 1), (2, .5), (3, .25)])
    return x * .25 + nr(bp(rng.normal(0, 1, len(t)), 180, 1400)) * .5 * (1 + .1 * np.sin(2 * np.pi * .4 * t))
def beep(fq=1250, d=.09): return np.sin(2 * np.pi * fq * tt(d)) * env(d, .004, .01)
def page(v=1):
    t = tt(.6); n = rng.normal(0, 1, len(t)); return bp(n, 600, 4000) * np.exp(-((t - .18) / .09) ** 2) * v
def whoosh(d, pk=.7):
    t = tt(d); n = rng.normal(0, 1, len(t))
    e = np.where(t < d * pk, (t / (d * pk)) ** 2.4, np.clip(1 - (t - d * pk) / (d * (1 - pk)), 0, 1) ** 1.6)
    return (lp(hp(n, 200), 900) * (1 - e * .5) + lp(hp(n, 1500), 5000) * e * .5) * e
def sea(d):
    """open ocean: slow swells, the wash of small waves, a little wind"""
    t = tt(d); sw = .55 + .45 * np.sin(2 * np.pi * t / 4.2) ** 2
    wash = nr(bp(rng.normal(0, 1, len(t)), 250, 2600)) * (.4 + .6 * np.clip(np.sin(2 * np.pi * t / 2.1 + 1), 0, 1) ** 2)
    return (nr(lp(rng.normal(0, 1, len(t)), 220, 3)) * .8 + wash * .5) * sw + nr(bp(rng.normal(0, 1, len(t)), 500, 1200)) * .12
def room(d):
    """a big quiet room: air conditioning and a far murmur"""
    t = tt(d); return nr(lp(rng.normal(0, 1, len(t)), 300, 3)) * .6 + nr(bp(rng.normal(0, 1, len(t)), 300, 900)) * .15
def pop(v=1):
    t = tt(.12); return np.sin(2 * np.pi * (500 * t + 300 * t * (1 - t * 4))) * np.exp(-t * 45) * v
def click(v=1):
    t = tt(.06); return (hp(rng.normal(0, 1, len(t)), 2000) * np.exp(-t * 200) + np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 90) * .4) * v
def fade(x, a=.05, r=.05): return x * env(len(x) / SR, a, r)

def fxl(x, t, db, pan=0, rv=.15):
    """place a sound at a set loudness: db is its RMS in the finished mix (music sits near -21)"""
    fx(x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * 10 ** (db / 20), t, 1, pan, rv)

fxl(fade(static(3.2), .4, .5), 0, -42, .3, .1)                                             # S1: faint hiss of space radio
fxl(fade(hum(4.85), .3, .15), 3.2, -34, 0, .1)                                             # S2: the cabin
for t_, q in [(4.1, 1250), (5.9, 1500), (7.25, 1250)]: fxl(beep(q), t_, -30, .2, .2)
fxl(page(), 8.9, -26, 0, .3); fxl(whoosh(.9, .8), 9.95, -27, -.3, .3)                      # S3: the page, into the story
a = rocket(3.3); a *= np.minimum(tt(3.3) / 1.4, 1) ** 1.5 * .6 + .25                       # S4: ignition, close, building
fxl(fade(a, .05, .1), 10.8, -15, 0, .1)
b = rocket(3.75, .5); b = lp(b, 2500) * np.clip((3.75 - tt(3.75)) / .3, 0, 1)             #     the far view, cut to silence at 17.7
fxl(fade(b, .03, .03), 14.0, -17, 0, .15)
fxl(ignite(), 25.2, -19, 0, .2); fxl(fade(burn(3.05), .3, .1), 25.2, -25, 0, .2)           # S6: the engine lights behind the Moon
fxl(quindar(2525), 38.5, -30, 0, .05)                                                      # S9: a last call (before the line at 38.8), then static, then nothing
s = static(4.8); s *= np.linspace(.4, 1, len(s)); fxl(fade(s, .3, .01), 38.9, -33, .1, .05)
fxl(fade(room(3.65), .2, .1), 50.0, -36, 0, .3)                                            # S11: Houston
fxl(ignite(32), 53.9, -18, 0, .2); fxl(fade(burn(5.3), .2, .01), 53.9, -23, 0, .2)         # S12: the burn home, cut off at 59.2
s = static(5.9); s *= np.minimum(tt(5.9) / 1.6, 1); fxl(fade(s, .01, .2), 60.0, -37, .1, .05)  # S13-14: static under the voice
fxl(quindar(2525), 62.05, -30, 0, .05); fxl(quindar(2475), 65.7, -30, 0, .05)
fxl(fade(sea(4.0), .4, .2), 65.9, -27, 0, .2)                                              # S15: the Pacific
fxl(page(.8), 82.15, -28, 0, .3)                                                           # S18: title, buttons pop in, then click
fxl(pop(), 83.3, -28, -.3, .2); fxl(pop(), 83.55, -28, .3, .2); fxl(click(), 84.52, -26, -.3, .2); fxl(click(), 85.22, -26, .3, .2)

# ================= reverb, level, write =================
L = int(3.0 * SR); ir = np.stack([lp(hp(rng.normal(0, 1, L), 160), 4500) for _ in (0, 1)], 1) * np.exp(-np.arange(L) / SR * 1.7)[:, None]
ir[:int(.02 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(0))
tn = np.arange(N) / SR
def proc(d, w):
    x = d + np.stack([fftconvolve(w[:, c], ir[:, c])[:N] for c in (0, 1)], 1) * .85
    return np.stack([hp(x[:, c], 24) for c in (0, 1)], 1)
def duck(x):
    """the sounds step down under the narration, but only as far as needed: at least 12 dB under the voice, line by line"""
    g = np.ones(N)
    if not os.path.exists('media/voice.json'): return g
    from scipy.io import wavfile as wf
    _, v = wf.read('media/voice.wav'); v = v / 32767.; m = x.mean(1)
    for d in json.load(open('media/voice.json')):
        a, b = int(d['start'] * SR), int(d['end'] * SR)
        vr = np.sqrt(np.mean(v[a:b] ** 2)); fr = np.sqrt(np.mean(m[a:b] ** 2)) + 1e-9
        k = min(1., vr * 10 ** (-12 / 20) / fr)
        if k < 1: g[max(0, a - int(.15 * SR)):b + int(.3 * SR)] = np.minimum(g[max(0, a - int(.15 * SR)):b + int(.3 * SR)], k); print(f'  sounds under line {d["line"]}: {20 * np.log10(k):.1f} dB')
    w = int(.15 * SR); return np.convolve(g, np.ones(w) / w, 'same')
def finish(name, peak):
    """a hard stop is real silence: what comes after a cut is processed on its own, so no reverb tail leaks back in"""
    d, w = BUS[name]; cuts = {'mu': [(59.2, 59.75)], 'fx': [(17.7, 25.0), (59.2, 59.95)], 'hd': []}[name]
    x = np.zeros((N, 2)); edges = [0.] + [v for c in cuts for v in c] + [T]
    for s0, s1 in zip(edges[0::2], edges[1::2]):
        i0 = int(s0 * SR); dd = d.copy(); ww = w.copy(); dd[:i0] = 0; ww[:i0] = 0
        g = np.clip((tn - s0) / .15, 0, 1) if s0 > 0 else 1
        x += proc(dd, ww) * (g * np.clip((s1 - tn) / .03, 0, 1) * (tn < s1))[:, None]
    x *= np.clip((T - tn) / .6, 0, 1)[:, None]
    global MG
    if name == 'mu': g1 = 1.1 / (np.abs(x).max()); y = np.tanh(x * g1); MG = (g1, peak / np.abs(y).max()); y = y * MG[1]
    elif name == 'hd': y = np.tanh(x * MG[0]) * MG[1]   # the same gain as the music, so it sits where it did
    else:
        x *= duck(x)[:, None]; y = np.tanh(x)
    wavfile.write(f'media/{ {"mu": "music", "fx": "fx", "hd": "head"}[name]}.wav', SR, (y * 32767).astype(np.int16)); return y
m = finish('mu', .9); h = finish('hd', .9); s_ = finish('fx', 1)
mix = np.tanh(((m + h) * .6 + s_) * 1.05); wavfile.write('media/preview-mix.wav', SR, (mix / max(1, np.abs(mix).max() / .95) * 32767).astype(np.int16))
for name, y in (('music', m * .6), ('fx', s_), ('mix', mix)):
    r = [20 * np.log10(np.sqrt(np.mean(y[int(a * SR):int(b * SR)] ** 2)) + 1e-9) for a, b in zip(range(0, 88, 4), range(4, 92, 4))]
    print(f'{name:5} rms dB per 4 s:', ' '.join(f'{v:4.0f}' for v in r), ' peak', round(float(np.abs(y).max()), 2))
