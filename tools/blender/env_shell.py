"""DEAD AIR: the shell of Studio 13: walls, kerbs, audience stands, glitter curtain, marquee, lighting truss.

    python tools/blender/env_shell.py [--render]       (needs: pip install bpy)

Design source: approved sheet 09 (the studio), with sheet 13 (the gameplay mock-up) for how it reads in
play: grey panelled wall blocks with the doors set in them, tiered purple seating with gold-lit stairs and
gold railings, a purple and gold glitter-strand curtain behind the Host, the rounded STUDIO 13 marquee
with its bulb rim, and a lighting truss with spotlights across the top. Sheet 18 of the V2 pack is
supplementary and was used for how thick the marquee is and how a wall section is capped; its purple
curtain walls and shield-shaped marquee differ from sheet 09 and are not followed.

Output:  assets/blender/env_shell.blend, assets/models/env_shell.glb
Every piece faces -Y (into the studio) and has its origin where the game places it. The sizes below are
the studio's layout numbers in src/render/arena.ts; keep the two in step.
  DA_Env_WallPanel   wall module 1.6 wide, 1.3 deep, 3.3 high plus coping; the game tiles it along a wall
                     and stretches it a little to fit (origin: floor, middle of the front face)
  DA_Env_WallLintel  the wall over a doorway 4.4 wide, from 2.9 to 3.3 (origin: floor, middle of the doorway)
  DA_Env_WallCorner  the wedge that closes two walls meeting at 135 degrees, and finishes a wall's free end
                     (origin: the corner of the floor; the wedge opens away from the studio)
  DA_Env_Kerb        low kerb 1 long, 0.6 deep, 0.24 high, stretched to length (origin: floor, front face)
  DA_Env_KerbCorner  the kerb's wedge
  DA_Env_BackPanel   panel 1.6 wide, 0.5 deep, 3.3 high behind the monitor banks (origin: floor, front face)
  DA_Env_StandSide   stand for 10 seats by 6 rows with a stair at each end (origin: floor, under the middle of the front row)
  DA_Env_StandCorner stand for 8 seats by 4 rows
  DA_Env_Curtain     glitter curtain 26 wide, 7.5 high (origin: floor, middle)
  DA_Env_Marquee     the sign's body, 12 x 3 with round ends; the lettering is the game's picture (origin: centre of the face)
  DA_Env_Truss       box truss section 2.6 long (origin: centre)
  DA_Env_Spotlight   stage lamp hanging from its clamp, pointing forward and down (origin: top of the clamp;
                     the lens is 0.30 in front and 0.66 below)
  DA_Env_AudienceA   a member of the audience in silhouette, as along the front of sheet 13 (origin: floor)
  DA_Env_AudienceB   the same with both arms in the air
Seats, bulbs, neon, lamp glow and the sign's lettering stay in the game.
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from da_common import (_mesh_object, check_renders, cyl, ellipsoid, join, limb, material, prism, rbox, reset_scene,  # noqa: E402
                       save_and_export, smooth, triangle_count)

RENDER = '--render' in sys.argv


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


COLOURS = dict(
    Metal='4C4A5C', Panel='5A586C', MetalLight='77758A', MetalDark='24222E', Seam='17151E',
    Tier='2A0F44', TierTop='3B1A60', Nosing='7A5FB0', Back='2A0F44', BackTrim='3E1D66',
    Gold='FFC94D', GoldDark='B8862A', Step='E0A53A',
    Truss='2C2A36', TrussLight='5E5C70', Lamp='15141B', LampGlass='F4ECFF',
    CurtP0='250A48', CurtP1='4E1C92', CurtP2='8A35D8', CurtG0='6B470C', CurtG1='B37C20', CurtG2='F2B53A', Sequin='FFE9FF',
    SignFace='2E0F58', SignBack='170A2B', Crowd='1C1030', CrowdDark='150B26')

# layout numbers shared with src/render/arena.ts
WALL_H, WALL_T, DOOR_H, HF = 3.3, 1.3, 2.9, 2.2
PITCH, GOING, RISE, TIER_Y0 = 0.92, 1.1, 0.55, 3.5
KITE = math.radians(22.5)                  # half the angle between two walls of the eight-sided floor


def mats():
    m = {k: material('Shell_' + k, hexrgb(v), roughness=0.3 if k.startswith(('Gold', 'Metal', 'Step')) else 0.55) for k, v in COLOURS.items()}
    return m


def B(name, size, loc, mat, bevel=0.0, rot=(0, 0, 0), seg=1):
    return rbox(name, size, loc, mat, bevel=bevel, segments=seg, rotation=rot)


def join_keep(name, parts, origin=(0, 0, 0)):
    obj = join(name, parts)
    bpy.context.scene.cursor.location = origin
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.context.scene.cursor.location = (0, 0, 0)
    return obj


def slab(name, plan, z0, z1, mat):
    """A flat-topped block: plan is a list of (x, y) points, anticlockwise seen from above."""
    n = len(plan)
    verts = [(x, y, z0) for x, y in plan] + [(x, y, z1) for x, y in plan]
    faces = [list(range(n - 1, -1, -1)), list(range(n, 2 * n))] + [[i, (i + 1) % n, (i + 1) % n + n, i + n] for i in range(n)]
    return smooth(_mesh_object(name, verts, faces, mat), 40)


def multi(name, verts, faces, materials, index):
    """A mesh whose faces each take one of several materials."""
    mesh = bpy.data.meshes.new(name + '_mesh')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for mat in materials:
        obj.data.materials.append(mat)
    for poly, i in zip(obj.data.polygons, index):
        poly.material_index = i
        poly.use_smooth = False
    return obj


# ---------------------------------------------------------------- walls and kerbs
def wall_panel(m):
    """Sheet 09's wall: big grey plates with dark seams and a stud at each corner, a dark foot, a pale coping."""
    w, t, h = 1.6, WALL_T, WALL_H
    p = [B('core', (w, t - 0.05, h), (0, 0.05 + (t - 0.05) / 2, h / 2), m['Metal'])]
    p.append(B('seam_back', (w, 0.02, h - 0.3), (0, 0.045, 0.3 + (h - 0.3) / 2), m['Seam']))
    plates = [(0.3 + 0.03 + 0.62, 1.24), (0.3 + 1.24 + 0.09 + 0.8, 1.6)]          # (middle height, height)
    for cz, ph in plates:
        p.append(B('plate', (w - 0.1, 0.07, ph), (0, 0.035, cz), m['Panel'], 0.025))
        for sx in (-1, 1):
            for sz in (-1, 1):
                p.append(B('stud', (0.07, 0.03, 0.07), (sx * (w / 2 - 0.19), -0.005, cz + sz * (ph / 2 - 0.14)), m['MetalLight'], rot=(0, math.radians(45), 0)))
    p.append(B('foot', (w, 0.12, 0.3), (0, 0.03, 0.15), m['MetalDark']))
    p.append(B('coping', (w, t + 0.2, 0.25), (0, t / 2, h + 0.125), m['MetalLight'], 0.03))
    return join('DA_Env_WallPanel', p)


