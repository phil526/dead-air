"""DEAD AIR: the Showgun, from the WEAPON VIEWS (side, top, front, back) on approved sheet 08.

    python tools/blender/wpn_showgun.py [--render]       (needs: pip install bpy)
    blender --background --python tools/blender/wpn_showgun.py

Output:  assets/blender/wpn_showgun.blend, assets/models/wpn_showgun.glb
             DA_Wpn_Showgun     one object
         assets/blender/renders/wpn_showgun_<view>.png   check renders (--render)

The gun points along -Y (the game's forward), top up, one unit long from the back of the grip to
the muzzle. The origin is where the hand holds it: the top of the grip, on the barrel's centre
line. The game attaches it to the contestant's `weapon` bone and also lays it on the floor as a pick-up.

Parts, read off the side view from the back to the muzzle: knob and dark back cap, purple receiver
with the gold badge and wedge, yellow-backed grip, trigger guard, dark collar with a yellow band,
the drum underneath (purple rims, blue band, slotted yellow band), the purple barrel housing with
DEAD AIR in white on both sides, the ribbed pump under it, the rail and sight along the top, the
yellow muzzle band and the bore. Colours are sampled from the sheet. Nothing here is a new design.
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from da_common import (apply_transform, box, check_renders, cyl, ellipsoid, join, material, prism, rbox,  # noqa: E402
                       reset_scene, save_and_export, text_solid)

RENDER = '--render' in sys.argv


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def mat(name, colour, roughness=0.35, emission=0.0):
    return material('SG_' + name, hexrgb(colour), roughness=roughness, emission=emission)


def lettering(word, height, f, z, side, white):
    """A word on the side of the barrel housing. side -1 is the side the sheet shows (muzzle to the right)."""
    t = text_solid('lettering', word, height, 0.012, (0, 0, 0), white, bold=0.02, widen=1.12)
    for v in t.data.vertices:
        v.co.x += v.co.z * 0.22                       # the sheet's slanted capitals
    t.rotation_euler = (0, 0, math.radians(90) * side)
    t.location = (side * 0.079, -f, z)
    return apply_transform(t)


def showgun():
    purple, deep = mat('Purple', 'A21FD3'), mat('PurpleDeep', '7412A8')
    yellow, dark = mat('Yellow', 'F5B915'), mat('Dark', '3B3542', 0.45)
    blue, white = mat('Blue', '2F62E8'), mat('White', 'FFFFFF', 0.3)
    rib, bore = mat('PumpRib', 'C8621C'), mat('Bore', '120C16', 0.6)
    F = lambda f: -f                                   # distance towards the muzzle -> Blender Y
    parts = [
        # barrel housing, muzzle band and bore
        rbox('housing', (0.15, 0.365, 0.168), (0, F(0.6175), -0.004), purple, bevel=0.02),
        rbox('muzzle_band', (0.172, 0.05, 0.19), (0, F(0.825), -0.004), yellow, bevel=0.018),
        cyl('muzzle', 0.07, 0.04, (0, F(0.865), -0.004), deep, axis='Y', verts=20, bevel=0.008),
        cyl('bore', 0.052, 0.012, (0, F(0.882), -0.004), bore, axis='Y', verts=18),
        # top rail with its yellow underside, and the sight frame behind it
        rbox('rail', (0.05, 0.335, 0.026), (0, F(0.6825), 0.112), purple, bevel=0.008),
        box('rail_under', (0.04, 0.3, 0.014), (0, F(0.67), 0.092), yellow),
        box('rail_post', (0.03, 0.03, 0.03), (0, F(0.835), 0.098), yellow),
        rbox('sight_block', (0.07, 0.07, 0.05), (0, F(0.40), 0.098), purple, bevel=0.01),
        rbox('sight_bar', (0.05, 0.21, 0.026), (0, F(0.305), 0.13), yellow, bevel=0.008),
        box('sight_post', (0.04, 0.035, 0.06), (0, F(0.215), 0.095), yellow),
        # collar between receiver and housing
        cyl('collar', 0.058, 0.21, (0, F(0.335), 0.012), dark, axis='Y', verts=18),
        cyl('collar_band', 0.066, 0.085, (0, F(0.35), 0.012), yellow, axis='Y', verts=18, bevel=0.008),
        # receiver, back cap and knob
        rbox('receiver', (0.115, 0.2, 0.118), (0, F(0.135), 0.008), purple, bevel=0.02),
        rbox('back_cap', (0.1, 0.07, 0.1), (0, F(0.01), 0.0), dark, bevel=0.02),
        ellipsoid('knob', (0.024, 0.024, 0.024), (0, F(-0.04), 0.018), dark, segments=10, rings=6),
        # trigger guard and trigger
        box('guard_bottom', (0.034, 0.15, 0.022), (0, F(0.1), -0.122), dark),
        box('guard_front', (0.034, 0.022, 0.075), (0, F(0.164), -0.088), dark),
        box('trigger', (0.02, 0.02, 0.05), (0, F(0.09), -0.076), yellow),
        # drum magazine under the collar, its axis along the gun
        cyl('drum_rim_back', 0.094, 0.025, (0, F(0.2125), -0.138), purple, axis='Y', verts=20, bevel=0.006),
        cyl('drum_blue', 0.088, 0.07, (0, F(0.26), -0.138), blue, axis='Y', verts=20),
        cyl('drum_yellow', 0.09, 0.085, (0, F(0.3375), -0.138), yellow, axis='Y', verts=20),
        cyl('drum_rim_front', 0.094, 0.03, (0, F(0.395), -0.138), purple, axis='Y', verts=20, bevel=0.006),
        cyl('drum_cap', 0.07, 0.02, (0, F(0.42), -0.138), deep, axis='Y', verts=16),
        cyl('drum_knob', 0.03, 0.03, (0, F(0.19), -0.138), yellow, axis='Y', verts=10),
        # pump under the housing
        cyl('pump', 0.027, 0.33, (0, F(0.6), -0.112), dark, axis='Y', verts=10),
    ]
    for i in range(7):
        parts.append(cyl('pump_rib', 0.033, 0.018, (0, F(0.47 + i * 0.043), -0.112), rib, axis='Y', verts=10))
    for i in range(12):                                # the slots round the drum's yellow band
        a = i * math.tau / 12
        s = box('drum_slot', (0.012, 0.06, 0.006), (0, 0, 0), dark)
        s.rotation_euler = (0, a, 0)
        s.location = (math.sin(a) * 0.09, F(0.3375), -0.138 + math.cos(a) * 0.09)
        parts.append(apply_transform(s))
    # grip: yellow back strap, dark front, raked back
    rake = math.radians(22)
    for name, m, f, w, d in (('grip_back', yellow, -0.026, 0.07, 0.05), ('grip_front', dark, 0.03, 0.062, 0.065)):
        g = rbox(name, (w, d, 0.22), (0, 0, 0), m, bevel=0.012)
        g.rotation_euler = (rake, 0, 0)
        g.location = (0, F(f - 0.035), -0.142)
        parts.append(apply_transform(g))
    cap = rbox('grip_cap', (0.062, 0.11, 0.03), (0, 0, 0), dark, bevel=0.01)
    cap.rotation_euler = (rake, 0, 0)
    cap.location = (0, F(-0.07), -0.25)
    parts.append(apply_transform(cap))
    for side in (-1, 1):
        # the gold badge and wedge on the receiver, the same on both sides
        parts.append(rbox('badge', (0.008, 0.07, 0.034), (side * 0.058, F(0.11), 0.014), yellow, bevel=0.003))
        w = prism('wedge', [(0, 0), (0.06, 0), (0.06, 0.075)], 0.008, (0, 0, 0), yellow)
        w.rotation_euler = (0, 0, math.radians(90) * side)
        w.location = (side * 0.058, F(0.175 if side < 0 else 0.235), -0.03)
        parts.append(apply_transform(w))
        parts.append(lettering('DEAD', 0.058, 0.615, 0.03, side, white))
        parts.append(lettering('AIR', 0.058, 0.63, -0.042, side, white))
    return join('DA_Wpn_Showgun', parts)


def main():
    reset_scene()
    gun = showgun()
    save_and_export('wpn_showgun', [gun])
    if RENDER:
        cam = check_renders('wpn_showgun', [('side', -90), ('other_side', 90), ('front', 0), ('back', 180)], (0, -0.42, -0.06), 1.25, size=(900, 460))
        check_renders('wpn_showgun', [('top', -90, 89.9), ('threequarter', -52, 22)], (0, -0.42, -0.06), 1.25, size=(900, 460), reuse=cam)


main()
