"""The touch of every material: one sheet of small pictures that the page lays over the baked light.

blender --factory-startup -b -P stuff.py -- out.png
Red and green lean the surface, blue makes it darker or brighter (half changes nothing).
Every picture repeats without a seam. The order is the one of KINDS in bake.py.
"""
import sys
from pathlib import Path
import bpy
import numpy as np

N = 512
rng = np.random.default_rng(5)
Y, X = np.mgrid[0:N, 0:N] / N
unit = lambda a: (a - a.min()) / (a.max() - a.min())
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def cloud(slope=1.8, wide=1., tall=1., low=1, high=N):
    """Noise that repeats: random waves, the long ones stronger. wide and tall stretch it."""
    fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing='ij'); f = np.hypot(fx * wide, fy * tall)
    a = np.where((f >= low) & (f <= high), 1 / np.maximum(f, 1) ** slope, 0)
    out = np.fft.ifft2(np.fft.fft2(rng.normal(size=(N, N))) * a).real
    return out / out.std()


def cells(n, jitter=.9):
    """Distance to the nearest and the second nearest of n by n scattered points, and which one it was."""
    at = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1) + .5 + (rng.random((n, n, 2)) - .5) * jitter).reshape(-1, 2) / n
    best = np.full((2, N, N), 9.); who = np.zeros((N, N), int)
    for i, (px, py) in enumerate(at):
        d = np.hypot((X - px + .5) % 1 - .5, (Y - py + .5) % 1 - .5) * n
        nearer = d < best[0]; best[1] = np.where(nearer, best[0], np.minimum(best[1], d)); best[0] = np.where(nearer, d, best[0]); who[nearer] = i
    return best[0], best[1], who


def strokes(count, length, thick, lean=np.pi, bend=.3):
    """Short fibres lying in all directions, with soft edges."""
    out = np.zeros((N, N))
    for _ in range(count):
        x, y, a, l = rng.random() * N, rng.random() * N, (rng.random() - .5) * 2 * lean, length * N * rng.uniform(.4, 1); t = thick * rng.uniform(.6, 1.2); turn = rng.uniform(-bend, bend) / max(l, 1)
        for _ in range(int(l)):
            x += np.cos(a); y += np.sin(a); a += turn; i, j = int(x), int(y)
            for dy in range(-2, 3):
                for dx in range(-2, 3):
                    v = np.clip(1 + t - np.hypot(i + dx - x, j + dy - y), 0, 1); q = (j + dy) % N, (i + dx) % N; out[q] = max(out[q], v)
    return out


def soften(a, r):
    fy, fx = np.meshgrid(np.fft.fftfreq(N), np.fft.fftfreq(N), indexing='ij')
    return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (fx * fx + fy * fy))).real


def cracks(n, width):
    a, b, _ = cells(n, 1.); wander = soften(cloud(1.2), 2)
    return step(width, 0, (b - a) + .05 * np.abs(wander)) * step(.1, .9, cloud(2.2) * .5 + .4)


# height in texels, tone around 1
def plaster():
    straw = strokes(70, .035, .25); pits = step(1.7, 2.5, cloud(.7, low=18)); crack = cracks(4, .045); trowel = cloud(1.7, .7, 1.2, low=3)
    return cloud(1.9, low=3) * 1.0 + trowel * .55 + cloud(.5, low=60) * .16 + straw * .5 - pits * 1.5 - crack * 2., 1 + trowel * .035 + cloud(1.3, low=4) * .05 + straw * .08 - pits * .22 - crack * .34


def lime():
    pores = step(1.9, 2.7, cloud(.4, low=40)); wipe = cloud(1.6, .3, 1.6, low=4)
    return cloud(1.9, low=4) * .55 + wipe * .45 - pores * 1.1, 1 + wipe * .03 + cloud(1.4, low=5) * .04 - pores * .2


def carved():
    """Stucco cut by hand: eight-pointed stars held together by a double ribbon."""
    x, y = (X * 2) % 1 - .5, (Y * 2) % 1 - .5; star = lambda u, v, r: np.minimum(np.maximum(abs(u), abs(v)) - r, (abs(u) + abs(v)) / np.sqrt(2) - r)
    u, v = (x + 1) % 1 - .5, (y + 1) % 1 - .5; d, e = star(x, y, .30), star(u, v, .165)
    line = lambda q, w: step(w, w * .55, abs(q)); ribbon = np.maximum.reduce([line(d, .034), line(d - .085, .020), line(e, .022)])
    a = np.arctan2(y, x); r = np.hypot(x, y); petal = np.clip(1 - abs(r - .125 - .035 * np.cos(8 * a)) / .05, 0, 1) ** .7 + step(.045, .02, r)
    b = np.arctan2(v, u); q = np.hypot(u, v); leaf = np.clip(1 - abs(q - .07 - .02 * np.cos(4 * b)) / .03, 0, 1) ** .7
    between = (d > .05) & (e > .05); vine = between * np.clip(1 - abs(np.sin((x + y) * 40) * np.sin((x - y) * 40)) * 2.2, 0, 1)
    top = soften(np.maximum.reduce([ribbon, petal * (d < 0) * .85, leaf * (e < 0) * .85, vine * .6]), .9)
    return top * 7. + cloud(1.6, low=6) * .35, .62 + .44 * step(.05, .75, top) + cloud(1.4, low=6) * .03