def wall_lintel(m):
    """Over a doorway: the wall carries on above the gold frame, with a dark housing for the door's warning lamp."""
    w, t = HF * 2, WALL_T
    hh = WALL_H - DOOR_H
    p = [B('core', (w, t - 0.05, hh), (0, 0.05 + (t - 0.05) / 2, DOOR_H + hh / 2), m['Metal'])]
    p.append(B('lamp_housing', (1.9, 0.1, hh + 0.1), (0, 0.02, DOOR_H + hh / 2 + 0.03), m['MetalDark'], 0.02))
    for s in (-1, 1):
        p.append(B('plate', (1.05, 0.07, hh - 0.08), (s * 1.6, 0.035, DOOR_H + hh / 2), m['Panel'], 0.02))
    p.append(B('soffit', (w, t - 0.05, 0.04), (0, 0.05 + (t - 0.05) / 2, DOOR_H + 0.02), m['MetalDark']))
    p.append(B('coping', (w, t + 0.2, 0.25), (0, t / 2, WALL_H + 0.125), m['MetalLight'], 0.03))
    return join('DA_Env_WallLintel', p)


def kite(t):
    """Plan of the wedge between two blocks of depth t that meet at 135 degrees: point at the origin, opening towards +Y."""
    s, c = math.sin(KITE) * t, math.cos(KITE) * t
    return [(0, 0), (s, c), (0, t / math.cos(KITE)), (-s, c)]


