"""Renders both bus stops from the exported .glb (not the .blend), one picture for each angle and a contact sheet for each stop.

    blender --background --factory-startup --python models/bus_stop/render_bus_stop.py -- <folder>
"""
import os
import sys

import bpy
import numpy as np
from mathutils import Euler, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
W, H = 1200, 720
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, 'bus_stop.glb'))
for o in bpy.data.objects: o.hide_render = not o.name.startswith(('Flat', 'Curved', 'Display')) or '_Away' in o.name
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x, scene.render.resolution_y = W, H
scene.view_settings.view_transform = 'Standard'
world = scene.world = bpy.data.worlds.new('w')
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs[0].default_value, bg.inputs[1].default_value = (.42, .47, .54, 1), 1.0
for rot, power in (((.85, 0, -.7), 2.6), ((1.0, 0, 2.6), 1.0)):
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.rotation_euler = power, Euler(rot)
    scene.collection.objects.link(sun)
bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -.12))
ground = bpy.data.materials.new('ground')
ground.use_nodes = True
matt = next(n for n in ground.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs
matt['Base Color'].default_value, matt['Roughness'].default_value, matt['Specular IOR Level'].default_value = (.10, .12, .13, 1), 1, 0
bpy.context.object.data.materials.append(ground)
cam = scene.camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)


def shot(name, pos, at, lens=50, ortho=None):
    """Points as the game counts them: x right as seen from the road, y up, z towards the road."""
    pos, at = (Vector((x, -z, y)) for x, y, z in (pos, at))
    cam.location, cam.rotation_euler = pos, (at - pos).to_track_quat('-Z', 'Y').to_euler()
    cam.data.type = 'ORTHO' if ortho else 'PERSP'
    if ortho: cam.data.ortho_scale = ortho
    cam.data.lens = lens
    path = scene.render.filepath = os.path.join(OUT, f'{name}.png')
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path, check_existing=False)
    px = np.empty(W * H * 4, dtype=np.float32)
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    return px.reshape(H, W, 4)[::2, ::2]


for stop, pole, seat in (('Flat', 4.65, .76), ('Curved', 5.05, -1.5)):
    for root in ('Flat', 'Curved'):  # the display is drawn with the flat one, in its open bay, and beside the curved one's second bench
        for o in bpy.data.objects[root].children_recursive: o.hide_render = root != stop
        for o in bpy.data.objects[f'{root}_Away'].children_recursive: o.hide_render = True
    unit = bpy.data.objects['Display']
    unit.location = (-.75, .85, 0) if stop == 'Flat' else (2.5, .78, 0)
    mid, n = (.3, 1.45, 0), stop.lower()
    rows = [
        [shot(f'{n}-front', (.3, 1.6, 15), mid, ortho=11), shot(f'{n}-rear', (.3, 1.6, -15), mid, ortho=11), shot(f'{n}-left', (-15, 1.6, 0), (0, 1.6, 0), ortho=6.5), shot(f'{n}-right', (15, 1.6, 0), (0, 1.6, 0), ortho=6.5)],
        [shot(f'{n}-front-left', (-9.8, 2.2, 10.4), mid), shot(f'{n}-front-right', (10.4, 2.2, 9.8), mid), shot(f'{n}-rear-left', (-9.8, 2.4, -10.4), mid), shot(f'{n}-rear-right', (10.4, 2.4, -9.8), mid)],
        [shot(f'{n}-pole', (pole - 3.4, 1.9, 5.2), (pole, 1.7, .84), 38), shot(f'{n}-bollard', (.1, 1.0, 2.9), (1.15 if n == 'flat' else 1.25, .72, 1.1), 50), shot(f'{n}-bench', (seat - 1.5, 1.35, 1.9), (seat, .5, -.4), 45), shot(f'{n}-under', (-6.2, 1.5, 1.9), (0, 1.9, -.2), 32)],
        [shot(f'{n}-street', (-7.5, 1.7, 3.0), (0, 1.6, .2), 35), shot(f'{n}-above', (-7, 9, 9), (.3, 0, 0)), shot(f'{n}-notice', (-1.8, 1.6, 2.0), (-2.2 if n == 'flat' else -1.5, 1.4, -.8), 45), shot(f'{n}-signs', (pole - 1.7, 2.3, 4.0), (pole, 2.58, .84), 62)],
        [shot(f'{n}-display', (unit.location.x - .7, 1.5, 2.6), (unit.location.x, 1.2, -.7), 40), shot(f'{n}-panel', (pole - 2.4, 1.6, 2.2), (pole, 1.25, .84), 48), shot(f'{n}-board', ((-2.24 if n == 'flat' else -2.05), 1.45, 1.3), ((-2.24 if n == 'flat' else -2.05), 1.42, -.8), 50), shot(f'{n}-screen', (unit.location.x, 1.45, 1.2), (unit.location.x, 1.45, -.7), 45)],
    ]
    sheet = np.concatenate([np.concatenate(r, axis=1) for r in rows[::-1]], axis=0)
    img = bpy.data.images.new('sheet', sheet.shape[1], sheet.shape[0])
    img.pixels.foreach_set(sheet.ravel())
    img.filepath_raw, img.file_format = os.path.join(OUT, f'{n}-sheet.png'), 'PNG'
    img.save()
