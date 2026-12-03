"""80s skins for the playable kids (Kenney "Animated Characters: Protagonists", CC0).

Each character starts from one of Kenney's skins (face + hair), then gets its own
hair colour, skin tone and an 80s outfit: satin team-style jackets, hypercolour
tees, colour-block windbreakers, track suits, acid-wash denim and high-tops (no logos). Run from the repo root:

    python3 tools/kids/make-skins.py

Writes public/models/kids/skins/<char>.png (512x512).
"""
import math, random
from PIL import Image, ImageDraw
import numpy as np

SRC = 'tools/kids/'
OUT = 'public/models/kids/skins/'
BASE_SKIN = np.array([245, 145, 112])
HAIR = {'adventurer.png': (145, 92, 73), 'criminal-masculine.png': (34, 15, 15), 'cyborg-feminine.png': (226, 71, 43),
        'skater-feminine.png': (34, 15, 15), 'skater-masculine.png': (77, 22, 14)}
TONES = {'light': (250, 186, 156), 'peach': (245, 145, 112), 'tan': (214, 138, 94), 'brown': (163, 100, 68), 'deep': (112, 68, 48)}


def hexc(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def recolor(arr, mask_fn, base, new):
    """Shift colours close to `base` to `new`, keeping the shading offsets."""
    a = arr[..., :3].astype(np.int32)
    d = np.abs(a - np.array(base)).sum(-1)
    m = mask_fn(d)
    shifted = np.clip(a + (np.array(new) - np.array(base)), 0, 255)
    a[m] = shifted[m]
    arr[..., :3] = a
    return arr


def flowers(d, box, base, cols, n, rmin, rmax, seed):
    x0, y0, x1, y1 = box; d.rectangle(box, fill=base); r = random.Random(seed)
    for _ in range(n):
        cx, cy, rr = r.randint(x0, x1), r.randint(y0, y1), r.randint(rmin, rmax); c = r.choice(cols)
        for k in range(5):
            a = k * 2 * math.pi / 5 + r.random()
            px, py = cx + math.cos(a) * rr * .6, cy + math.sin(a) * rr * .6
            d.ellipse([px - rr * .5, py - rr * .5, px + rr * .5, py + rr * .5], fill=c)
        d.ellipse([cx - rr * .22, cy - rr * .22, cx + rr * .22, cy + rr * .22], fill=(255, 220, 90))


def stripes(d, box, cols, w, vertical=True):
    x0, y0, x1, y1 = box
    if vertical:
        for i, x in enumerate(range(x0, x1, w)): d.rectangle([x, y0, min(x + w, x1), y1], fill=cols[i % len(cols)])
    else:
        for i, y in enumerate(range(y0, y1, w)): d.rectangle([x0, y, x1, min(y + w, y1)], fill=cols[i % len(cols)])


def dots(d, box, base, col, step, r):
    x0, y0, x1, y1 = box; d.rectangle(box, fill=base)
    for j, y in enumerate(range(y0, y1, step)):
        for x in range(x0 + (step // 2 if j % 2 else 0), x1, step): d.ellipse([x - r, y - r, x + r, y + r], fill=col)


def plain(d, box, base, trim=None):
    d.rectangle(box, fill=base)
    if trim: d.rectangle([box[0], box[1], box[2], box[1] + 26], fill=trim)


SHIRT = {
    'flowers': lambda d, b, c: flowers(d, b, c[0], c[1:], 40, 30, 54, hash(c) & 255),
    'stripes': lambda d, b, c: stripes(d, b, c, 34),
    'hstripes': lambda d, b, c: stripes(d, b, c, 40, vertical=False),
    'dots': lambda d, b, c: dots(d, b, c[0], c[1], 64, 12),
    'plain': lambda d, b, c: plain(d, b, c[0], c[1] if len(c) > 1 else None),
}
SHORTS = {
    'stripes': lambda d, b, c: stripes(d, b, c, 38),
    'flowers': lambda d, b, c: flowers(d, b, c[0], c[1:], 30, 22, 40, 7),
    'plain': lambda d, b, c: plain(d, b, c[0]),
    'hstripes': lambda d, b, c: stripes(d, b, c, 30, vertical=False),
}

# ---- 80s wardrobe -------------------------------------------------------------
# Sheet layout (Kenney protagonists): torso 152..490 x 490..1024 (waist at the bottom),
# sleeves 0..152 and 490..640 x 490..1024 (cuffs at the bottom), legs 611..1024 x 764..1024.
TORSO, SLEEVES, LEGS = (152, 490, 490, 1024), [(0, 490, 152, 1024), (490, 490, 640, 1024)], (611, 764, 1024, 1024)


def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c)


def sheen(im, box, strength=0.22):
    """Satin shine: a soft lighter band down the middle of a panel."""
    x0, y0, x1, y1 = box; a = np.array(im).astype(np.float32)
    xs = np.linspace(-1, 1, x1 - x0); band = np.exp(-(xs / 0.35) ** 2) * strength
    a[y0:y1, x0:x1, :3] += (255 - a[y0:y1, x0:x1, :3]) * band[None, :, None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def gradient(im, box, cols, seed=1):
    """Hypercolour: a wavy diagonal blend through the colours, like heat-dyed fabric."""
    x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    t = (xx / w * 0.6 + yy / h * 0.9 + 0.08 * np.sin(xx / 23 + seed) + 0.06 * np.sin(yy / 31 + seed * 2)) / 1.5
    t = np.clip(t, 0, 0.999) * (len(cols) - 1); i = t.astype(int); f = (t - i)[..., None]
    C = np.array(cols, dtype=np.float32); out = C[i] * (1 - f) + C[np.minimum(i + 1, len(cols) - 1)] * f
    a = np.array(im); a[y0:y1, x0:x1, :3] = out.astype(np.uint8); return Image.fromarray(a)


def acid(im, box, base, seed=3):
    """Acid-wash denim: light mottled blotches over the base blue."""
    x0, y0, x1, y1 = box; r = random.Random(seed)
    d = ImageDraw.Draw(im); d.rectangle(box, fill=base)
    for _ in range(140):
        cx, cy, rr = r.randint(x0, x1), r.randint(y0, y1), r.randint(6, 26)
        d.ellipse([cx - rr, cy - rr * .6, cx + rr, cy + rr * .6], fill=shade(base, 1.25 + r.random() * .35))
    for x in range(x0, x1, 4): d.line([x, y0, x, y1], fill=shade(base, .93), width=1)
    return im


def colorblock(d, box, cols):
    """Windbreaker panels: three bold diagonal blocks."""
    x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0
    d.rectangle(box, fill=cols[0])
    d.polygon([(x0, y0 + h * .38), (x1, y0 + h * .2), (x1, y0 + h * .62), (x0, y0 + h * .8)], fill=cols[1])
    d.polygon([(x0, y0 + h * .8), (x1, y0 + h * .62), (x1, y0 + h * .7), (x0, y0 + h * .88)], fill=cols[2])


def ribbing(d, box, col):
    x0, y0, x1, y1 = box; d.rectangle(box, fill=col)
    for x in range(x0, x1, 8): d.line([x, y0, x, y1], fill=shade(col, .82), width=2)


def two_stripes(d, box, col, at=0.5):
    x0, y0, x1, y1 = box; cx = int(x0 + (x1 - x0) * at)
    d.rectangle([cx - 15, y0, cx - 7, y1], fill=col); d.rectangle([cx + 7, y0, cx + 15, y1], fill=col)


# char: (base skin, hair, tone, top, legs, shoes)
#   top:  ('satin', body, sleeves, trim) | ('hyper', c1, c2, c3) | ('wind', c1, c2, c3, sleeves) | ('track', body, stripe)
#   legs: ('acid', blue) | ('track', body, stripe) | ('bike', colour) | ('plain', colour)
#   shoes: (main, accent): high-tops
KIDS = {
    'kai':   ('skater-masculine.png', '#1c1412', 'tan',   ('satin', '#2a1150', '#ff2e88', '#ffd23f'), ('acid', '#4f7fb8'), ('#ffffff', '#ff2e88')),
    'rook':  ('adventurer.png',       '#9aa0a8', 'light', ('track', '#2a1150', '#19e3d1'), ('track', '#2a1150', '#19e3d1'), ('#ffffff', '#19e3d1')),
    'nova':  ('skater-feminine.png',  '#ff7a2a', 'light', ('hyper', '#ff2e88', '#ff8a3d', '#ffe66d'), ('bike', '#19e3d1'), ('#ff2e88', '#ffffff')),
    'juno':  ('skater-feminine.png',  '#141018', 'peach', ('wind', '#19e3d1', '#9b5cff', '#ff2e88', '#9b5cff'), ('acid', '#5a8cc8'), ('#ffffff', '#9b5cff')),
    'zuri':  ('skater-feminine.png',  '#120c0c', 'deep',  ('hyper', '#19e3d1', '#5aa0ff', '#9b5cff'), ('plain', '#ff2e88'), ('#ffd23f', '#1d0b38')),
    'dex':   ('skater-masculine.png', '#6a3d22', 'light', ('satin', '#e8343c', '#ffffff', '#1c2a5a'), ('acid', '#4a78b0'), ('#e8343c', '#ffffff')),
    'sage':  ('criminal-masculine.png', '#141012', 'brown', ('satin', '#16141c', '#16141c', '#ff2e88'), ('plain', '#2a2a36'), ('#ff2e88', '#16141c')),
    'atlas': ('adventurer.png',       '#e0651e', 'peach', ('wind', '#ff8a3d', '#19e3d1', '#ffffff', '#1c2a5a'), ('track', '#1c2a5a', '#ff8a3d'), ('#ffd23f', '#1c2a5a')),
    'luna':  ('cyborg-feminine.png',  '#3a7bff', 'light', ('hyper', '#3a7bff', '#c06bff', '#ff6fb5'), ('acid', '#5f8fc4'), ('#3a7bff', '#ffffff')),
    'finn':  ('skater-masculine.png', '#f2cf6a', 'light', ('track', '#19b8a8', '#ffffff'), ('track', '#19b8a8', '#ffffff'), ('#ffffff', '#19b8a8')),
    'cole':  ('criminal-masculine.png', '#5a3418', 'tan', ('satin', '#1c2a5a', '#ffd23f', '#ffd23f'), ('acid', '#4f7fb8'), ('#ffffff', '#1c2a5a')),
    'jax':   ('skater-masculine.png', '#3a2416', 'brown', ('wind', '#ff2e88', '#ffd23f', '#9b5cff', '#ff2e88'), ('bike', '#16141c'), ('#ff2e88', '#ffd23f')),
    'mika':  ('skater-feminine.png',  '#e8743c', 'peach', ('hyper', '#ff8a3d', '#ff2e88', '#7a3cff'), ('plain', '#22202c'), ('#ffd23f', '#ff2e88')),
}


# Expressions painted over the mouth (skater bases only; the others keep their beard/moustache faces).
MOUTH = {'kai': 'grin', 'nova': 'tongue', 'juno': 'smirk', 'zuri': 'smile', 'dex': 'shout', 'finn': 'grin', 'jax': 'smirk', 'mika': 'toothy'}
INK, LIP = (40, 18, 22), (120, 40, 50)


def mouth(d, kind, skin):
    cx, cy = 322, 268
    d.rectangle([296, 252, 348, 292], fill=skin)
    if kind == 'grin':      # wide open D grin with teeth
        d.chord([cx - 24, cy - 18, cx + 24, cy + 18], 0, 180, fill=INK)
        d.rectangle([cx - 20, cy, cx + 20, cy + 5], fill=(255, 255, 255))
        d.chord([cx - 10, cy + 6, cx + 10, cy + 16], 180, 360, fill=(240, 110, 120))
    elif kind == 'toothy':  # big smile, top teeth
        d.chord([cx - 20, cy - 14, cx + 20, cy + 16], 0, 180, fill=INK)
        d.rectangle([cx - 16, cy + 1, cx + 16, cy + 6], fill=(255, 255, 255))
    elif kind == 'tongue':  # cheeky smile, tongue out
        d.chord([cx - 18, cy - 12, cx + 18, cy + 14], 0, 180, fill=INK)
        d.ellipse([cx - 8, cy + 4, cx + 8, cy + 20], fill=(240, 100, 120))
        d.line([cx, cy + 8, cx, cy + 16], fill=(200, 70, 90), width=2)
    elif kind == 'smirk':   # lopsided confident smirk
        d.arc([cx - 20, cy - 16, cx + 14, cy + 8], 20, 150, fill=INK, width=6)
        d.line([cx + 10, cy + 1, cx + 18, cy - 6], fill=INK, width=6)
    elif kind == 'smile':   # big happy curve with dimples
        d.arc([cx - 20, cy - 18, cx + 20, cy + 10], 15, 165, fill=INK, width=6)
        for sx in (-1, 1): d.ellipse([cx + sx * 24 - 3, cy - 6, cx + sx * 24 + 3, cy], fill=shade(skin, .85))
    elif kind == 'shout':   # excited open "WOO"
        d.ellipse([cx - 12, cy - 10, cx + 12, cy + 18], fill=INK)
        d.ellipse([cx - 7, cy + 6, cx + 7, cy + 16], fill=(240, 110, 120))


def make(char, spec):
    src, hair, tone, top, legs, shoes = spec
    im = Image.open(SRC + src).convert('RGBA')
    arr = np.array(im)
    # Skin tone over the whole sheet (face, arms, legs), hair only in the head area.
    arr = recolor(arr, lambda d: d < 70, BASE_SKIN, TONES[tone])
    head = arr[:490, :640]
    arr[:490, :640] = recolor(head, lambda d: d < 40, HAIR[src], hexc(hair))
    im = Image.fromarray(arr).convert('RGB')
    d = ImageDraw.Draw(im)
    skin = im.getpixel((330, 420))
    d.rectangle([825, 135, 1024, 520], fill=skin); d.rectangle([640, 600, 1024, 760], fill=skin)   # no gloves
    if char in MOUTH and src.startswith('skater'): mouth(d, MOUTH[char], im.getpixel((300, 232)))
    kind, *c = top; c = [hexc(x) for x in c]
    if kind == 'satin':                        # satin team-style jacket: shiny body, contrast sleeves, ribbed collar/cuffs/waist
        d.rectangle(TORSO, fill=c[0])
        for b in SLEEVES: d.rectangle(b, fill=c[1])
        im = sheen(im, TORSO); [im := sheen(im, b, 0.16) for b in SLEEVES]; d = ImageDraw.Draw(im)
        ribbing(d, (TORSO[0], TORSO[1], TORSO[2], TORSO[1] + 22), c[2]); ribbing(d, (TORSO[0], TORSO[3] - 40, TORSO[2], TORSO[3]), c[2])
        for b in SLEEVES: ribbing(d, (b[0], b[3] - 34, b[2], b[3]), c[2])
        mx = (TORSO[0] + TORSO[2]) // 2
        for y in range(TORSO[1] + 50, TORSO[3] - 50, 64): d.ellipse([mx - 7, y - 7, mx + 7, y + 7], fill=(235, 235, 240))   # snaps
    elif kind == 'hyper':                      # hypercolour tee, short sleeves
        im = gradient(im, TORSO, c, seed=len(char)); d = ImageDraw.Draw(im)
        for b in SLEEVES: d.rectangle(b, fill=skin)
        d.rectangle((TORSO[0], TORSO[1], TORSO[2], TORSO[1] + 14), fill=shade(c[0], .85))
    elif kind == 'wind':                       # colour-block windbreaker
        colorblock(d, TORSO, c[:3])
        for b in SLEEVES: colorblock(d, b, [c[3], c[1], c[2]])
        for b in SLEEVES: d.rectangle((b[0], b[3] - 26, b[2], b[3]), fill=shade(c[3], .7))
        d.rectangle((TORSO[0], TORSO[3] - 26, TORSO[2], TORSO[3]), fill=shade(c[0], .7))
    elif kind == 'track':                      # track jacket with two stripes down the sleeves
        d.rectangle(TORSO, fill=c[0])
        for b in SLEEVES: d.rectangle(b, fill=c[0]); two_stripes(d, b, c[1])
        mx = (TORSO[0] + TORSO[2]) // 2; d.rectangle([mx - 3, TORSO[1], mx + 3, TORSO[3]], fill=(220, 220, 228))       # zip
        d.rectangle((TORSO[0], TORSO[1], TORSO[2], TORSO[1] + 20), fill=c[1])
    kind, *c = legs; c = [hexc(x) for x in c]
    if kind == 'acid': im = acid(im, LEGS, c[0], seed=len(char)); d = ImageDraw.Draw(im)
    elif kind == 'track':
        d.rectangle(LEGS, fill=c[0])
        for at in (0.18, 0.62): two_stripes(d, LEGS, c[1], at)
    elif kind == 'bike':                       # bike shorts with a neon side stripe, bare knees
        d.rectangle(LEGS, fill=c[0]); d.rectangle([611, 870, 1024, 1024], fill=skin)
        for x in (700, 900): d.rectangle([x - 5, 764, x + 5, 870], fill=(255, 255, 255))
    else: d.rectangle(LEGS, fill=c[0])
    d.rectangle([640, 135, 824, 523], fill=(214, 232, 242))
    main, accent = hexc(shoes[0]), hexc(shoes[1])
    for o in (0, 175):                                                                    # high-tops
        d.polygon([(668, 150 + o), (800, 150 + o), (760, 290 + o), (700, 290 + o)], fill=main)
        d.polygon([(668, 150 + o), (800, 150 + o), (795, 175 + o), (673, 175 + o)], fill=accent)      # padded collar
        d.ellipse([715, 200 + o, 755, 240 + o], fill=accent)                                          # ankle patch
        d.polygon([(690, 270 + o), (770, 270 + o), (760, 298 + o), (700, 298 + o)], fill=(250, 250, 250))
    im.resize((512, 512), Image.LANCZOS).save(OUT + char + '.png', optimize=True)


for c, s in KIDS.items(): make(c, s)
print('wrote', len(KIDS), 'skins')