def wall_corner(m):
    p = [slab('wedge', kite(WALL_T), 0, WALL_H, m['Metal'])]
    p.append(slab('wedge_foot', kite(WALL_T + 0.02), 0, 0.3, m['MetalDark']))
    p.append(slab('wedge_coping', kite(WALL_T + 0.12), WALL_H, WALL_H + 0.25, m['MetalLight']))
    p.append(B('post', (0.34, 0.34, WALL_H + 0.34), (0, 0.24, (WALL_H + 0.34) / 2), m['Panel'], 0.04))
    p.append(B('post_cap', (0.44, 0.44, 0.1), (0, 0.24, WALL_H + 0.36), m['MetalLight'], 0.03))
    return join('DA_Env_WallCorner', p)


def kerb(m):
    p = [B('kerb', (1.0, 0.6, 0.2), (0, 0.3, 0.1), m['MetalDark'])]
    p.append(B('kerb_top', (1.0, 0.5, 0.05), (0, 0.3, 0.215), m['Metal']))
    return join('DA_Env_Kerb', p)


def kerb_corner(m):
    p = [slab('wedge', kite(0.6), 0, 0.2, m['MetalDark']), slab('wedge_top', kite(0.55), 0.19, 0.24, m['Metal'])]
    return join('DA_Env_KerbCorner', p)


def back_panel(m):
    """The dark purple wall behind the banks of monitors."""
    w = 1.6
    p = [B('panel', (w, 0.44, WALL_H), (0, 0.28, WALL_H / 2), m['Back'])]
    for s in (-1, 1):
        p.append(B('pilaster', (0.16, 0.5, WALL_H), (s * (w / 2 - 0.08), 0.25, WALL_H / 2), m['BackTrim']))
    p.append(B('cap', (w, 0.56, 0.12), (0, 0.25, WALL_H + 0.06), m['MetalDark']))
    return join('DA_Env_BackPanel', p)


# ---------------------------------------------------------------- audience stands
def rail(p, a, b, m, r=0.035):
    p.append(limb('rail', a, b, r, m['Gold'], verts=5))


