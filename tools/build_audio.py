#!/usr/bin/env python3
"""Synthesize the game's instrument samples and sound effects into assets/audio/*.mp3.

Everything is generated from numbers (no recordings), so the output is reproducible:
  python3 tools/build_audio.py            # writes assets/audio
  python3 tools/build_audio.py --wav DIR  # also keeps the WAV masters for listening
Instruments are single notes at a reference pitch; the game pitches them with playbackRate.
"""
import argparse, os, subprocess, tempfile, wave
import numpy as np
from scipy import signal

SR = 44100
rng = np.random.default_rng(20261214)
ROOT = os.path.join(os.path.dirname(__file__), '..')


def t(sec):
    return np.arange(int(sec * SR)) / SR


def noise(sec):
    return rng.standard_normal(int(sec * SR))


def bp(x, lo, hi, order=2):
    return signal.sosfilt(signal.butter(order, [lo, hi], 'bandpass', fs=SR, output='sos'), x)


def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, 'lowpass', fs=SR, output='sos'), x)


def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, 'highpass', fs=SR, output='sos'), x)


def decay(sec, tau, attack=0.002):
    tt = t(sec)
    env = np.exp(-tt / tau)
    a = int(attack * SR)
    if a > 0:
        env[:a] *= np.linspace(0, 1, a)
    return env


def fade_out(x, sec=0.03):
    n = min(len(x), int(sec * SR))
    x[-n:] *= np.linspace(1, 0, n)
    return x


def pad(x, sec):
    n = int(sec * SR)
    return np.pad(x, (0, max(0, n - len(x))))[:n] if len(x) < n else x


def place(dst, src, at):
    i = int(at * SR)
    end = min(len(dst), i + len(src))
    dst[i:end] += src[:end - i]
    return dst


def reverb(x, size=1.4, mix=0.18, damp=3500):
    """Convolution with a decaying, darkened noise tail: a small stone hall."""
    x = fade_out(np.array(x, dtype=float), 0.08)  # no hard stop under the tail
    ir = lp(noise(size), damp) * np.exp(-t(size) / (size / 5))
    ir[: int(0.012 * SR)] = 0  # pre-delay
    wet = signal.fftconvolve(x, ir)[: len(x) + len(ir)]
    wet /= np.max(np.abs(wet)) + 1e-9
    dry = np.pad(x, (0, len(wet) - len(x)))
    out = (1 - mix) * dry / (np.max(np.abs(dry)) + 1e-9) + mix * wet
    return trim(out)


def trim(x, floor=1e-4):
    idx = np.nonzero(np.abs(x) > floor * np.max(np.abs(x)))[0]
    x = x[: idx[-1] + 1] if len(idx) else x
    return fade_out(x, 0.02)


def norm(x, peak=0.89):
    x = hp(np.asarray(x, dtype=float), 35)  # no DC or sub-bass rumble
    return x * (peak / (np.max(np.abs(x)) + 1e-9))


# ---------- instruments ----------

def oud(freq, sec=2.6):
    """Karplus-Strong string with a pick transient and a hollow wooden body."""
    n = int(sec * SR)
    period = SR / freq
    p = int(period)
    frac = period - p
    buf = lp(rng.uniform(-1, 1, p), freq * 9)
    out = np.zeros(n)
    line = np.concatenate([buf, np.zeros(n)])
    loss = 0.9965
    for i in range(p, n + p):
        a = line[i - p]
        b = line[i - p - 1] if i - p - 1 >= 0 else 0.0
        line[i] = loss * ((1 - frac) * (0.5 * (a + b)) + frac * b) if i >= p else line[i]
    out = line[p : p + n]
    body = 0.7 * out + 0.35 * bp(out, 90, 260) + 0.25 * bp(out, 380, 900)
    pick = bp(noise(0.02), 2000, 6000) * decay(0.02, 0.004) * 0.25
    body[: len(pick)] += pick
    return norm(reverb(body * decay(sec, 0.9, 0.001), 1.2, 0.12))


def ney(freq, sec=3.0):
    """End-blown reed flute: soft fundamental, weak upper partials, lots of breath."""
    tt = t(sec)
    vib = 1 + 0.006 * np.sin(2 * np.pi * 5.2 * tt) * np.clip((tt - 0.4) / 0.6, 0, 1)
    phase = 2 * np.pi * freq * np.cumsum(vib) / SR
    tone = np.sin(phase) + 0.28 * np.sin(2 * phase) + 0.12 * np.sin(3 * phase) + 0.05 * np.sin(4 * phase)
    breath = bp(noise(sec), freq * 0.9, freq * 3.2) * 0.07 + bp(noise(sec), 1500, 4000) * 0.01
    env = np.clip(tt / 0.18, 0, 1) ** 1.5 * np.clip((sec - tt) / 0.5, 0, 1)
    swell = 1 + 0.15 * np.sin(2 * np.pi * 0.35 * tt)
    return norm(reverb((tone + breath) * env * swell, 1.8, 0.25))


