"""Summer skins for the playable kids (Kenney "Animated Characters: Protagonists", CC0).

Each character starts from one of Kenney's skins (face + hair), then gets its own
hair colour, skin tone and summer outfit: a printed shirt (short sleeves), board
shorts and bright sneakers. Run from the repo root:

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

# char: (base skin, hair, tone, shirt style + colours, shorts style + colours, shoes)
KIDS = {
    'kai':   ('skater-masculine.png', '#1c1412', 'tan',   ('flowers', '#20bebe', '#ff5a8c', '#ffffff', '#ffaa3c'), ('stripes', '#ffcd32', '#ff783c'), '#ff5078'),
    'rook':  ('adventurer.png',       '#9aa0a8', 'light', ('hstripes', '#2d3a5a', '#f2f2f2'), ('plain', '#c8a66a'), '#ffffff'),
    'nova':  ('skater-feminine.png',  '#ff7a2a', 'light', ('plain', '#ffd23f', '#ff8a3c'), ('flowers', '#2a3c8c', '#78dcff', '#ffffff'), '#ff8a3c'),
    'juno':  ('skater-feminine.png',  '#141018', 'peach', ('stripes', '#ffffff', '#2878e6'), ('flowers', '#ff78aa', '#ffffff', '#ffe65a'), '#3cc8ff'),
    'zuri':  ('skater-feminine.png',  '#120c0c', 'deep',  ('dots', '#8a5cff', '#ffffff'), ('plain', '#ffd23f'), '#ffffff'),
    'dex':   ('skater-masculine.png', '#6a3d22', 'light', ('plain', '#f0c070', '#c0392b'), ('hstripes', '#2b6cb0', '#ffffff'), '#c0392b'),
    'sage':  ('criminal-masculine.png', '#141012', 'brown', ('flowers', '#222228', '#e8443c', '#ffffff'), ('plain', '#e8443c'), '#222228'),
    'atlas': ('adventurer.png',       '#e0651e', 'peach', ('plain', '#ff6a3c', '#ffffff'), ('stripes', '#1e3c78', '#2b5aa8'), '#ffd23f'),
    'luna':  ('cyborg-feminine.png',  '#3a7bff', 'light', ('hstripes', '#4f8ef0', '#bfe3ff'), ('plain', '#1c2a5a'), '#bfe3ff'),
    'finn':  ('skater-masculine.png', '#f2cf6a', 'light', ('plain', '#3fae6a', '#ffffff'), ('flowers', '#ff8a3c', '#ffffff', '#ffd23f'), '#ffffff'),
    'cole':  ('criminal-masculine.png', '#5a3418', 'tan', ('stripes', '#4f7fe0', '#ffffff'), ('plain', '#1c2a5a'), '#ffffff'),
    'jax':   ('skater-feminine.png',  '#c98a4a', 'brown', ('flowers', '#7f86a8', '#ffffff', '#ffd23f'), ('plain', '#2d2d3a'), '#ff5078'),
    'mika':  ('skater-feminine.png',  '#e8743c', 'peach', ('plain', '#2a2a36', '#e8743c'), ('stripes', '#ff5a8c', '#ffd23f'), '#ffd23f'),
}


def make(char, spec):
    src, hair, tone, shirt, shorts, shoes = spec
    im = Image.open(SRC + src).convert('RGBA')
    arr = np.array(im)
    # Skin tone over the whole sheet (face, arms, legs), hair only in the head area.
    arr = recolor(arr, lambda d: d < 70, BASE_SKIN, TONES[tone])
    head = arr[:490, :640]
    arr[:490, :640] = recolor(head, lambda d: d < 40, HAIR[src], hexc(hair))
    im = Image.fromarray(arr).convert('RGB')
    d = ImageDraw.Draw(im)
    skin = im.getpixel((330, 420))
    for x0, x1 in [(0, 152), (490, 640)]: d.rectangle([x0, 490, x1, 1024], fill=skin)      # bare arms
    d.rectangle([825, 135, 1024, 520], fill=skin); d.rectangle([640, 600, 1024, 760], fill=skin)   # no gloves
    SHIRT[shirt[0]](d, (152, 490, 490, 1024), tuple(hexc(c) for c in shirt[1:]))
    SHORTS[shorts[0]](d, (611, 764, 1024, 1024), tuple(hexc(c) for c in shorts[1:]))
    d.rectangle([611, 900, 1024, 1024], fill=skin)                                        # shorts, not trousers
    d.rectangle([640, 135, 824, 523], fill=(214, 232, 242))
    for o in (0, 175):                                                                    # sneakers
        d.polygon([(668, 150 + o), (800, 150 + o), (760, 290 + o), (700, 290 + o)], fill=hexc(shoes))
        d.polygon([(690, 270 + o), (770, 270 + o), (760, 298 + o), (700, 298 + o)], fill=(250, 250, 250))
    im.resize((512, 512), Image.LANCZOS).save(OUT + char + '.png', optimize=True)


for c, s in KIDS.items(): make(c, s)
print('wrote', len(KIDS), 'skins')