def stand(m, name, cols, rows, stairs):
    """Stepped tiers for the game's seats: one tier per row, 1.1 deep, each 0.55 above the last, the first 3.5 up
    (just over the wall in front of it). Gold-lit stairs at each end of the long stands and gold railings, as on sheet 09."""
    w = cols * PITCH + 0.4
    p = []
    for r in range(rows):
        top, yc = TIER_Y0 + r * RISE, r * GOING
        p.append(B('tier', (w, 1.12, top), (0, yc, top / 2), m['Tier']))
        p.append(B('carpet', (w - 0.08, 1.0, 0.02), (0, yc + 0.05, top + 0.01), m['TierTop']))
        p.append(B('nosing', (w, 0.07, 0.07), (0, yc - 0.545, top - 0.02), m['Nosing']))
    last_top, back_y = TIER_Y0 + (rows - 1) * RISE, (rows - 1) * GOING + 0.66
    p.append(B('back_wall', (w, 0.2, last_top + 1.1), (0, back_y, (last_top + 1.1) / 2), m['Tier']))
    p.append(B('back_cap', (w + 0.1, 0.3, 0.1), (0, back_y, last_top + 1.15), m['GoldDark']))
    # front railing: posts and two rails
    fy, fz = -0.64, TIER_Y0
    n = max(2, round(w / 1.9))
    for i in range(n + 1):
        x = -w / 2 + w * i / n
        p.append(B('post', (0.07, 0.07, 0.95), (x, fy, fz + 0.475 - 0.1), m['Gold']))
    rail(p, (-w / 2, fy, fz + 0.86), (w / 2, fy, fz + 0.86), m)
    rail(p, (-w / 2, fy, fz + 0.42), (w / 2, fy, fz + 0.42), m, 0.025)
    if stairs:
        sw = 1.0
        for s in (-1, 1):
            x0 = s * (w / 2 + sw / 2 + 0.03)
            for r in range(rows):
                top, yc = TIER_Y0 + r * RISE, r * GOING
                p.append(B('stair', (sw, 1.12, top), (x0, yc, top / 2), m['Tier']))
                p.append(B('tread', (sw - 0.06, 0.5, 0.04), (x0, yc - 0.29, top + 0.02), m['Step']))
                p.append(B('stair_up', (sw, 0.56, RISE / 2), (x0, yc + 0.28, top + RISE / 4), m['Tier']))
                p.append(B('tread', (sw - 0.06, 0.5, 0.04), (x0, yc + 0.27, top + RISE / 2 + 0.02), m['Step']))
            # the outer string and a sloping gold handrail
            ox = x0 + s * (sw / 2 + 0.04)
            y_a, y_b = -0.56, (rows - 1) * GOING + 0.56
            slope = RISE / GOING
            z_a, z_b = TIER_Y0 + 0.1, TIER_Y0 + 0.1 + (y_b - y_a) * slope
            for k in range(rows + 1):
                y = y_a + (y_b - y_a) * k / rows
                z = z_a + (z_b - z_a) * k / rows
                p.append(B('stair_post', (0.07, 0.07, 0.9), (ox, y, z + 0.4), m['Gold']))
            rail(p, (ox, y_a, z_a + 0.82), (ox, y_b, z_b + 0.82), m)
            rail(p, (ox, y_a, z_a + 0.42), (ox, y_b, z_b + 0.42), m, 0.025)
            p.append(B('stair_side', (0.08, y_b - y_a, 0.5), (ox, (y_a + y_b) / 2, (z_a + z_b) / 2 - 0.2), m['Tier'], rot=(math.atan(slope), 0, 0)))
    return join(name, p)


# ---------------------------------------------------------------- curtain, marquee
def curtain(m):
    """Glitter strands, purple with every fourth one gold (sheet 09). Each strand is a shallow fold of five flat
    faces, dark at its edges and bright down the middle, with sequins on it. Drawn unlit by the game."""
    width, height, n = 26.0, 7.5, 44
    sw = width / n
    prof = [(0.0, 0.0), (0.18, -0.07), (0.38, -0.12), (0.62, -0.12), (0.82, -0.07), (1.0, 0.0)]     # (across, towards the studio)
    levels = [0.0, height * 0.65, height]
    purple, gold = [m['CurtP0'], m['CurtP1'], m['CurtP2']], [m['CurtG0'], m['CurtG1'], m['CurtG2']]
    materials = purple + gold + [m['Sequin']]
    shade = [0, 1, 2, 1, 0]
    verts, faces, index = [], [], []
    for i in range(n):
        x0 = -width / 2 + i * sw
        base = len(verts)
        for z in levels:
            for u, y in prof:
                verts.append((x0 + u * sw, y, z))
        k = len(prof)
        for lv in range(len(levels) - 1):
            for j in range(k - 1):
                a = base + lv * k + j
                faces.append([a, a + 1, a + 1 + k, a + k])
                index.append(shade[j] + (3 if i % 4 == 1 else 0))
    # sequins: small bright squares lying on the strands, scattered by a fixed sequence
    seed = 13
    def rnd():
        nonlocal seed
        seed = (seed * 1103515245 + 12345) % 2147483648
        return seed / 2147483648
    for _ in range(300):
        x, z = -width / 2 + rnd() * width, 0.3 + rnd() * (height - 0.6)
        u = ((x + width / 2) / sw) % 1.0
        y = -0.125 if 0.3 < u < 0.7 else -0.08
        a, h = 0.035 + rnd() * 0.02, 0.05 + rnd() * 0.03
        base = len(verts)
        verts += [(x - a, y - 0.012, z - h), (x + a, y - 0.012, z - h), (x + a, y - 0.012, z + h), (x - a, y - 0.012, z + h)]
        faces.append([base, base + 1, base + 2, base + 3])
        index.append(6)
    return multi('DA_Env_Curtain', verts, faces, materials, index)