def dum():
    tt = t(0.6)
    f = 62 + 55 * np.exp(-tt / 0.04)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * decay(0.6, 0.18, 0.001)
    slap = lp(noise(0.6), 900) * decay(0.6, 0.012) * 0.4
    return norm(reverb(body + slap, 0.8, 0.1))


def tak():
    ring = np.sin(2 * np.pi * 720 * t(0.25)) * decay(0.25, 0.03) * 0.5
    crack = bp(noise(0.25), 2500, 7000) * decay(0.25, 0.012, 0.0005)
    return norm(reverb(ring + crack, 0.6, 0.12))


def ka():
    crack = bp(noise(0.2), 1800, 5000) * decay(0.2, 0.009, 0.0005)
    return norm(reverb(crack + 0.3 * np.sin(2 * np.pi * 540 * t(0.2)) * decay(0.2, 0.02), 0.5, 0.1)) * 0.8


def riq():
    out = np.zeros(int(0.35 * SR))
    for k in range(5):
        f0 = rng.uniform(5500, 9500)
        jing = sum(np.sin(2 * np.pi * f0 * r * t(0.35) + rng.uniform(0, 6)) for r in (1, 1.41, 1.83))
        place(out, jing * decay(0.35, 0.07, 0.0005) * rng.uniform(0.5, 1), rng.uniform(0, 0.012))
    out += hp(noise(0.35), 6000) * decay(0.35, 0.04) * 0.6
    return norm(reverb(out, 0.5, 0.1))


def bendir():
    tt = t(1.0)
    f = 72 + 30 * np.exp(-tt / 0.05)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * decay(1.0, 0.35, 0.002)
    buzz = bp(noise(1.0), 180, 1200) * decay(1.0, 0.22) * 0.25 * (1 + 0.5 * np.sign(np.sin(2 * np.pi * 73 * tt)))
    return norm(reverb(body + buzz, 1.2, 0.18))


# ---------- effects ----------

def clash(seed):
    r = np.random.default_rng(seed)
    out = np.zeros(int(0.5 * SR))
    for f0 in r.uniform([1800, 2900, 4100, 5600, 7400], [2300, 3500, 4800, 6400, 8300]):
        out += np.sin(2 * np.pi * f0 * t(0.5) + r.uniform(0, 6)) * decay(0.5, r.uniform(0.025, 0.07), 0.0003) * r.uniform(0.3, 0.7)
    out += bp(noise(0.5), 1500, 9000) * decay(0.5, 0.018, 0.0003) * 2.5
    out += np.sin(2 * np.pi * 170 * t(0.5)) * decay(0.5, 0.05) * 0.8  # shield
    return norm(reverb(out, 0.7, 0.12))


def arrow():
    sec = 0.42
    tt = t(sec)
    sweep = np.zeros(len(tt))
    hiss = noise(sec)
    for i, (lo, hi) in enumerate([(2500, 5000), (1500, 3500), (800, 2200)]):
        seg = bp(hiss, lo, hi) * np.exp(-((tt - 0.06 - i * 0.07) / 0.06) ** 2)
        sweep += seg
    thunk = (np.sin(2 * np.pi * 260 * t(0.12)) * decay(0.12, 0.02) + bp(noise(0.12), 600, 2500) * decay(0.12, 0.008)) * 0.9
    place(sweep, thunk, 0.27)
    return norm(reverb(sweep, 0.5, 0.1))


def boulder():
    sec = 1.4
    tt = t(sec)
    hit = np.sin(2 * np.pi * np.cumsum(38 + 50 * np.exp(-tt / 0.05)) / SR) * decay(sec, 0.25, 0.001)
    rumble = lp(noise(sec), 220, 4) * decay(sec, 0.35) * 2.5
    gravel = np.zeros(len(tt))
    for _ in range(40):
        at = rng.uniform(0.02, 0.8)
        place(gravel, bp(noise(0.03), 1500, 6000) * decay(0.03, 0.004) * rng.uniform(0.1, 0.4) * np.exp(-at / 0.3), at)
    return norm(reverb(hit + rumble + gravel, 1.2, 0.15))


