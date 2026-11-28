"""DEAD AIR: the set pieces of Studio 13, as a kit the game places from the channel's layout data.

    python tools/blender/env_studio13.py [--render]       (needs: pip install bpy)

Design source: approved sheets 09 (the studio) and 13 (the gameplay mock-up) set what each piece is and
its colours: grey doors with yellow chevrons in gold bulb frames, purple seats, dark CRT monitors and
flight cases with metal edges, grey pedestal cameras, the round purple stage. Sheet 18 of the V2 pack
is supplementary: it is used for construction (sides, tops, how thick things are). Where it differs
from sheet 09 (purple doors with a 13, magenta seats, a shield-shaped marquee, a different presenter
on the big screen) the original sheet is followed.

Output:  assets/blender/env_studio13.blend, assets/models/env_studio13.glb
Every piece faces -Y and has its origin where the game places it:
  DA_Env_DoorFrame   gold frame for a doorway 4.4 wide and 2.9 high (origin: floor, middle of the doorway)
  DA_Env_DoorLeaf    one sliding leaf, 2.2 x 2.9 (origin: its centre)
  DA_Env_CRT         monitor cabinet, opening 1.2 x 0.95 for the game's screen picture (origin: bottom centre)
  DA_Env_BigScreen   the large hanging screen, opening 5.7 x 4.2 (origin: centre of the picture)
  DA_Env_SignBox     light box for APPLAUSE / ON AIR, opening 4.6 x 1.44 (origin: centre)
  DA_Env_FlightCase  a 1 x 1 x 1 case the game scales to size (origin: bottom centre)
  DA_Env_Camera      pedestal TV camera (origin: floor)
  DA_Env_Seat        one audience seat (origin: floor)
  DA_Env_StageRiser  the Host's stage, radius 4.55 (origin: floor, centre)
Bulbs, neon, screen pictures, sign lettering, floor and curtain stay in the game: they move or change.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from da_common import (check_renders, cyl, ellipsoid, join, limb, material, point_along, prism, rbox,  # noqa: E402
                       reset_scene, save_and_export, triangle_count)

RENDER = '--render' in sys.argv


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


COLOURS = dict(Gold='FFC94D', GoldDark='B8862A', Door='3D3B4C', DoorDark='24222E', Hazard='FFD34D', Case='22202C',
               Metal='4C4A5C', MetalLight='8A8798', MetalDark='24222E', Plastic='34323E', PlasticDark='1C1A24',
               Seat='4A1C7C', SeatLight='6A2CA8', SeatDark='2C1050', Stage='1D1530', StageTop='2B1D4A', StageMid='3A1D6E',
               Black='0D0D14', Knob='B9BCC8', Red='E83D3D')


def mats():
    m = {k: material('Env_' + k, hexrgb(v), roughness=0.3 if k.startswith('Gold') or k.startswith('Metal') else 0.5) for k, v in COLOURS.items()}
    m['Tally'] = material('Env_Tally', hexrgb('FF3030'), emission=3.0)
    return m


def B(name, size, loc, mat, bevel=0.0, rot=(0, 0, 0), seg=1, taper=1.0):
    return rbox(name, size, loc, mat, bevel=bevel, segments=seg, rotation=rot, taper=taper)


def frame(name, w, h, depth, bar, y, z, mat, bevel=0.0):
    """Four bars round an opening w x h (centred at height z), standing in the plane y."""
    return [
        B(name, (w + 2 * bar, depth, bar), (0, y, z + h / 2 + bar / 2), mat, bevel),
        B(name, (w + 2 * bar, depth, bar), (0, y, z - h / 2 - bar / 2), mat, bevel),
        B(name, (bar, depth, h), (-w / 2 - bar / 2, y, z), mat, bevel),
        B(name, (bar, depth, h), (w / 2 + bar / 2, y, z), mat, bevel),
    ]


HF, DOOR_H = 2.2, 2.9


def door_frame(m):
    p = []
    for s in (-1, 1):
        x = s * (HF + 0.15)
        p.append(B('post', (0.32, 0.3, DOOR_H + 0.15), (x, -0.06, (DOOR_H + 0.15) / 2), m['Gold'], 0.03))
        p.append(B('post_lip', (0.1, 0.34, DOOR_H), (s * (HF + 0.03), -0.06, DOOR_H / 2), m['GoldDark']))
        p.append(B('plinth', (0.44, 0.4, 0.22), (x, -0.06, 0.11), m['GoldDark'], 0.03))
        p.append(B('corner', (0.42, 0.36, 0.42), (x, -0.06, DOOR_H + 0.15), m['Gold'], 0.05))
    p.append(B('lintel', (HF * 2 + 0.3, 0.3, 0.32), (0, -0.06, DOOR_H + 0.15), m['Gold'], 0.03))
    p.append(B('lintel_lip', (HF * 2, 0.34, 0.1), (0, -0.06, DOOR_H - 0.03), m['GoldDark']))
    p.append(B('threshold', (HF * 2, 0.5, 0.03), (0, 0.05, 0.015), m['MetalDark']))
    return join('DA_Env_DoorFrame', p)


def door_leaf(m):
    """Grey metal with two yellow chevrons pointing up, as on sheet 09. Both faces alike."""
    w, h = HF, DOOR_H
    p = [B('leaf', (w, 0.1, h), (0, 0, 0), m['Door'])]
    p += frame('leaf_edge', w - 0.16, h - 0.16, 0.14, 0.08, 0, 0, m['DoorDark'])
    for z0 in (-0.5, 0.25):
        arm, t = 0.62, 0.2
        chevron = [(-arm, z0), (0, z0 + 0.5), (arm, z0), (arm, z0 + t), (0, z0 + 0.5 + t), (-arm, z0 + t)]
        p.append(prism('chevron', chevron, 0.13, (0, 0, 0), m['Hazard']))
    p.append(B('kick_plate', (w - 0.3, 0.13, 0.3), (0, 0, -h / 2 + 0.3), m['MetalDark']))
    return join_keep('DA_Env_DoorLeaf', p, (0, 0, 0))


def join_keep(name, parts, origin):
    obj = join(name, parts)
    bpy.context.scene.cursor.location = origin
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.context.scene.cursor.location = (0, 0, 0)
    return obj


def crt(m):
    """Dark monitor cabinet (sheets 09 and 13; back and top from sheet 18). Opening 1.2 x 0.95."""
    w, h, d = 1.56, 1.25, 1.1
    cz = 0.645                                         # height of the middle of the picture
    p = [B('cabinet', (w, 0.5, h), (0, -0.3, h / 2), m['Plastic'], 0.04)]
    p.append(B('tube_back', (w * 0.82, 0.62, h * 0.8), (0, 0.24, h / 2 + 0.02), m['PlasticDark'], 0.08, taper=1.0))
    p += frame('bezel', 1.2, 0.95, 0.1, 0.09, -0.56, cz, m['PlasticDark'], 0.02)
    p.append(B('screen_well', (1.24, 0.04, 0.99), (0, -0.52, cz), m['Black']))
    p.append(B('control_strip', (w - 0.1, 0.06, 0.08), (0, -0.56, 0.055), m['MetalDark']))
    for i in range(4):
        p.append(cyl('knob', 0.025, 0.05, (0.3 + i * 0.1, -0.6, 0.055), m['Knob'], axis='Y', verts=6))
    p.append(B('power_light', (0.05, 0.03, 0.03), (-0.6, -0.6, 0.055), m['Tally']))
    for s in (-1, 1):
        p.append(B('foot', (0.2, 0.7, 0.05), (s * 0.55, -0.1, -0.02), m['PlasticDark']))
    return join('DA_Env_CRT', p)


def big_screen(m):
    """The large hanging monitor in each back corner. Opening 5.7 x 4.2, origin at the middle of the picture."""
    p = [B('housing', (6.3, 1.0, 4.8), (0, 0.6, 0), m['Plastic'], 0.12, seg=2)]
    p.append(B('housing_back', (4.6, 0.7, 3.4), (0, 1.3, 0), m['PlasticDark'], 0.2, seg=1))
    p += frame('bezel', 5.7, 4.2, 0.24, 0.3, 0.02, 0, m['PlasticDark'], 0.05)
    p.append(B('screen_well', (5.8, 0.05, 4.3), (0, 0.1, 0), m['Black']))
    for s in (-1, 1):                                  # hung from the lighting truss on two brackets, on one post
        p.append(B('bracket', (0.16, 0.5, 1.6), (s * 1.8, 0.7, 3.0), m['MetalDark']))
    p.append(B('post', (0.6, 0.6, 3.4), (0, 0.7, -3.9), m['MetalDark'], 0.05))
    p.append(B('post_foot', (1.6, 1.4, 0.2), (0, 0.7, -5.5), m['MetalDark'], 0.04))
    return join_keep('DA_Env_BigScreen', p, (0, 0, 0))


def sign_box(m):
    """Light box for the APPLAUSE and ON AIR signs. Opening 4.6 x 1.44."""
    p = [B('box', (4.9, 0.3, 1.7), (0, 0.18, 0), m['MetalDark'], 0.03)]
    p += frame('rim', 4.6, 1.44, 0.12, 0.13, -0.02, 0, m['Metal'], 0.02)
    for s in (-1, 1):
        p.append(B('hanger', (0.1, 0.1, 0.9), (s * 1.8, 0.18, 1.25), m['MetalDark']))
        p.append(B('side_cap', (0.14, 0.34, 1.5), (s * 2.46, 0.18, 0), m['Metal'], 0.02))
    return join_keep('DA_Env_SignBox', p, (0, 0, 0))


def flight_case(m):
    """A unit case (1 wide, 1 deep, 1 high): dark panels, metal edges, ball corners, two catches."""
    p = [B('panel', (0.97, 0.97, 0.97), (0, 0, 0.5), m['Case'])]
    e = 0.06
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.append(B('edge_upright', (e, e, 1.0), (sx * 0.47, sy * 0.47, 0.5), m['MetalLight']))
        for sz in (0.03, 0.97):
            p.append(B('edge_depth', (e, 1.0, e), (sx * 0.47, 0, sz), m['MetalLight']))
    for sy in (-1, 1):
        for sz in (0.03, 0.97):
            p.append(B('edge_width', (1.0, e, e), (0, sy * 0.47, sz), m['MetalLight']))
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (0.04, 0.96):
                p.append(B('corner', (0.13, 0.13, 0.13), (sx * 0.45, sy * 0.45, sz), m['Knob'], 0.03))
        p.append(B('catch', (0.1, 0.03, 0.14), (sx * 0.25, -0.5, 0.62), m['Knob']))
        p.append(B('handle', (0.03, 0.3, 0.06), (sx * 0.5, 0, 0.5), m['MetalLight']))
    p.append(B('lid_line', (0.99, 0.99, 0.02), (0, 0, 0.66), m['MetalDark']))
    return join('DA_Env_FlightCase', p)


def camera(m):
    """Pedestal TV camera (sheets 09 and 13; pedestal and back from sheet 18). Lens towards -Y."""
    p = [cyl('dolly', 0.95, 0.12, (0, 0, 0.2), m['MetalDark'], verts=16)]
    p.append(cyl('dolly_ring', 1.0, 0.06, (0, 0, 0.14), m['MetalLight'], verts=16))
    for k in range(3):
        a = k * math.tau / 3 + 0.5
        p.append(cyl('wheel', 0.13, 0.1, (math.cos(a) * 0.82, math.sin(a) * 0.82, 0.13), m['Black'], axis='X', verts=8))
    p.append(cyl('column_base', 0.34, 0.5, (0, 0, 0.5), m['Metal'], verts=12))
    p.append(cyl('column', 0.2, 1.2, (0, 0, 1.3), m['MetalLight'], verts=10))
    p.append(cyl('column_collar', 0.26, 0.12, (0, 0, 1.0), m['Hazard'], verts=10))
    p.append(B('pan_head', (0.5, 0.6, 0.28), (0, 0, 2.05), m['MetalDark'], 0.05))
    p.append(B('body', (0.95, 1.7, 0.8), (0, 0, 2.6), m['Metal'], 0.08))
    p.append(B('body_top', (0.5, 1.0, 0.14), (0, 0.1, 3.05), m['MetalDark'], 0.03))
    p.append(cyl('lens', 0.28, 0.5, (0, -1.05, 2.6), m['MetalDark'], axis='Y', verts=12))
    hood = cyl('hood', 0.3, 0.45, (0, 0, 0), m['Black'], verts=4, radius2=0.52)
    hood.rotation_euler = (0, 0, math.radians(45))
    bpy.ops.object.transform_apply(rotation=True)
    p.append(point_along(hood, (0, -1.25, 2.6), (0, -1.7, 2.6)))
    p.append(B('viewfinder', (0.72, 0.16, 0.52), (0, 0.84, 2.75), m['PlasticDark'], 0.03))
    p += frame('viewfinder_rim', 0.56, 0.38, 0.06, 0.06, 0.95, 2.75, m['Black'])
    p.append(B('tally', (0.16, 0.16, 0.1), (0, -0.3, 3.16), m['Tally'], 0.03))
    for s in (-1, 1):
        p.append(limb('pan_bar', (s * 0.3, 0.3, 2.1), (s * 0.55, 1.3, 1.7), 0.035, m['MetalLight'], verts=6))
        p.append(B('side_panel', (0.04, 0.9, 0.5), (s * 0.49, 0.1, 2.6), m['MetalDark']))
    return join('DA_Env_Camera', p)


def seat(m):
    """One tip-up audience seat, purple as on sheet 09 (shape of the back and arms from sheet 18)."""
    p = [B('cushion', (0.62, 0.52, 0.16), (0, -0.04, 0.14), m['SeatLight'], 0.05)]
    p.append(B('back', (0.66, 0.16, 0.74), (0, 0.27, 0.48), m['Seat'], 0.06, rot=(math.radians(-8), 0, 0)))
    p.append(B('head_roll', (0.7, 0.2, 0.14), (0, 0.31, 0.86), m['SeatLight']))
    for s in (-1, 1):
        p.append(B('arm', (0.09, 0.56, 0.36), (s * 0.37, 0.02, 0.2), m['SeatDark']))
    return join('DA_Env_Seat', p)


def stage_riser(m):
    """The Host's round stage: two purple tiers with gold edges (sheet 09; tiers as on sheet 18)."""
    p = [cyl('tier_low', 4.55, 0.3, (0, 0, 0.15), m['Stage'], verts=48)]
    p.append(cyl('tier_low_edge', 4.57, 0.05, (0, 0, 0.3), m['Gold'], verts=48))
    p.append(cyl('tier_low_top', 4.5, 0.02, (0, 0, 0.33), m['Stage'], verts=48))
    p.append(cyl('tier_high', 4.15, 0.26, (0, 0, 0.43), m['StageMid'], verts=48))
    p.append(cyl('tier_high_edge', 4.17, 0.05, (0, 0, 0.555), m['Gold'], verts=48))
    p.append(cyl('top', 4.1, 0.04, (0, 0, 0.59), m['StageTop'], verts=48))
    return join('DA_Env_StageRiser', p)


def main():
    reset_scene()
    m = mats()
    pieces = [door_frame(m), door_leaf(m), crt(m), big_screen(m), sign_box(m), flight_case(m), camera(m), seat(m), stage_riser(m)]
    save_and_export('env_studio13', pieces)
    print('DEAD AIR set pieces:', {o.name: triangle_count(o) for o in pieces})
    if RENDER:
        # laid out in a row for one contact picture (after the export, so the GLB keeps every origin at zero)
        spots = {'DA_Env_DoorFrame': (-11, 0, 0), 'DA_Env_DoorLeaf': (-12.1, -1.5, 1.45), 'DA_Env_CRT': (-6.6, 0, 0), 'DA_Env_FlightCase': (-4.6, 0, 0),
                 'DA_Env_Camera': (-2.2, 0, 0), 'DA_Env_Seat': (0, 0, 0), 'DA_Env_SignBox': (4, 0, 1.2), 'DA_Env_BigScreen': (11.5, 0, 5.6), 'DA_Env_StageRiser': (4, -7, 0)}
        for o in pieces:
            o.location = spots[o.name]
        check_renders('env_studio13', [('kit', -18, 24)], (0.5, -2, 2.6), 27, size=(1500, 760), distance=40)


main()