def stadium(hw, r, seg=10):
    """Outline (x, z) of a bar with round ends, anticlockwise seen from the front."""
    pts = []
    for i in range(seg + 1):
        a = -math.pi / 2 + math.pi * i / seg
        pts.append((hw + math.cos(a) * r, math.sin(a) * r))
    for i in range(seg + 1):
        a = math.pi / 2 + math.pi * i / seg
        pts.append((-hw + math.cos(a) * r, math.sin(a) * r))
    return pts


def ring(name, outer, inner, y0, y1, mat):
    """A raised border between two outlines, from the plane y0 (front) back to y1."""
    n = len(outer)
    verts = [(x, y0, z) for x, z in outer] + [(x, y0, z) for x, z in inner] + [(x, y1, z) for x, z in outer] + [(x, y1, z) for x, z in inner]
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces.append([i, j, j + n, i + n])                       # front
        faces.append([i + 2 * n, j + 2 * n, j, i])               # outer wall
        faces.append([i + n, j + n, j + 3 * n, i + 3 * n])       # inner wall
    return smooth(_mesh_object(name, verts, faces, mat), 40)


def marquee(m):
    """The STUDIO 13 sign: a dark purple bar with round ends inside a gold rim that carries the bulbs (sheet 09).
    The game's lettering picture sits just in front of the face; its bulbs sit on the rim."""
    hw, r = 4.5, 1.4
    p = [prism('body', stadium(hw, r + 0.15), 0.42, (0, 0.21, 0), m['SignFace'], side_mat=m['GoldDark'])]
    p.append(ring('rim', stadium(hw, r + 0.15), stadium(hw, r - 0.15), -0.08, 0.0, m['Gold']))
    for s in (-1, 1):                                  # hung from the lighting truss
        p.append(B('hanger', (0.1, 0.1, 1.2), (s * 3.2, 0.2, 2.0), m['TrussLight']))
    return join_keep('DA_Env_Marquee', p)


# ---------------------------------------------------------------- lighting rig
def truss(m):
    """One section of box truss: four chords and a zigzag of braces on the two faces the audience sees."""
    length, q = 2.6, 0.21
    p = []
    for sy in (-1, 1):
        for sz in (-1, 1):
            p.append(B('chord', (length, 0.06, 0.06), (0, sy * q, sz * q), m['Truss'] if sy > 0 else m['TrussLight']))
    bays = 4
    for i in range(bays):
        xa, xb = -length / 2 + length * i / bays, -length / 2 + length * (i + 1) / bays
        up = i % 2 == 0
        p.append(limb('brace_front', (xa, -q, -q if up else q), (xb, -q, q if up else -q), 0.022, m['TrussLight'], verts=4))
        p.append(limb('brace_under', (xa, -q if up else q, -q), (xb, q if up else -q, -q), 0.022, m['Truss'], verts=4))
    for x in (-length / 2, length / 2):
        for sz in (-1, 1):
            p.append(B('end_bar', (0.05, q * 2, 0.05), (x, 0, sz * q), m['Truss']))
    return join_keep('DA_Env_Truss', p)


