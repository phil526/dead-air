"""DEAD AIR: the solid parts of Studio 13's hazards, from approved sheet 10.

    python tools/blender/hazards.py            (needs: pip install bpy)
    blender --background --python tools/blender/hazards.py

Output:  assets/blender/hazard_flame_jet.blend, assets/models/hazard_flame_jet.glb
             DA_Hazard_FlameJet_Base     fixed base: hazard-striped ring, neon ring
             DA_Hazard_FlameJet_Nozzle   the part that turns; origin on the turning axis, muzzle towards -Y
         assets/blender/hazard_saw.blend, assets/models/hazard_saw.glb
             DA_Hazard_Saw_Blade         lying flat, radius 1 at the tooth tips; the game scales and stands it up

The Zap Panel and the rail of the Saw Rail lie flush with the studio floor and are drawn as
floor markings by the game. Warning and active states (glow, sparks, flame, floor arc) are
effects in the game, not geometry.
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from da_common import cyl, join, material, rbox, reset_scene, save_and_export, smooth  # noqa: E402


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def shared_materials():
    return dict(
        gun=material('GunMetal', hexrgb('2B2A36'), roughness=0.35),
        steel=material('Steel', hexrgb('8D8FA3'), roughness=0.3),
        bright=material('BrightSteel', hexrgb('D9DEEA'), roughness=0.22),
        yellow=material('HazardYellow', hexrgb('FFD34D'), roughness=0.4),
        black=material('HazardBlack', hexrgb('1A1A1A'), roughness=0.5),
        neon=material('NeonPurple', hexrgb('B45CFF'), roughness=0.4, emission=2.0),
        bore=material('Bore', hexrgb('0E0C14'), roughness=0.6),
    )


def striped_ring(name, r_bottom, r_top, height, z, yellow, black, stripes=10, verts=40):
    """A ring with alternating yellow and black panels (the hazard band of sheet 10)."""
    ring = cyl(name, r_bottom, height, (0, 0, z), yellow, verts=verts, radius2=r_top)
    ring.data.materials.append(black)
    for poly in ring.data.polygons:
        if abs(poly.normal.z) < 0.5:
            a = math.atan2(poly.center.y, poly.center.x) % math.tau
            poly.material_index = int(a / math.tau * stripes * 2) % 2
    return ring


def flame_jet():
    reset_scene()
    m = shared_materials()
    base = join('DA_Hazard_FlameJet_Base', [
        cyl('floor_plate', 0.86, 0.06, (0, 0, 0.03), m['gun'], verts=32, bevel=0.012),
        cyl('neon_ring', 0.80, 0.05, (0, 0, 0.075), m['neon'], verts=32),
        striped_ring('hazard_band', 0.72, 0.64, 0.2, 0.2, m['yellow'], m['black']),
        cyl('top_plate', 0.62, 0.07, (0, 0, 0.33), m['gun'], verts=28, bevel=0.015),
        cyl('turntable', 0.42, 0.06, (0, 0, 0.385), m['steel'], verts=24, bevel=0.012),
    ])
    nozzle_parts = [
        cyl('pedestal', 0.2, 0.34, (0, 0, 0.56), m['gun'], verts=16, bevel=0.02),
        rbox('yoke', (0.5, 0.34, 0.2), (0, 0.02, 0.76), m['gun'], bevel=0.05),
        cyl('barrel', 0.3, 1.12, (0, -0.3, 0.98), m['gun'], axis='Y', verts=24, bevel=0.02),
        cyl('rear_cap', 0.24, 0.1, (0, 0.3, 0.98), m['steel'], axis='Y', verts=20, bevel=0.02),
        cyl('ring_rear', 0.335, 0.11, (0, 0.12, 0.98), m['yellow'], axis='Y', verts=24, bevel=0.015),
        cyl('ring_front', 0.335, 0.11, (0, -0.66, 0.98), m['yellow'], axis='Y', verts=24, bevel=0.015),
        cyl('muzzle', 0.35, 0.16, (0, -0.84, 0.98), m['steel'], axis='Y', verts=24, bevel=0.02),
        cyl('bore', 0.245, 0.02, (0, -0.925, 0.98), m['bore'], axis='Y', verts=20),
    ]
    # the rows of vent holes along the barrel
    for row in (-1, 0, 1):
        for i in range(4):
            a = math.radians(90 + row * 38)
            nozzle_parts.append(cyl('vent', 0.045, 0.02, (math.cos(a) * 0.301, -0.02 - i * 0.16, 0.98 + math.sin(a) * 0.301), m['bore'], axis='X' if row else 'Z', verts=8))
    nozzle = join('DA_Hazard_FlameJet_Nozzle', nozzle_parts)
    save_and_export('hazard_flame_jet', [base, nozzle])


def saw():
    reset_scene()
    m = shared_materials()
    teeth, thick = 22, 0.06
    ring = []
    for i in range(teeth):
        a = i * math.tau / teeth
        ring.append((math.cos(a), math.sin(a)))                                   # tooth tip
        b = a + 0.34 * math.tau / teeth
        ring.append((math.cos(b) * 0.845, math.sin(b) * 0.845))                   # gullet behind it
    n = len(ring)
    verts = [(x, y, thick / 2) for x, y in ring] + [(x, y, -thick / 2) for x, y in ring]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))]
    faces += [[i, i + n, (i + 1) % n + n, (i + 1) % n] for i in range(n)]
    mesh = bpy.data.meshes.new('saw_blade_mesh')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    blade = bpy.data.objects.new('saw_blade', mesh)
    bpy.context.collection.objects.link(blade)
    blade.data.materials.append(m['bright'])
    smooth(blade, 20)
    parts = [
        blade,
        cyl('inner_ring', 0.6, thick + 0.016, (0, 0, 0), m['steel'], verts=32),
        cyl('hub_plate', 0.36, thick + 0.05, (0, 0, 0), m['gun'], verts=24, bevel=0.012),
        cyl('hub', 0.17, thick + 0.11, (0, 0, 0), m['bright'], verts=16, bevel=0.015),
    ]
    for i in range(6):
        a = i * math.tau / 6
        parts.append(cyl('bolt', 0.035, thick + 0.075, (math.cos(a) * 0.27, math.sin(a) * 0.27, 0), m['bright'], verts=8))
    save_and_export('hazard_saw', [join('DA_Hazard_Saw_Blade', parts)])


flame_jet()
saw()
