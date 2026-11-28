"""DEAD AIR: Studio 13's pick-ups, from approved sheet 08 (WEAPONS & PICK-UPS).

    python tools/blender/pickups.py [--render]         (needs: pip install bpy)
    blender --background --python tools/blender/pickups.py

Output:  assets/blender/pickups.blend, assets/models/pickups.glb, one object per pick-up:
             DA_Pickup_Token    Rating Token: the little purple television
             DA_Pickup_Star     Star Point
             DA_Pickup_Life     Extra Life: the heart
             DA_Pickup_Shield   Temp Shield
             DA_Pickup_Speed    Speed Boost: the lightning bolt
             DA_Pickup_Power    Power-Up: the clapperboard
             DA_Pickup_Medkit   Med Kit
             DA_Pickup_Crate    Mystery Crate
         assets/blender/renders/pickups_<view>.png      check renders of all eight in a row (--render)

Each stands on the floor at the origin, about one unit across, facing -Y. The game makes them
hover, turn and pulse. The Rating Token and Mystery Crate follow their four-view turnarounds on
the sheet; the other six have one picture each on the sheet and are built as that picture given
thickness, the same front and back. Colours are sampled from the sheet. Nothing here is a new design.

Where the sheet disagrees with itself, this file follows the turnaround ("Blender reference"):
  * Mystery Crate: purple with gold corners (turnaround), not the gold crate of the small icon.
  * Rating Token: screen the full width of the front (front view and icon), not the control
    panel beside the screen that only the 3/4 view shows.
The Access Pass on the sheet has no use in the game yet and is not built.
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from da_common import (box, check_renders, cyl, ellipsoid, gem, join, limb, material, prism, rbox,  # noqa: E402
                       reset_scene, save_and_export, star_outline)

RENDER = '--render' in sys.argv


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def mat(name, colour, roughness=0.4, emission=0.0):
    return material('PK_' + name, hexrgb(colour), roughness=roughness, emission=emission)


def scaled(outline, k, dz=0.0):
    return [(x * k, z * k + dz) for x, z in outline]


def clip_x(poly, lo, hi):
    """Cut a polygon of (x, z) points down to lo <= x <= hi."""
    for bound, keep in ((lo, lambda x: x >= lo), (hi, lambda x: x <= hi)):
        out = []
        for i, p in enumerate(poly):
            q = poly[(i + 1) % len(poly)]
            if keep(p[0]):
                out.append(p)
            if keep(p[0]) != keep(q[0]):
                t = (bound - p[0]) / (q[0] - p[0])
                out.append((bound, p[1] + (q[1] - p[1]) * t))
        poly = out
    return poly


# ---------------------------------------------------------------- Rating Token
def token():
    purple = mat('TVPurple', '8A18C4', 0.35)
    bezel = mat('TVBezel', 'B44AE8', 0.35)
    dark = mat('TVDark', '4E0A6E', 0.5)
    glass = mat('TVGlass', '15101E', 0.2)
    rod = mat('TVRod', 'C9B6E0', 0.3)
    tip = mat('TVTip', 'F0B322', 0.3)
    parts = [
        rbox('body', (0.84, 0.5, 0.62), (0, 0, 0.39), purple, bevel=0.09, segments=3),
        rbox('bezel', (0.76, 0.08, 0.54), (0, -0.235, 0.39), bezel, bevel=0.035),
        box('glass', (0.62, 0.02, 0.42), (0, -0.276, 0.39), glass),
        rbox('back_bulge', (0.6, 0.14, 0.42), (0, 0.27, 0.39), purple, bevel=0.05),
        cyl('aerial_base', 0.09, 0.05, (0, 0, 0.71), dark, verts=14, bevel=0.012),
    ]
    # the test card: six colour bars over a strip of small blocks
    bars = ['E6ECF0', 'D2F9C3', '27FCD8', 'F89B43', 'F80AE0', '4B5EF2']
    w = 0.6 / len(bars)
    for i, c in enumerate(bars):
        parts.append(box(f'bar{i}', (w, 0.012, 0.3), (-0.3 + w * (i + 0.5), -0.288, 0.44), mat('TVBar' + c, c, 0.3, emission=1.0)))
    blocks = ['4B5EF2', 'E6ECF0', '15101E', 'E6ECF0', '4B5EF2', '15101E', 'F0E040']
    w = 0.6 / len(blocks)
    for i, c in enumerate(blocks):
        if c != '15101E':
            parts.append(box(f'block{i}', (w, 0.012, 0.07), (-0.3 + w * (i + 0.5), -0.288, 0.235), mat('TVBar' + c, c, 0.3, emission=1.0)))
    for sx in (-1, 1):
        parts.append(limb('aerial', (0, 0, 0.72), (sx * 0.2, 0, 1.0), 0.014, rod, verts=6))
        parts.append(ellipsoid('aerial_tip', (0.038, 0.038, 0.038), (sx * 0.2, 0, 1.0), tip, segments=10, rings=6))
        for sy in (-1, 1):
            parts.append(cyl('foot', 0.05, 0.09, (sx * 0.27, sy * 0.15, 0.045), dark, verts=10))
    for i in range(5):                                   # the vent on the back
        parts.append(box('vent', (0.3, 0.012, 0.018), (0, 0.342, 0.27 + i * 0.04), dark))
    return join('DA_Pickup_Token', parts)


# ---------------------------------------------------------------- Star Point
def star():
    light, deep = mat('StarLight', 'FFE040', 0.3), mat('StarDeep', 'F9A60A', 0.3)
    return join('DA_Pickup_Star', [gem('star', star_outline(0.5, 0.25), 0.07, 0.16, (0, 0, 0.5), light, deep)])


# ---------------------------------------------------------------- Extra Life
def life():
    red, shine = mat('HeartRed', 'F9245F', 0.25), mat('HeartShine', 'FF9DB8', 0.2)
    outline = []
    for i in range(30):
        t = i / 30 * math.tau
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        outline.append((-x * 0.0285, z * 0.0285 + 0.52))       # -x: anticlockwise seen from the front
    parts = [prism('heart', outline, 0.3, (0, 0, 0), red, bevel=0.1, segments=3)]
    for side in (-1, 1):                                        # the highlight, on both faces
        e = ellipsoid('shine', (0.085, 0.02, 0.05), (0, 0, 0), shine, segments=12, rings=6)
        e.rotation_euler = (0, math.radians(-35) * side, 0)
        e.location = (-0.22 * side, -0.142 * side, 0.7)
        parts.append(e)
    return join('DA_Pickup_Life', parts)


# ---------------------------------------------------------------- Temp Shield
SHIELD = [(0, 0.47), (-0.36, 0.37), (-0.39, 0.08), (-0.31, -0.2), (-0.17, -0.39), (0, -0.5),
          (0.17, -0.39), (0.31, -0.2), (0.39, 0.08), (0.36, 0.37)]


def shield():
    rim = mat('ShieldRim', '9BD5F6', 0.25)
    blue, deep = mat('ShieldBlue', '0A90F5', 0.25), mat('ShieldDeep', '0139E8', 0.25)
    white, silver = mat('ShieldStar', 'F2FBFF', 0.25), mat('ShieldStarShade', 'B9DCF2', 0.25)
    z = 0.52
    parts = [
        prism('rim', scaled(SHIELD, 1.0, z), 0.13, (0, 0, 0), rim, bevel=0.03),
        gem('face', scaled(SHIELD, 0.8, 0), 0.15, 0.13, (0, 0, z), blue, deep, split='sides'),
    ]
    for side in (-1, 1):
        parts.append(gem('star', star_outline(0.17, 0.075), 0.02, 0.035, (0, -0.118 * side, z + 0.03), white, silver))
    return join('DA_Pickup_Shield', parts)


# ---------------------------------------------------------------- Speed Boost
def speed():
    yellow, edge = mat('BoltYellow', 'FED51C', 0.3), mat('BoltEdge', 'FF9A10', 0.3)
    bolt = [(-0.08, 0.5), (-0.34, -0.06), (-0.02, -0.06), (-0.22, -0.5), (0.36, 0.12), (0.1, 0.12), (0.3, 0.5)]
    return join('DA_Pickup_Speed', [prism('bolt', scaled(bolt, 1.0, 0.52), 0.17, (0, 0, 0), yellow, bevel=0.03, side_mat=edge)])


# ---------------------------------------------------------------- Power-Up
def stick(name, white, purple, angle=0.0):
    """One arm of the clapper: diagonal stripes. Hinge end at the origin, running along +X."""
    length, height, depth, slant, n = 0.86, 0.1, 0.14, 0.07, 6
    w = length / n
    parts = []
    for i in range(-1, n):
        x0 = i * w
        para = clip_x([(x0, 0), (x0 + w, 0), (x0 + w + slant, height), (x0 + slant, height)], 0, length)
        if len(para) >= 3:
            parts.append(prism('stripe', para, depth, (0, 0, 0), white if i % 2 else purple))
    obj = join(name, parts)
    obj.rotation_euler = (0, -angle, 0)
    obj.location = (-length / 2, 0, 0.58)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return obj


def power():
    frame, panel = mat('ClapFrame', 'A604E1', 0.35), mat('ClapPanel', '6A02C0', 0.35)
    white, stripe = mat('ClapWhite', 'F2ECFA', 0.3), mat('ClapStripe', '7C03D6', 0.35)
    hinge = mat('ClapHinge', '4E0A6E', 0.4)
    parts = [
        rbox('board', (0.86, 0.14, 0.54), (0, 0, 0.31), frame, bevel=0.03),
        box('panel', (0.72, 0.16, 0.4), (0, 0, 0.31), panel),
        prism('play', [(-0.1, -0.13), (0.15, 0), (-0.1, 0.13)], 0.19, (0.01, 0, 0.31), white),
        stick('stick_low', white, stripe),
        cyl('hinge', 0.06, 0.17, (-0.4, 0, 0.69), hinge, axis='Y', verts=12),
    ]
    upper = stick('stick_up', white, stripe, angle=math.radians(15))
    for v in upper.data.vertices:
        v.co.z += 0.11
    parts.append(upper)
    return join('DA_Pickup_Power', parts)


# ---------------------------------------------------------------- Med Kit
def medkit():
    pink, deep = mat('MedPink', 'E81E7C', 0.3), mat('MedDeep', 'BF0D74', 0.35)
    white, latch = mat('MedWhite', 'FFFFFF', 0.3), mat('MedLatch', 'FCAEF8', 0.3)
    a, b = 0.055, 0.16                                   # half the width of an arm, half the cross
    parts = [
        rbox('case', (0.84, 0.38, 0.56), (0, 0, 0.34), pink, bevel=0.07, segments=3),
        box('seam', (0.85, 0.39, 0.025), (0, 0, 0.5), deep),
        prism('cross', [(-a, -b), (a, -b), (a, -a), (b, -a), (b, a), (a, a), (a, b), (-a, b), (-a, a), (-b, a), (-b, -a), (-a, -a)],
              0.41, (0, 0, 0.3), white),
        rbox('handle_bar', (0.36, 0.07, 0.05), (0, 0, 0.74), deep, bevel=0.018),
    ]
    for sx in (-1, 1):
        parts.append(box('handle_post', (0.05, 0.06, 0.12), (sx * 0.15, 0, 0.67), deep))
        for sy in (-1, 1):
            parts.append(box('latch', (0.08, 0.02, 0.09), (sx * 0.26, sy * 0.195, 0.5), latch))
    return join('DA_Pickup_Medkit', parts)


# ---------------------------------------------------------------- Mystery Crate
def question_mark():
    """The crate's bold question mark without its dot: a hook that turns down into a short stem."""
    cz, ro, ri = 0.07, 0.17, 0.07
    arc = [math.radians(180 - i * 220 / 16) for i in range(17)]            # from the left, over the top, round to the lower right
    outer = [(math.cos(t) * ro, cz + math.sin(t) * ro) for t in arc]
    inner = [(math.cos(t) * ri, cz + math.sin(t) * ri) for t in reversed(arc)]
    return outer + [(0.05, -0.05), (0.05, -0.13), (-0.05, -0.13), (-0.05, -0.02)] + inner


