# 3D biome art (Blender, free)

The backgrounds, ground textures and small plants are modelled in Python and rendered with Blender's free
`bpy` module. No paid tool, no bought asset, no AI image generator. Nothing here ships: the game loads the
finished pictures in `public/assets/biome/<n>/`.

```bash
python3 -m venv ~/blender-env && ~/blender-env/bin/pip install bpy==5.3.1 pillow
```

- `kit.py`: shared shapes (leaf, lathe, tube, ball), clay-like materials, light and cameras.
- `biome01.py <part> <out.png> [percent] [samples]`: Jungle Home. Parts: `mid far soil bark leaves turf
  canopy cloud tuft sprout bloom`.
- `ant.py <out dir> <blue|amber> [names]`: the ant, every pose. `ants.sh` renders all 110 frames (about 25
  minutes on four cores), and `pack_ants.py <raw dir>` adds the ink edge and packs `public/assets/ants/`
  and the app icon's face.
- `compose.py <raw dir> <biome>`: haze, blur and WebP files for the game.
- `render.sh <biome>`: all of it, about five minutes on four cores.

Tiles repeat every 8 units (`soil` 512 game px, `bark` and `leaves` 256). `turf` has the ground line 32 px
below its top edge at 2x.
