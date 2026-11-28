"""DEAD AIR: the Rating Rifle, the Spotlight Launcher and the Buzzsaw Cannon.

    python tools/blender/wpn_studio13.py [--render]       (needs: pip install bpy)

Design source: approved sheet 08 (weapons and pick-ups). Its side views set what each weapon is:
shape, parts and colours. Sheet 16 of the V2 pack redraws the three with different details (a "13"
plate on the rifle and launcher, carry handles, another scope), so it is used only for what sheet 08
cannot show: how wide each part is, seen from the top, front and back. Nothing is redesigned.

Output:  assets/blender/wpn_studio13.blend, assets/models/weapons.glb
             DA_Wpn_Rifle, DA_Wpn_Launcher, DA_Wpn_Buzzsaw
         assets/blender/renders/wpn_<name>_<view>.png   check renders (--render)

Same conventions as the Showgun: each weapon points along -Y, top up, and its origin is where the
hand holds it (the top of the grip, on the barrel's centre line).
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from da_common import (_mesh_object, apply_transform, check_renders, cyl, ellipsoid, join, material,  # noqa: E402
                       point_along, rbox, reset_scene, save_and_export, smooth, text_solid, triangle_count)

RENDER = '--render' in sys.argv


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def mats():
    def mat(name, colour, roughness=0.35, emission=0.0):
        return material('SG_' + name, hexrgb(colour), roughness=roughness, emission=emission)   # shared with the Showgun
    return dict(
        purple=mat('Purple', 'A21FD3'), deep=mat('PurpleDeep', '7412A8'), yellow=mat('Yellow', 'F5B915'),
        dark=mat('Dark', '3B3542', 0.45), blue=mat('Blue', '2F62E8'), white=mat('White', 'FFFFFF', 0.3),
        bore=mat('Bore', '120C16', 0.6), cyan=mat('Cyan', '35E0F0', 0.3, 2.0), green=mat('Green', '6CFF6A', 0.3, 2.0),
        screen=mat('Screen', '10222E', 0.3), lamp=mat('Lamp', 'FFE9A0', 0.2, 4.0), lamp_core=mat('LampCore', 'FFFFFF', 0.2, 4.0),
        saw=mat('Saw', 'D9A8FF', 0.25, 1.5), saw_edge=mat('SawEdge', 'FF4FD8', 0.25, 3.0), steel=mat('Steel', '8A8798', 0.3),
    )


def P(name, w, length, h, f, z, mat, bevel=0.012, rake=0.0, x=0.0):
    """A block: w wide, `length` along the gun, h tall, centred f towards the muzzle and z up. rake tips it (degrees)."""
    return rbox(name, (w, length, h), (x, -f, z), mat, bevel=bevel, segments=1, rotation=(math.radians(rake), 0, 0))


def T(name, r, f0, f1, z, mat, verts=12, r2=None, x=0.0):
    """A tube along the gun from f0 to f1 (r2 = radius at f1 for a cone)."""
    o = cyl(name, r, 1.0, (0, 0, 0), mat, verts=verts, radius2=r2)
    for v in o.data.vertices:
        v.co.z *= abs(f1 - f0)
    return point_along(o, (x, -f0, z), (x, -f1, z))


def plate(name, outline, x, thickness, mat):
    """A flat shape on the side of the gun. outline is (f, z) points; it lies in the plane x."""
    n, h = len(outline), thickness / 2
    verts = [(x - h, -f, z) for f, z in outline] + [(x + h, -f, z) for f, z in outline]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [[i, i + n, (i + 1) % n + n, (i + 1) % n] for i in range(n)]
    o = _mesh_object(name, verts, faces, mat)
    for p in o.data.polygons:
        p.use_smooth = False
    return o


def slashes(parts, f, z, half_w, mat, count=3, size=0.09, lean=0.035):
    """The white slanted marks on the purple panels of sheet 08."""
    for side in (-1, 1):
        for i in range(count):
            f0 = f + i * 0.045
            parts.append(plate('slash', [(f0, z - size / 2), (f0 + 0.022, z - size / 2), (f0 + 0.022 + lean, z + size / 2), (f0 + lean, z + size / 2)], side * half_w, 0.008, mat))


def hazard(parts, f0, f1, z0, z1, half_w, mat, step=0.07):
    """Dark slanted stripes on a yellow part, both sides."""
    h = z1 - z0
    for side in (-1, 1):
        f = f0
        while f + step * 0.5 + h * 0.6 <= f1 + 1e-6:
            parts.append(plate('hazard_stripe', [(f, z0), (f + step * 0.5, z0), (f + step * 0.5 + h * 0.6, z1), (f + h * 0.6, z1)], side * half_w, 0.008, mat))
            f += step


def grip(parts, m, f=0.0, body='dark', strap='yellow'):
    """Raked pistol grip with a trigger and guard, as on all four weapons of sheet 08."""
    parts.append(P('grip_back', 0.068, 0.05, 0.22, f - 0.06, -0.142, m[strap], rake=22))
    parts.append(P('grip_front', 0.06, 0.065, 0.22, f - 0.005, -0.142, m[body], rake=22))
    parts.append(P('grip_cap', 0.06, 0.11, 0.03, f - 0.07, -0.25, m['dark'], bevel=0.008, rake=22))
    parts.append(P('guard_bottom', 0.03, 0.15, 0.02, f + 0.1, -0.122, m['dark'], bevel=0))
    parts.append(P('guard_front', 0.03, 0.02, 0.075, f + 0.165, -0.088, m['dark'], bevel=0))
    parts.append(P('trigger', 0.02, 0.02, 0.05, f + 0.09, -0.076, m['yellow'], bevel=0))


def lettering(word, height, f, z, side, half_w, mat):
    t = text_solid('lettering', word, height, 0.012, (0, 0, 0), mat, bold=0.018, widen=1.12, res=1)
    for v in t.data.vertices:
        v.co.x += v.co.z * 0.22
    t.rotation_euler = (0, 0, math.radians(90) * side)
    t.location = (side * half_w, -f, z)
    return apply_transform(t)


# ---------------------------------------------------------------- Rating Rifle
def rifle(m):
    p = []
    # skeleton stock: dark frame, yellow butt plate
    p.append(P('stock_top', 0.055, 0.25, 0.05, -0.165, 0.0, m['dark']))
    p.append(P('stock_butt', 0.07, 0.045, 0.25, -0.285, -0.085, m['yellow']))
    p.append(P('stock_butt_pad', 0.06, 0.02, 0.22, -0.31, -0.085, m['dark'], bevel=0.006))
    p.append(P('stock_strut', 0.045, 0.27, 0.04, -0.165, -0.14, m['dark'], rake=-22))
    # receiver with its gold badge
    p.append(P('receiver', 0.115, 0.36, 0.13, 0.11, 0.015, m['purple'], bevel=0.02))
    p.append(P('receiver_top', 0.08, 0.3, 0.035, 0.12, 0.09, m['deep'], bevel=0.008))
    for side in (-1, 1):
        p.append(plate('badge', [(-0.04, -0.015), (0.04, -0.015), (0.055, 0.05), (-0.025, 0.05)], side * 0.059, 0.008, m['yellow']))
    # blue sighting tube on two mounts
    p.append(T('scope', 0.032, 0.0, 0.3, 0.155, m['blue'], verts=10))
    p.append(T('scope_front', 0.038, 0.27, 0.33, 0.155, m['deep'], verts=10))
    p.append(T('scope_back', 0.036, -0.02, 0.02, 0.155, m['purple'], verts=10))
    for f in (0.05, 0.24):
        p.append(P('scope_mount', 0.04, 0.04, 0.05, f, 0.12, m['purple'], bevel=0.006))
    # the ratings display hanging under the middle: the rifle's magazine
    p.append(P('display', 0.14, 0.24, 0.22, 0.3, -0.1, m['dark'], bevel=0.02))
    for side in (-1, 1):
        p.append(plate('display_screen', [(0.2, -0.185), (0.4, -0.185), (0.4, -0.02), (0.2, -0.02)], side * 0.071, 0.006, m['screen']))
        for i in range(6):
            f0, top = 0.215 + i * 0.03, -0.14 + i * 0.019 + (0.012 if i % 2 else 0)
            p.append(plate('display_bar', [(f0, -0.172), (f0 + 0.02, -0.172), (f0 + 0.02, top), (f0, top)], side * 0.075, 0.006, m['cyan'] if i < 4 else m['green']))
    # front body with white slashes, ribbed fore-end, barrel and muzzle
    p.append(P('front_body', 0.115, 0.24, 0.125, 0.5, 0.025, m['purple'], bevel=0.02))
    slashes(p, 0.44, 0.03, 0.059, m['white'])
    p.append(P('fore_end', 0.08, 0.2, 0.06, 0.52, -0.065, m['dark']))
    for i in range(4):
        p.append(P('fore_rib', 0.09, 0.02, 0.07, 0.45 + i * 0.045, -0.065, m['dark'], bevel=0.004))
    p.append(T('barrel', 0.033, 0.6, 0.82, 0.02, m['dark'], verts=10))
    p.append(T('muzzle', 0.047, 0.76, 0.86, 0.02, m['dark'], verts=10))
    p.append(T('bore', 0.03, 0.855, 0.865, 0.02, m['bore'], verts=8))
    grip(p, m)
    return join('DA_Wpn_Rifle', p)


# ---------------------------------------------------------------- Spotlight Launcher
def launcher(m):
    p = []
    # short stock: dark, blue heel, yellow top
    p.append(P('stock', 0.08, 0.2, 0.13, -0.13, -0.02, m['dark'], bevel=0.02))
    p.append(P('stock_heel', 0.085, 0.05, 0.15, -0.235, -0.02, m['blue'], bevel=0.015))
    p.append(P('stock_top', 0.07, 0.22, 0.04, -0.1, 0.06, m['yellow'], bevel=0.01))
    # body: purple with white slashes, a rail along the top
    p.append(P('body', 0.15, 0.46, 0.17, 0.24, 0.0, m['purple'], bevel=0.025))
    p.append(P('body_top', 0.09, 0.3, 0.04, 0.2, 0.105, m['deep'], bevel=0.01))
    p.append(P('rail', 0.05, 0.22, 0.03, 0.13, 0.14, m['purple'], bevel=0.008))
    p.append(P('rail_cap', 0.055, 0.06, 0.04, 0.0, 0.135, m['yellow'], bevel=0.008))
    slashes(p, 0.2, 0.01, 0.076, m['white'], count=3, size=0.08)
    # the lamp: yellow hazard collar, dark flared barrel, purple rim, glowing lens
    p.append(T('collar', 0.125, 0.46, 0.56, 0.0, m['yellow'], verts=16))
    hz = []
    hazard(hz, 0.46, 0.56, -0.04, 0.04, 0.127, m['dark'], step=0.05)
    p += hz
    p.append(T('barrel', 0.13, 0.55, 0.76, 0.0, m['dark'], verts=16, r2=0.185))
    p.append(T('rim', 0.2, 0.74, 0.8, 0.0, m['purple'], verts=18))
    p.append(ellipsoid('lens', (0.175, 0.05, 0.175), (0, -0.8, 0), m['lamp'], segments=16, rings=6))
    p.append(ellipsoid('lens_core', (0.09, 0.03, 0.09), (0, -0.835, 0), m['lamp_core'], segments=10, rings=4))
    # hazard-striped rail underneath, in front of the grip
    p.append(P('under_rail', 0.085, 0.36, 0.05, 0.36, -0.125, m['yellow'], bevel=0.008))
    hazard(p, 0.2, 0.54, -0.146, -0.104, 0.044, m['dark'], step=0.075)
    p.append(P('fore_grip', 0.06, 0.07, 0.1, 0.25, -0.19, m['purple'], bevel=0.015, rake=10))
    grip(p, m, body='purple')
    return join('DA_Wpn_Launcher', p)


# ---------------------------------------------------------------- Buzzsaw Cannon
def saw_outline(cf, cz, r_out, r_in, teeth):
    pts = []
    for k in range(teeth):
        a0 = k * math.tau / teeth
        a1 = a0 + math.tau / teeth * 0.72
        pts.append((cf + math.cos(a0) * r_in, cz + math.sin(a0) * r_in))
        pts.append((cf + math.cos(a1) * r_out, cz + math.sin(a1) * r_out))
    return pts


def buzzsaw(m):
    p = []
    # back: yellow rear, dark cap, as on the Showgun
    p.append(P('back_cap', 0.1, 0.07, 0.11, -0.03, 0.0, m['dark'], bevel=0.02))
    p.append(P('back_knob', 0.05, 0.04, 0.05, -0.08, 0.01, m['purple'], bevel=0.012))
    # body and the yellow rail along the top
    p.append(P('body', 0.15, 0.5, 0.17, 0.25, 0.0, m['purple'], bevel=0.025))
    p.append(P('top_rail', 0.06, 0.34, 0.03, 0.2, 0.125, m['yellow'], bevel=0.008))
    for f in (0.06, 0.34):
        p.append(P('rail_post', 0.045, 0.04, 0.05, f, 0.1, m['yellow'], bevel=0.006))
    p.append(P('top_block', 0.09, 0.14, 0.05, 0.42, 0.1, m['deep'], bevel=0.01))
    for side in (-1, 1):
        p.append(plate('badge', [(0.0, 0.0), (0.07, 0.0), (0.085, 0.055), (0.015, 0.055)], side * 0.077, 0.008, m['yellow']))
        # the DEAD AIR plate low on the side
        p.append(plate('name_plate', [(0.12, -0.1), (0.42, -0.1), (0.42, -0.005), (0.12, -0.005)], side * 0.077, 0.01, m['deep']))
        p.append(lettering('DEAD AIR', 0.045, 0.27, -0.052, side, 0.084, m['white']))
    # dark magazine box under the body
    p.append(P('magazine', 0.1, 0.16, 0.12, 0.3, -0.13, m['dark'], bevel=0.015))
    p.append(P('magazine_foot', 0.11, 0.17, 0.03, 0.3, -0.19, m['dark'], bevel=0.006))
    # hazard-striped arm out to the hub, and the saw
    hub_f = 0.72
    p.append(P('arm', 0.07, 0.28, 0.07, 0.6, -0.01, m['yellow'], bevel=0.01))
    hazard(p, 0.47, 0.72, -0.045, 0.025, 0.037, m['dark'], step=0.06)
    p.append(T('nose', 0.085, 0.48, 0.54, 0.0, m['dark'], verts=12))
    disc = plate('saw_disc', saw_outline(hub_f, -0.01, 0.225, 0.185, 18), 0.0, 0.016, m['saw'])
    p.append(disc)
    p.append(plate('saw_edge', saw_outline(hub_f, -0.01, 0.245, 0.2, 18), 0.0, 0.006, m['saw_edge']))
    hub = cyl('saw_hub', 0.06, 0.1, (0, -hub_f, -0.01), m['dark'], axis='X', verts=12)
    p.append(hub)
    p.append(cyl('saw_bolt', 0.025, 0.12, (0, -hub_f, -0.01), m['steel'], axis='X', verts=8))
    grip(p, m)
    return join('DA_Wpn_Buzzsaw', p)


def main():
    reset_scene()
    m = mats()
    guns = [rifle(m), launcher(m), buzzsaw(m)]
    save_and_export('wpn_studio13', guns)
    os.replace(os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'models', 'wpn_studio13.glb'),
               os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'models', 'weapons.glb'))
    print('DEAD AIR weapons:', {g.name: triangle_count(g) for g in guns})
    if RENDER:
        cam = None
        for g in guns:
            for o in guns:
                o.hide_render = o is not g
            name = 'wpn_' + g.name.split('_')[-1].lower()
            views = [('side', -90), ('other_side', 90), ('front', 0), ('top', -90, 89.9), ('threequarter', -52, 22)]
            cam = check_renders(name, views, (0, -0.3, -0.04), 1.45, size=(900, 460), reuse=cam)


main()