def crate():
    purple, panel = mat('CratePurple', '8E39A7', 0.4), mat('CratePanel', '5A1466', 0.45)
    gold, glow = mat('CrateGold', 'F2C230', 0.3), mat('CrateMark', 'FFD83A', 0.3, emission=1.5)
    c, half = 0.47, 0.45
    parts = [
        rbox('body', (0.9, 0.9, 0.9), (0, 0, c), purple, bevel=0.03),
        box('panel_fb', (0.62, 0.915, 0.62), (0, 0, c), panel),
        box('panel_lr', (0.915, 0.62, 0.62), (0, 0, c), panel),
        box('panel_top', (0.62, 0.62, 0.915), (0, 0, c), panel),
        prism('mark', question_mark(), 0.03, (0, -half - 0.012, c + 0.03), glow),
        cyl('mark_dot', 0.062, 0.03, (0, -half - 0.012, c - 0.2), glow, axis='Y', verts=14),
        rbox('handle_bar', (0.4, 0.08, 0.05), (0, 0, c + half + 0.1), gold, bevel=0.018),
    ]
    for sx in (-1, 1):
        parts.append(box('handle_post', (0.05, 0.07, 0.1), (sx * 0.16, 0, c + half + 0.045), gold))
        for sy in (-1, 1):
            for sz in (-1, 1):
                parts.append(rbox('corner', (0.2, 0.2, 0.2), (sx * 0.37, sy * 0.37, c + sz * 0.37), gold, bevel=0.025, segments=1))
        # the back panel's four gold corner pieces
        for sz in (-1, 1):
            tri = [(0, 0), (0.12 * -sx, 0), (0, 0.12 * -sz)]
            if sx * sz < 0:
                tri.reverse()
            parts.append(prism('back_corner', tri, 0.02, (sx * 0.29, half + 0.012, c + sz * 0.29), gold))
    return join('DA_Pickup_Crate', parts)


def main():
    reset_scene()
    objects = [token(), star(), life(), shield(), speed(), power(), medkit(), crate()]
    for o in objects:
        o.data.calc_loop_triangles()
        print(f'  {o.name}: {len(o.data.loop_triangles)} triangles')
    save_and_export('pickups', objects)
    if RENDER:
        for i, o in enumerate(objects):                 # in a row, for the pictures only
            o.location.x = (i - (len(objects) - 1) / 2) * 1.25
        cam = check_renders('pickups', [('front', 0), ('back', 180)], (0, 0, 0.52), 10.4, size=(1664, 240))
        for o in objects:
            o.rotation_euler.z = math.radians(38)
        check_renders('pickups', [('threequarter', 0, 18)], (0, 0, 0.52), 10.4, size=(1664, 270), reuse=cam)


main()