def spotlight(m):
    """A stage lamp: clamp, yoke and a black can tilted forward and down."""
    p = [B('clamp', (0.12, 0.12, 0.16), (0, 0, -0.08), m['TrussLight'])]
    p.append(B('yoke_top', (0.52, 0.06, 0.05), (0, 0, -0.18), m['Truss']))
    for s in (-1, 1):
        p.append(B('yoke_arm', (0.04, 0.07, 0.34), (s * 0.25, 0, -0.35), m['Truss']))
    back, front = (0, 0.14, -0.36), (0, -0.30, -0.66)
    p.append(limb('can', back, front, 0.2, m['Lamp'], verts=8))
    lens_a = tuple(f + (f - b) * 0.02 for f, b in zip(front, back))
    lens_b = tuple(f + (f - b) * 0.06 for f, b in zip(front, back))
    p.append(limb('lens', lens_a, lens_b, 0.17, m['LampGlass'], verts=8))
    cap_b = tuple(b + (b - f) * 0.14 for f, b in zip(front, back))
    p.append(limb('cap', back, cap_b, 0.13, m['Truss'], verts=6))
    return join_keep('DA_Env_Spotlight', p)


def audience(m, name, cheering):
    """The crowd along the front of the gameplay mock-up: dark head-and-shoulders shapes, some with their arms up."""
    p = [rbox('body', (0.92, 0.5, 1.3), (0, 0, 0.65), m['CrowdDark'], bevel=0.14, segments=1, taper=0.82)]
    p.append(ellipsoid('head', (0.36, 0.36, 0.4), (0, 0, 1.56), m['Crowd'], segments=8, rings=6))
    if cheering:
        for s in (-1, 1):
            p.append(limb('arm', (s * 0.4, 0, 1.15), (s * 0.62, 0, 1.95), 0.11, m['CrowdDark'], verts=5))
            p.append(ellipsoid('hand', (0.13, 0.1, 0.16), (s * 0.64, 0, 2.05), m['Crowd'], segments=6, rings=4))
    return join(name, p)


def main():
    reset_scene()
    m = mats()
    pieces = [wall_panel(m), wall_lintel(m), wall_corner(m), kerb(m), kerb_corner(m), back_panel(m),
              stand(m, 'DA_Env_StandSide', 10, 6, True), stand(m, 'DA_Env_StandCorner', 8, 4, False),
              curtain(m), marquee(m), truss(m), spotlight(m),
              audience(m, 'DA_Env_AudienceA', False), audience(m, 'DA_Env_AudienceB', True)]
    save_and_export('env_shell', pieces)
    print('DEAD AIR studio shell:', {o.name: triangle_count(o) for o in pieces})
    if RENDER:
        # two contact pictures (after the export, so the GLB keeps every origin at zero)
        spots = {'DA_Env_WallPanel': (-9, 0, 0), 'DA_Env_WallLintel': (-5.6, 0, 0), 'DA_Env_WallCorner': (-2.2, 0, 0), 'DA_Env_BackPanel': (0, 0, 0),
                 'DA_Env_Kerb': (2, 0, 0), 'DA_Env_KerbCorner': (3.6, 0, 0), 'DA_Env_Truss': (6.6, 0, 1.4), 'DA_Env_Spotlight': (6.6, 0, 1.16),
                 'DA_Env_Marquee': (-1, -6, 1.7), 'DA_Env_AudienceA': (9.4, 0, 0), 'DA_Env_AudienceB': (10.8, 0, 0)}
        far = {'DA_Env_StandSide': (-6, 200, -3.4), 'DA_Env_StandCorner': (7.5, 200, -3.4), 'DA_Env_Curtain': (0, 800, 0)}
        for o in pieces:
            o.location = spots.get(o.name) or far[o.name]
        rig = check_renders('env_shell', [('kit', -20, 24)], (0, -2, 2.2), 21, size=(1500, 760), distance=40)
        check_renders('env_shell', [('stands', -24, 30)], (0.5, 202, 0.6), 30, size=(1500, 760), distance=40, reuse=rig)
        for o in pieces:
            if o.name == 'DA_Env_Curtain':
                o.location = (0, 0, 0)
            else:
                o.location = (0, 500, 0)
        check_renders('env_shell', [('curtain', 0, 4)], (0, 0, 3.75), 27, size=(1500, 520), distance=40, reuse=rig)


main()
