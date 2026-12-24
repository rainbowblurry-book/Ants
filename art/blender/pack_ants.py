"""Packs the ant frames of ant.py into the game's ant atlas (OVR-061): python pack_ants.py <raw dir>

Frames keep their names (`ant/side-walk-3-blue`). Each gets a thin ink edge, so ants stand out from
any scenery, and is scaled down to 2 px per logical px. Empty borders are cut off. Writes public/assets/ants/ants-0.webp and
ants.json (Phaser multiatlas).
"""
import json
import os
import sys

from PIL import Image, ImageChops, ImageFilter

raw = sys.argv[1]
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, '../../public/assets/ants')
INK, PAD, PAGE = (0x2E, 0x1A, 0x47), 2, 2048


def size(name):
    if name.startswith('face'):
        return (480, 480) if '@big' in name else (128, 128)
    if name.startswith('hero'):
        return (448, 560) if '@big' in name else (256, 320)
    return (192, 192) if 'flip' in name else (176, 160)


def edged(im, w, h):
    """Scaled to w x h with about 1.5 px of ink around the shape."""
    k = im.width / w
    a = im.getchannel('A').filter(ImageFilter.GaussianBlur(1.05 * k)).point(lambda v: min(255, int(v * 3.4)))
    a = ImageChops.lighter(a.point(lambda v: int(v * .82)), im.getchannel('A'))
    base = Image.new('RGBA', im.size, (*INK, 255))
    base.putalpha(a)
    base.alpha_composite(im)
    # Premultiplied while scaling, so the edge keeps its colour.
    return base.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')


frames = []
for f in sorted(os.listdir(raw)):
    if f == 'face-cocky@big-blue.png':
        # The app icon's face (tools/gen-pwa.ts), not part of the atlas.
        for px, n in ((480, 'icon-face.png'), (96, 'icon-face-small.png')):
            edged(Image.open(os.path.join(raw, f)).convert('RGBA'), px, px).save(os.path.join(here, n), optimize=True)
    elif f.endswith('.png'):
        n = f[:-4]
        full = edged(Image.open(os.path.join(raw, f)).convert('RGBA'), *size(n))
        box = full.getchannel('A').point(lambda v: 255 if v > 2 else 0).getbbox()
        frames.append((n, full.crop(box), box[:2], full.size))
frames.sort(key=lambda t: (-t[1].height, t[0]))
page = Image.new('RGBA', (PAGE, PAGE))
x = y = row = 0
rects = []
for n, im, (ox, oy), (fw, fh) in frames:
    if x + im.width + PAD > PAGE:
        x, y, row = 0, y + row + PAD, 0
    assert y + im.height <= PAGE, 'more than one page'
    page.paste(im, (x, y))
    name = 'ant/' + n.replace('@big', '-big')
    r = {'x': x, 'y': y, 'w': im.width, 'h': im.height}
    rects.append({'filename': name, 'rotated': False, 'trimmed': True, 'frame': r,
                  'spriteSourceSize': {'x': ox, 'y': oy, 'w': im.width, 'h': im.height},
                  'sourceSize': {'w': fw, 'h': fh}})
    x += im.width + PAD
    row = max(row, im.height)
h = y + row
os.makedirs(out, exist_ok=True)
page.crop((0, 0, PAGE, h)).save(os.path.join(out, 'ants-0.webp'), quality=88, alpha_quality=95, method=6)
tex = {'image': 'ants-0.webp', 'format': 'RGBA8888', 'size': {'w': PAGE, 'h': h}, 'scale': 1, 'frames': rects}
with open(os.path.join(out, 'ants.json'), 'w') as fh:
    json.dump({'textures': [tex], 'meta': {'app': 'art/blender/pack_ants.py', 'scale': 2}}, fh, separators=(',', ':'))
    fh.write('\n')
print(len(rects), 'frames', PAGE, 'x', h, os.path.getsize(os.path.join(out, 'ants-0.webp')) // 1024, 'KB')
