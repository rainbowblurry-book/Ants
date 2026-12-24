"""Turns the raw renders into the game's files: python compose.py <raw dir> <biome> (needs Pillow)."""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter

raw, biome = sys.argv[1], sys.argv[2]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'biome', biome)
os.makedirs(out, exist_ok=True)

# Per biome: sky top and bottom, haze colour, how much haze the far and the middle layer get.
LOOK = {'1': ('BFE8DC', 'FFF3CF', 'EAF3CF', .5, 'F2F0D0', .26)}
top, low, far_c, far_h, mid_c, mid_h = LOOK[biome]


def rgb(c):
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


def load(name):
    return Image.open(os.path.join(raw, name + '.png')).convert('RGBA')


def haze(im, c, k):
    a = im.getchannel('A')
    r = Image.blend(im.convert('RGB'), Image.new('RGB', im.size, rgb(c)), k)
    r.putalpha(a)
    return r


def save(im, name, q=86):
    p = os.path.join(out, name + '.webp')
    im.save(p, quality=q, method=6, alpha_quality=90)
    print(name, im.size, os.path.getsize(p) // 1024, 'KB')


W, H = 1024, 576
sky = Image.new('RGB', (1, H))
for y in range(H):
    t = min(1, y / 330)
    sky.putpixel((0, y), tuple(round(a + (b - a) * t) for a, b in zip(rgb(top), rgb(low))))
back = sky.resize((W, H)).convert('RGBA')
back.alpha_composite(haze(load('far').resize((W, H), Image.LANCZOS), far_c, far_h).filter(ImageFilter.GaussianBlur(1.6)))
save(back.convert('RGB'), 'back')
# The middle layer: cut under the lowest place a pit or crater can show it.
save(haze(load('mid'), mid_c, mid_h).filter(ImageFilter.GaussianBlur(.7)), 'mid', 84)
for n in ('canopy', 'cloud', 'tuft', 'sprout', 'bloom'):
    save(load(n), n)
for n in ('soil', 'bark', 'leaves'):
    save(load(n).convert('RGB'), n, 80)
save(load('turf'), 'turf', 90)
# A soft sunbeam: drawn additively and faded in and out by the game.
beam = Image.new('L', (256, 512), 0)
d = ImageDraw.Draw(beam)
d.polygon([(150, -20), (220, -20), (120, 512), (10, 512)], fill=255)
beam = beam.filter(ImageFilter.GaussianBlur(22))
fade = Image.linear_gradient('L').resize((256, 512)).transpose(Image.FLIP_TOP_BOTTOM)
a = Image.composite(beam, Image.new('L', beam.size, 0), fade)
b = Image.new('RGBA', beam.size, rgb('FFF1C2') + (0,))
b.putalpha(a)
save(b, 'beam', 80)