def fall():
    sec = 0.7
    thud = np.sin(2 * np.pi * np.cumsum(70 + 40 * np.exp(-t(sec) / 0.03)) / SR) * decay(sec, 0.09, 0.001)
    cloth = lp(noise(sec), 1200) * decay(sec, 0.08) * 0.6
    clink = np.sin(2 * np.pi * 3100 * t(sec)) * decay(sec, 0.05) * 0.15
    out = thud + cloth
    place(out, clink[: int(0.3 * SR)], 0.05)
    return norm(reverb(out, 0.8, 0.12))


def collapse():
    sec = 2.6
    tt = t(sec)
    rumble = lp(noise(sec), 180, 4) * (decay(sec, 0.9, 0.05) * (1 + 0.6 * np.abs(np.sin(2 * np.pi * 3.1 * tt)))) * 3
    crack = np.zeros(len(tt))
    for _ in range(14):
        at = rng.uniform(0, 1.2)
        place(crack, bp(noise(0.08), 400, 3000) * decay(0.08, 0.015) * rng.uniform(0.3, 1), at)
    debris = np.zeros(len(tt))
    for _ in range(80):
        at = rng.uniform(0.2, 1.8)
        place(debris, bp(noise(0.025), 1200, 7000) * decay(0.025, 0.004) * rng.uniform(0.05, 0.25), at)
    return norm(reverb(rumble + crack + debris, 1.6, 0.18))


def hammer(seed):
    r = np.random.default_rng(seed)
    f = r.uniform(380, 520)
    knock = np.sin(2 * np.pi * f * t(0.2)) * decay(0.2, 0.025, 0.0004) + bp(noise(0.2), 900, 4000) * decay(0.2, 0.006, 0.0003) * 0.9
    return norm(reverb(knock, 0.5, 0.15))


def horn(base=146.83, sec=1.9, bend=True):
    tt = t(sec)
    pitch = base * (1 + (0.035 * np.exp(-tt / 0.08) * -1 if bend else 0)) * (1 + 0.004 * np.sin(2 * np.pi * 5 * tt))
    ph = 2 * np.pi * np.cumsum(pitch) / SR
    bright = np.clip(tt / 0.25, 0, 1)
    tone = sum((1 / k) * np.sin(k * ph) * (bright if k > 3 else 1) for k in range(1, 12))
    env = np.clip(tt / 0.09, 0, 1) * np.clip((sec - tt) / 0.35, 0, 1)
    breath = bp(noise(sec), 300, 2500) * 0.04
    return norm(reverb(lp(tone, 2400) * env + breath * env, 2.0, 0.28))


def coins():
    out = np.zeros(int(0.6 * SR))
    for _ in range(7):
        f0 = rng.uniform(2600, 4800)
        tink = sum(np.sin(2 * np.pi * f0 * r * t(0.4) + rng.uniform(0, 6)) for r in (1, 2.76, 5.4)) * decay(0.4, 0.07, 0.0003)
        place(out, tink * rng.uniform(0.4, 1), rng.uniform(0, 0.22))
    return norm(reverb(out, 0.6, 0.15))


def bell(f=659.25, sec=2.6):
    partials = [(0.5, 1.0, 1.4), (1, 1.0, 0.9), (1.19, 0.6, 0.7), (1.56, 0.5, 0.5), (2.0, 0.45, 0.45), (2.51, 0.3, 0.3), (3.0, 0.2, 0.2)]
    out = sum(a * np.sin(2 * np.pi * f * r * t(sec)) * decay(sec, tau, 0.002) for r, a, tau in partials)
    return norm(reverb(out, 1.8, 0.22))


def sack():
    sec = 0.35
    thump = lp(noise(sec), 350, 4) * decay(sec, 0.05, 0.002) * 3
    shh = bp(noise(sec), 2500, 8000) * decay(sec, 0.08, 0.01) * 0.25
    return norm(reverb(thump + shh, 0.5, 0.1))


def wood():
    out = np.zeros(int(0.7 * SR))
    for k, at in enumerate((0, 0.13, 0.31)):
        f0 = 300 - k * 40
        place(out, (np.sin(2 * np.pi * f0 * t(0.3)) * decay(0.3, 0.05, 0.0005) + bp(noise(0.3), 700, 3000) * decay(0.3, 0.01) * 0.7), at)
    return norm(reverb(out, 0.7, 0.15))


def tick():
    k = np.sin(2 * np.pi * 1250 * t(0.09)) * decay(0.09, 0.012, 0.0003) + bp(noise(0.09), 1500, 5000) * decay(0.09, 0.004, 0.0002) * 0.6
    return norm(k) * 0.9