def wood():
    """The grain runs along x."""
    wave = cloud(2.1, 3.2, .45, low=1) * .035; rings = np.sin((Y * 9 + wave * 9) * np.pi * 2); fibre = cloud(.75, 14, .35, low=8); pore = step(1.5, 2.3, cloud(.5, 9, .3, low=16))
    return rings * .35 + fibre * .42 - pore * 1.3 - cracks(3, .012) * 0, 1 + rings * .11 + fibre * .075 - pore * .30 + cloud(1.8, 2, 1, low=2) * .05


def brass():
    a, b, who = cells(11, .7); dent = np.clip(1 - a, 0, 1) ** 2; scratch = strokes(70, .09, .0)
    return -dent * 5. + cloud(1.5, low=8) * .15 - scratch * .35, 1 + (rng.random(121)[who] - .5) * .10 + scratch * .06 - step(.10, .0, b - a) * .22


def clay():
    turn = np.fft.ifft(np.fft.fft(rng.normal(size=N)) * np.where(np.abs(np.fft.fftfreq(N) * N) < 42, 1, 0) * (np.abs(np.fft.fftfreq(N) * N) > 3)).real; turn = np.repeat((turn / turn.std())[:, None], N, 1)
    grit = step(1.8, 2.5, cloud(.3, low=50))
    return turn * .9 + cloud(1.7, low=4) * .45 + grit * .6, 1 + turn * .035 + cloud(1.5, low=3) * .06 - grit * .12


def rock():
    ridge = 1 - np.abs(cloud(1.7, low=3)); crack = cracks(3, .05)
    return ridge * 1.9 + cloud(1.1, low=14) * .55 - crack * 3.2, 1 + ridge * .07 + cloud(1.2, low=4) * .07 - crack * .36


def cloth():
    """Threads over and under each other, and no two alike."""
    n = 64; i, j = np.floor(X * n).astype(int), np.floor(Y * n).astype(int); over = (i + j) % 2 == 0; u, v = X * n % 1 - .5, Y * n % 1 - .5
    top = np.where(over, np.cos(u * np.pi) * (1 - .5 * v * v * 4), np.cos(v * np.pi) * (1 - .5 * u * u * 4)); tone = rng.normal(0, .07, n)
    return top * 2.0 + cloud(1.4, low=4) * .4, .78 + top * .26 + np.where(over, tone[i], tone[j]) + cloud(1.6, low=3) * .03


def leather():
    a, b, who = cells(38, 1.); crease = cracks(4, .05)
    return step(0, .32, b - a) * 1.7 + cloud(1.8, low=3) * .8 - crease * 1.3, .94 + step(0, .3, b - a) * .08 + cloud(1.7, low=3) * .03 - crease * .2


def paper():
    """The cut side of many pages."""
    edge = rng.normal(size=N); edge = np.repeat((edge - np.roll(edge, 1))[:, None], N, 1)
    return edge * .5 + cloud(1.4, 5, .3, low=6) * .5, 1 + edge * .07 + cloud(1.2, 6, .3, low=4) * .06


def iron():
    a, b, _ = cells(9, .9); rust = step(.6, 1.9, cloud(1.3, low=5))
    return -np.clip(1 - a, 0, 1) ** 2 * 3.4 + rust * .7 * cloud(.4, low=50), 1 - rust * .2 + cloud(1.3, low=6) * .07


def sand():
    grain = cloud(.25, low=70); wind = cloud(1.7, 1., .35, low=5)
    return grain * .42 + wind * .8 + cloud(1.6, low=6) * .5, 1 + grain * .085 + wind * .03


def sheet():
    out = []
    for make in (plaster, lime, carved, wood, brass, clay, rock, cloth, leather, paper, iron, sand):
        h, tone = make(); lean = [(np.roll(h, 1, k) - np.roll(h, -1, k)) / 2 for k in (1, 0)]
        long = np.sqrt(1 + lean[0] ** 2 + lean[1] ** 2)
        out.append(np.stack([lean[0] / long * .5 + .5, lean[1] / long * .5 + .5, tone / tone.mean() * .5], -1)); print(make.__name__, 'lean', round(float(np.abs(lean).mean()), 3), 'tone', round(float(tone.std()), 3))
    return np.clip(np.concatenate(out), 0, 1)


px = sheet(); h, w = px.shape[:2]; img = bpy.data.images.new('stuff', w, h, is_data=True); full = np.ones((h, w, 4), np.float32); full[..., :3] = px
img.pixels.foreach_set(full[::-1].ravel()); path = Path(sys.argv[sys.argv.index('--') + 1]).resolve(); img.filepath_raw = str(path); img.file_format = 'PNG'; img.save(); print('Saved', path)