def bird(seed):
    r = np.random.default_rng(seed)
    out = np.zeros(int(0.9 * SR))
    at = 0.0
    for _ in range(r.integers(2, 5)):
        sec = r.uniform(0.05, 0.12)
        tt = t(sec)
        f0, f1 = r.uniform(2500, 4200), r.uniform(3000, 5500)
        f = f0 + (f1 - f0) * tt / sec + 300 * np.sin(2 * np.pi * r.uniform(20, 45) * tt)
        chirp = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / sec)
        place(out, chirp, at)
        at += sec + r.uniform(0.03, 0.09)
    return norm(reverb(out, 0.9, 0.12))


# Hijaz on D: D Eb F# G A Bb C D
def motif(notes, step, inst, base, length):
    out = np.zeros(int(length * SR))
    for i, n in enumerate(notes):
        if n is None:
            continue
        place(out, inst(base * 2 ** (n / 12))[: int(1.6 * SR)], i * step)
    return out


def fanfare():
    D = 146.83
    seq = [0, 4, 7, 12, 10, 12]
    o = motif(seq, 0.16, lambda f: oud(f, 1.4), D, 3.6)
    h = np.zeros(len(o))
    place(h, horn(D * 2, 1.4, False), 0.95)
    place(h, horn(D * 2 ** (7 / 12), 1.6, False) * 0.7, 0.95)
    drums = np.zeros(len(o))
    for k in range(10):
        place(drums, (dum() if k % 3 == 0 else tak()) * (0.4 + 0.06 * k), k * 0.08)
    place(drums, dum() * 1.2, 0.95)
    place(drums, riq() * 0.7, 0.95)
    return norm(o * 0.8 + h * 0.6 + drums * 0.5)


def defeat():
    D = 146.83
    h = np.zeros(int(4.2 * SR))
    place(h, horn(D, 1.6, False), 0)
    place(h, horn(D * 2 ** (-2 / 12), 1.6, False), 1.3)
    place(h, horn(D * 2 ** (-5 / 12), 2.2, False), 2.4)
    drums = np.zeros(len(h))
    for at in (0, 1.3, 2.4):
        place(drums, bendir(), at)
    return norm(h * 0.7 + drums * 0.6)


def alarm():
    out = np.zeros(int(3.6 * SR))
    place(out, horn(110, 1.4), 0)
    place(out, horn(110, 1.9), 1.35)
    return norm(out)


def trained():
    out = np.zeros(int(1.2 * SR))
    place(out, horn(220, 0.55, False) * 0.7, 0)
    place(out, dum() * 0.6, 0)
    place(out, tak() * 0.5, 0.18)
    return norm(out)


SOUNDS = {
    # instruments (reference pitches noted in src/audio.js)
    'oud-d3': lambda: oud(146.83), 'oud-a3': lambda: oud(220.0), 'ney-d4': lambda: ney(293.66),
    'dum': dum, 'tak': tak, 'ka': ka, 'riq': riq, 'bendir': bendir,
    # effects
    'clash-1': lambda: clash(1), 'clash-2': lambda: clash(2), 'clash-3': lambda: clash(3),
    'arrow': arrow, 'boulder': boulder, 'fall': fall, 'collapse': collapse,
    'hammer-1': lambda: hammer(4), 'hammer-2': lambda: hammer(5),
    'horn': lambda: horn(), 'alarm': alarm, 'trained': trained, 'coins': coins, 'bell': bell,
    'sack': sack, 'wood': wood, 'tick': tick, 'bird-1': lambda: bird(7), 'bird-2': lambda: bird(8), 'bird-3': lambda: bird(9),
    'victory': fanfare, 'defeat': defeat,
}


def write_wav(path, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--wav', help='keep WAV masters in this folder')
    ap.add_argument('--only', nargs='*')
    args = ap.parse_args()
    out_dir = os.path.join(ROOT, 'assets', 'audio')
    os.makedirs(out_dir, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name, make in SOUNDS.items():
            if args.only and name not in args.only:
                continue
            x = make()
            wav = os.path.join(args.wav or tmp, name + '.wav')
            if args.wav:
                os.makedirs(args.wav, exist_ok=True)
            write_wav(wav, x)
            mp3 = os.path.join(out_dir, name + '.mp3')
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-q:a', '5', mp3], check=True)
            print(f'{name:10s} {len(x)/SR:5.2f}s  {os.path.getsize(mp3)//1024:4d} KB')


if __name__ == '__main__':
    main()
