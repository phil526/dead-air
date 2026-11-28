"""DEAD AIR: the five staff of Studio 13 (Stagehand, Runner, Cameraman, Bouncer, Hot Potato).

    python tools/blender/char_staff.py [--render]        (needs: pip install bpy)
    blender --background --python tools/blender/char_staff.py

Design source: approved sheet 04 (enemy line-up). It sets the toy proportions (big heads, short
legs, chunky hands), the faces and the colours. Sheets 14 and 15 of the V2 pack are supplementary:
they draw the same staff as realistic adults, so they are used only for what sheet 04 cannot show
(backs, sides, the big 13 on the jackets, belts, the TV camera from behind). Nothing is redesigned.

Output:  assets/blender/char_staff.blend   editable source: one collection per character, each with
                                           its rig (DA_Rig_<Name>), its skinned mesh and a `walk` action
         assets/models/enemies.glb         what the game loads: for each character two meshes,
                                           DA_Enemy_<Name>_A and _B, the two ends of the walk cycle
         assets/blender/renders/staff_<name>_<view>.png   check renders (--render)

Why two baked poses and not a skeleton in the game: up to 64 staff are on the floor at once and are
drawn with instancing, which a skinned mesh cannot use. The rig and the walk stay in the .blend.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(__file__))
from da_common import (BLEND_DIR, MODEL_DIR, ROOT, apply_transform, check_renders, cyl, ellipsoid, gem, join, limb,  # noqa: E402
                       material, point_along, prism, rbox, reset_scene, skin, star_outline, text_solid, triangle_count)

RENDER = '--render' in sys.argv


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


# Sheet 04's palette strip (staff red, accent, hazard, trim, shadow, detail) plus the other colours
# painted on its figures.
COLOURS = dict(
    Red='E83D3D', White='FFFFFF', Cream='FFF3D6', Hazard='FFD34D', Accent='FF8A00', Detail='1A1A1A',
    Trouser='26222E', Boot='2A2433', Grey='8A8798', GreyDark='4A4756', Metal='3A3842', Gold='F2B632',
    SkinTan='C98B5E', Skin='F2B48C', Hair='6B4226', Board='B5793A', Tux='241F2E', Lapel='39324A',
    Fuse='B98A5A', Mouth='4A1220', Tongue='E8607A', Black='17151C',
)


def mats():
    m = {k: material('Staff_' + k, hexrgb(v), roughness=0.3 if k in ('Boot', 'Tux', 'Black') else 0.45) for k, v in COLOURS.items()}
    m['Lens'] = material('Staff_Lens', hexrgb('FF3B2A'), roughness=0.2, emission=3.0)
    m['Spark'] = material('Staff_Spark', hexrgb('FFE14A'), roughness=0.3, emission=3.0)
    return m


# low-polygon parts: these figures are small on screen and there are dozens of them
def B(name, size, loc, mat, bevel=0.03, rot=(0, 0, 0), taper=1.0, seg=1):
    return rbox(name, size, loc, mat, bevel=bevel, segments=seg, rotation=rot, taper=taper)


def E(name, radii, loc, mat, seg=10, rings=6):
    return ellipsoid(name, radii, loc, mat, segments=seg, rings=rings)


def C(name, r, depth, loc, mat, axis='Z', verts=8, r2=None):
    return cyl(name, r, depth, loc, mat, axis=axis, verts=verts, radius2=r2)


def L(name, p0, p1, r, mat, verts=8, extra=0.0):
    return limb(name, p0, p1, r, mat, verts=verts, extra=extra)


def turned(obj, degrees):
    """Turn a finished part about the upright axis through the origin."""
    for v in obj.data.vertices:
        v.co = Matrix.Rotation(math.radians(degrees), 3, 'Z') @ v.co
    return obj


def moved(obj, offset):
    for v in obj.data.vertices:
        v.co += Vector(offset)
    return obj


class Figure:
    """Parts bound to a simple toy skeleton: root, hips, chest, head, one bone per arm and leg."""

    def __init__(self, name, hip_z, hip_x, shoulder, neck_z, top):
        self.name, self.parts = name, []
        sx, sz = shoulder
        self.bones = [
            ('root', (0, 0, 0), (0, 0, 0.25), None),
            ('hips', (0, 0, hip_z), (0, 0, hip_z + 0.12), 'root'),
            ('chest', (0, 0, hip_z + 0.12), (0, 0, neck_z), 'hips'),
            ('head', (0, 0, neck_z), (0, 0, top), 'chest'),
            ('arm.L', (sx, 0, sz), (sx + 0.06, 0, sz - 0.4), 'chest'),
            ('arm.R', (-sx, 0, sz), (-sx - 0.06, 0, sz - 0.4), 'chest'),
            ('leg.L', (hip_x, 0, hip_z), (hip_x, 0, 0.05), 'hips'),
            ('leg.R', (-hip_x, 0, hip_z), (-hip_x, 0, 0.05), 'hips'),
        ]

    def add(self, obj, bone):
        self.parts.append(skin(obj, bone))
        return obj

    def build(self, collection):
        bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
        rig = bpy.context.active_object
        rig.name = 'DA_Rig_' + self.name
        rig.data.name = rig.name + '_data'
        eb = rig.data.edit_bones
        for b in list(eb):
            eb.remove(b)
        for name, head, tail, parent in self.bones:
            b = eb.new(name)
            b.head, b.tail, b.roll = head, tail, 0
            if parent:
                b.parent = eb[parent]
        bpy.ops.object.mode_set(mode='OBJECT')
        for pb in rig.pose.bones:
            pb.rotation_mode = 'QUATERNION'
        if os.environ.get('DA_COUNT'):
            tally = {}
            for o in self.parts:
                tally[o.name.split('.')[0]] = tally.get(o.name.split('.')[0], 0) + triangle_count(o)
            print(self.name, sorted(tally.items(), key=lambda kv: -kv[1])[:12])
        body = join('DA_Char_' + self.name, self.parts)
        body.parent = rig
        mod = body.modifiers.new('Armature', 'ARMATURE')
        mod.object = rig
        for o in (rig, body):
            for c in list(o.users_collection):
                c.objects.unlink(o)
            collection.objects.link(o)
        self.rig, self.body = rig, body
        return rig, body


def world_rot(rig, bone, *turns):
    """Pose rotation from turns about the rig's own axes. X: positive swings a hanging limb back."""
    rest = rig.data.bones[bone].matrix_local.to_3x3()
    r = Matrix.Identity(3)
    for axis, deg in turns:
        r = Matrix.Rotation(math.radians(deg), 3, axis) @ r
    return (rest.inverted() @ r @ rest).to_quaternion()


def walk_pose(rig, s, leg=30, arm_l=26, arm_r=26, twist=7, lean=4):
    """One end of the walk: s = +1 left leg forward, s = -1 right leg forward."""
    R = lambda bone, *turns: world_rot(rig, bone, *turns)  # noqa: E731
    return {
        'hips': R('hips', ('Z', twist * 0.5 * s)),
        'chest': R('chest', ('X', lean), ('Z', -twist * s)),
        'head': R('head', ('X', -lean * 0.6), ('Z', twist * 0.5 * s)),
        'leg.L': R('leg.L', ('X', -leg * s)), 'leg.R': R('leg.R', ('X', leg * s)),
        'arm.L': R('arm.L', ('X', arm_l * s)), 'arm.R': R('arm.R', ('X', -arm_r * s)),
    }


def set_pose(rig, pose):
    for pb in rig.pose.bones:
        pb.rotation_quaternion = pose.get(pb.name, Quaternion())
    bpy.context.view_layer.update()


def walk_action(rig, name, a, b):
    """The walk cycle as an action in the .blend: A, B, back to A over 16 frames."""
    ad = rig.animation_data_create()
    action = bpy.data.actions.new(name + '_walk')
    action.use_fake_user = True
    ad.action = action
    for frame, pose in ((0, a), (8, b), (16, a)):
        for pb in rig.pose.bones:
            pb.rotation_quaternion = pose.get(pb.name, Quaternion())
            pb.keyframe_insert('rotation_quaternion', frame=frame)
    ad.action = None
    set_pose(rig, {})


def bake(body, rig, pose, name, collection):
    """The posed figure as a plain mesh (what the game draws with instancing)."""
    set_pose(rig, pose)
    dg = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(body.evaluated_get(dg), depsgraph=dg)
    mesh.name = name + '_mesh'
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    set_pose(rig, {})
    return obj


# ---------------------------------------------------------------- shared pieces
def angry_face(f, m, y, z, gap=0.13, size=1.0, x=0.0):
    """Sheet 04's face: two dark eyes under slanted brows."""
    for s in (1, -1):
        f.add(B('eye', (0.075 * size, 0.04, 0.1 * size), (x + s * gap, y, z), m['Black'], bevel=0), 'head')
        f.add(B('brow', (0.17 * size, 0.045, 0.05 * size), (x + s * gap, y - 0.008, z + 0.085 * size), m['Black'], bevel=0, rot=(0, math.radians(22 * s), 0)), 'head')


def number13(f, m, height, y, z, x=0.0, back=False, bone='chest', mat='White'):
    f.add(text_solid('number_13', '13', height, 0.02, (x, y, z), m[mat], bold=0.012, widen=1.05, back=back, res=1), bone)


def crew(f, m, x0=0.0, held_arm=None, pouch='Trouser'):
    """The red-jacketed crew body shared by the Stagehand and the Cameraman (sheet 04).
    held_arm ('L' or 'R') is the arm that is busy holding a prop: it is left for the caller."""
    a = f.add
    for s in (1, -1):
        leg, arm = ('leg.L', 'arm.L') if s > 0 else ('leg.R', 'arm.R')
        a(B('boot', (0.36, 0.54, 0.25), (s * 0.22, -0.07, 0.125), m['Boot'], bevel=0.08), leg)
        a(L('trouser', (s * 0.17, 0, 0.66), (s * 0.22, 0, 0.2), 0.16, m['Trouser']), leg)
        a(B('strap', (0.075, 0.5, 0.52), (s * 0.25, 0, 1.0), m['Black'], bevel=0), 'chest')
        a(B('pouch', (0.13, 0.09, 0.13), (s * 0.21, -0.215, 0.73), m[pouch], bevel=0), 'hips')
        if held_arm != ('L' if s > 0 else 'R'):
            a(L('sleeve', (s * 0.43, 0, 1.17), (s * 0.53, -0.04, 0.82), 0.135, m['Red'], extra=0.04), arm)
            a(B('sleeve_stripe', (0.03, 0.13, 0.2), (s * 0.60, -0.02, 1.0), m['White'], bevel=0, rot=(0, math.radians(-16 * s), 0)), arm)
            a(B('glove', (0.27, 0.29, 0.27), (s * 0.55, -0.06, 0.72), m['Black'], bevel=0.09), arm)
    a(B('hips', (0.56, 0.38, 0.2), (0, 0, 0.64), m['Trouser'], bevel=0.06), 'hips')
    a(B('belt', (0.6, 0.42, 0.09), (0, 0, 0.765), m['Black'], bevel=0), 'hips')
    a(B('buckle', (0.13, 0.03, 0.085), (0, -0.215, 0.765), m['Gold'], bevel=0), 'hips')
    a(B('jacket', (0.66, 0.44, 0.48), (0, 0, 1.0), m['Red'], bevel=0.1, taper=1.1), 'chest')
    a(B('zip', (0.03, 0.03, 0.4), (0, -0.228, 1.0), m['Black'], bevel=0), 'chest')
    a(B('collar', (0.36, 0.34, 0.07), (0, 0, 1.25), m['Red'], bevel=0), 'chest')
    number13(f, m, 0.11, -0.238, 1.1, x=0.12)
    number13(f, m, 0.27, 0.246, 1.02, back=True)
    # head, red cap with a white front panel, headset with a microphone
    hz = 1.5
    a(E('head', (0.35, 0.33, 0.31), (x0, 0, hz), m['SkinTan'], seg=12, rings=8), 'head')
    angry_face(f, m, -0.315, hz - 0.02, x=x0)
    a(E('cap', (0.375, 0.365, 0.27), (x0, 0.01, hz + 0.13), m['Red'], seg=12, rings=6), 'head')
    a(B('cap_front', (0.3, 0.12, 0.2), (x0, -0.285, hz + 0.2), m['White'], bevel=0.045), 'head')
    a(B('cap_brim', (0.5, 0.3, 0.05), (x0, -0.45, hz + 0.105), m['Red'], bevel=0.02, rot=(math.radians(8), 0, 0)), 'head')
    a(C('headset_band', 0.4, 0.07, (x0, 0.02, hz + 0.03), m['GreyDark'], axis='Y', verts=12), 'head')
    for s in (1, -1):
        a(C('ear_cup', 0.15, 0.1, (x0 + s * 0.385, 0.02, hz), m['GreyDark'], axis='X', verts=8), 'head')
    a(B('mic_arm', (0.03, 0.27, 0.03), (x0 - 0.37, -0.15, hz - 0.1), m['Black'], bevel=0, rot=(math.radians(-12), 0, math.radians(-14))), 'head')
    a(B('mic_tip', (0.07, 0.07, 0.06), (x0 - 0.33, -0.3, hz - 0.13), m['Black'], bevel=0), 'head')


# ---------------------------------------------------------------- the five staff
def stagehand(m):
    f = Figure('Stagehand', hip_z=0.66, hip_x=0.17, shoulder=(0.43, 1.17), neck_z=1.24, top=1.9)
    crew(f, m, held_arm='L')
    a = f.add
    # left arm up on the boom pole, which he carries upright (sheet 04); prop detail from sheet 14
    hand = Vector((0.58, -0.16, 1.0))
    a(L('sleeve_hold', (0.43, 0, 1.17), hand, 0.135, m['Red'], extra=0.03), 'chest')
    a(B('glove_hold', (0.27, 0.29, 0.27), hand, m['Black'], bevel=0.09), 'chest')
    a(L('boom_pole', (0.55, -0.16, 0.02), (0.66, -0.16, 2.02), 0.032, m['Metal'], verts=6), 'chest')
    a(L('boom_band', (0.618, -0.16, 1.25), (0.624, -0.16, 1.36), 0.042, m['Hazard'], verts=6), 'chest')
    a(L('boom_yoke', (0.66, -0.16, 2.0), (0.76, -0.16, 2.1), 0.03, m['GreyDark'], verts=6), 'chest')
    mic = E('boom_mic', (0.15, 0.15, 0.33), (0, 0, 0), m['Grey'], seg=8, rings=6)
    a(point_along(mic, (0.66, -0.16, 1.98), (1.0, -0.16, 2.42)), 'chest')
    return f, dict(arm_l=0)


def runner(m):
    f = Figure('Runner', hip_z=0.56, hip_x=0.14, shoulder=(0.34, 1.0), neck_z=1.04, top=1.72)
    a = f.add
    for s in (1, -1):
        leg, arm = ('leg.L', 'arm.L') if s > 0 else ('leg.R', 'arm.R')
        a(B('trainer', (0.3, 0.52, 0.22), (s * 0.17, -0.08, 0.11), m['White'], bevel=0.08), leg)
        a(B('trainer_sole', (0.27, 0.48, 0.045), (s * 0.17, -0.08, 0.025), m['Grey'], bevel=0), leg)
        a(L('leg', (s * 0.14, 0, 0.56), (s * 0.17, 0, 0.2), 0.135, m['Red']), leg)
        a(B('leg_stripe', (0.03, 0.1, 0.3), (s * 0.292, 0, 0.4), m['White'], bevel=0, rot=(0, math.radians(-5 * s), 0)), leg)
        a(L('sleeve', (s * 0.34, 0, 1.0), (s * 0.47, -0.05, 0.7), 0.115, m['Red'], extra=0.04), arm)
        a(B('sleeve_stripe', (0.03, 0.1, 0.22), (s * 0.505, -0.02, 0.86), m['White'], bevel=0, rot=(0, math.radians(-23 * s), 0)), arm)
        a(B('hand', (0.21, 0.22, 0.21), (s * 0.49, -0.07, 0.62), m['Skin'], bevel=0.07), arm)
    a(B('hips', (0.46, 0.32, 0.2), (0, 0, 0.56), m['Red'], bevel=0.06), 'hips')
    a(B('jacket', (0.52, 0.36, 0.42), (0, 0, 0.86), m['Red'], bevel=0.09, taper=1.08), 'chest')
    a(B('jacket_hem', (0.54, 0.38, 0.06), (0, 0, 0.67), m['White'], bevel=0), 'chest')
    a(B('zip', (0.03, 0.03, 0.36), (0, -0.188, 0.86), m['White'], bevel=0), 'chest')
    a(B('radio_strap', (0.07, 0.42, 0.62), (0, 0, 0.87), m['Black'], bevel=0, rot=(0, math.radians(38), 0)), 'chest')
    number13(f, m, 0.24, 0.202, 0.87, back=True)
    # clipboard in the left hand, walkie-talkie in the right (sheet 04; prop detail from sheet 14)
    tilt = (math.radians(-28), 0, math.radians(-20))
    a(B('clipboard', (0.3, 0.04, 0.4), (0.56, -0.2, 0.72), m['Board'], bevel=0.012, rot=tilt), 'arm.L')
    a(B('clipboard_paper', (0.25, 0.05, 0.31), (0.557, -0.204, 0.705), m['Cream'], bevel=0, rot=tilt), 'arm.L')
    a(B('clipboard_clip', (0.12, 0.06, 0.05), (0.575, -0.29, 0.875), m['Grey'], bevel=0, rot=tilt), 'arm.L')
    a(B('radio', (0.1, 0.09, 0.24), (-0.5, -0.1, 0.7), m['GreyDark'], bevel=0.02), 'arm.R')
    a(B('radio_aerial', (0.025, 0.025, 0.2), (-0.53, -0.1, 0.9), m['Black'], bevel=0), 'arm.R')
    # head: big spiky brown hair over a white headband with a red stripe
    hz = 1.28
    a(E('head', (0.34, 0.32, 0.3), (0, 0, hz), m['Skin'], seg=12, rings=8), 'head')
    angry_face(f, m, -0.305, hz - 0.04, gap=0.125)
    band = C('headband', 0.345, 0.13, (0, 0, hz + 0.1), m['White'], verts=12)
    stripe = C('headband_stripe', 0.352, 0.04, (0, 0, hz + 0.1), m['Red'], verts=12)
    for o in (band, stripe):
        for v in o.data.vertices:
            v.co.y *= 0.95
        a(o, 'head')
    a(E('hair', (0.36, 0.35, 0.22), (0, 0.02, hz + 0.21), m['Hair'], seg=10, rings=6), 'head')
    spikes = [((0, -0.2, 0.36), (0, -0.42, 0.5)), ((0.2, -0.1, 0.34), (0.42, -0.2, 0.5)), ((-0.2, -0.1, 0.34), (-0.42, -0.2, 0.5)),
              ((0, 0.02, 0.38), (0, 0.02, 0.62)), ((0.24, 0.12, 0.3), (0.5, 0.26, 0.42)), ((-0.24, 0.12, 0.3), (-0.5, 0.26, 0.42)),
              ((0, 0.22, 0.3), (0, 0.5, 0.46))]
    for p0, p1 in spikes:
        cone = C('hair_spike', 0.15, 1.0, (0, 0, 0), m['Hair'], verts=5, r2=0.0)
        for v in cone.data.vertices:
            v.co.z *= (Vector(p1) - Vector(p0)).length
        a(point_along(cone, Vector(p0) + Vector((0, 0, hz)), Vector(p1) + Vector((0, 0, hz))), 'head')
    return f, dict(leg=38, arm_l=14, arm_r=34, lean=12)


def cameraman(m):
    f = Figure('Cameraman', hip_z=0.66, hip_x=0.17, shoulder=(0.43, 1.17), neck_z=1.24, top=1.9)
    crew(f, m, x0=0.07, held_arm='R', pouch='Hazard')
    a = f.add
    # the TV camera on his right shoulder (sheet 04; back and top from sheet 14's prop views)
    cx, cz = -0.4, 1.55
    hand = Vector((cx - 0.02, -0.4, cz - 0.24))
    a(L('sleeve_hold', (-0.43, 0, 1.17), hand, 0.135, m['Red'], extra=0.03), 'chest')
    a(B('glove_hold', (0.25, 0.27, 0.22), hand, m['Black'], bevel=0.08), 'chest')
    a(B('camera_body', (0.36, 0.78, 0.4), (cx, -0.1, cz), m['Grey'], bevel=0.05), 'chest')
    a(B('camera_battery', (0.28, 0.2, 0.3), (cx, 0.36, cz - 0.02), m['GreyDark'], bevel=0.03), 'chest')
    a(B('camera_handle', (0.07, 0.42, 0.06), (cx, -0.08, cz + 0.29), m['GreyDark'], bevel=0), 'chest')
    for y in (-0.26, 0.1):
        a(B('camera_handle_post', (0.06, 0.06, 0.1), (cx, y, cz + 0.23), m['GreyDark'], bevel=0), 'chest')
    a(B('camera_tally', (0.11, 0.11, 0.08), (cx, 0.24, cz + 0.24), m['Lens'], bevel=0.02), 'chest')
    a(B('camera_viewfinder', (0.12, 0.26, 0.12), (cx + 0.24, -0.02, cz + 0.08), m['GreyDark'], bevel=0.02), 'chest')
    a(C('camera_lens', 0.15, 0.22, (cx, -0.59, cz - 0.02), m['Metal'], axis='Y', verts=10), 'chest')
    hood = C('camera_hood', 0.17, 0.18, (0, 0, 0), m['Black'], verts=10, r2=0.25)
    a(point_along(hood, (cx, -0.68, cz - 0.02), (cx, -0.86, cz - 0.02)), 'chest')
    a(E('camera_glass', (0.2, 0.05, 0.2), (cx, -0.845, cz - 0.02), m['Lens'], seg=10, rings=4), 'chest')
    a(B('camera_plate', (0.03, 0.26, 0.2), (cx - 0.185, -0.06, cz + 0.02), m['Red'], bevel=0), 'chest')
    plate13 = text_solid('camera_13', '13', 0.13, 0.02, (0, 0, 0), m['White'], bold=0.012, widen=1.05, res=1)
    a(moved(turned(plate13, -90), (cx - 0.203, -0.06, cz + 0.02)), 'chest')
    a(L('camera_cable', (cx - 0.08, 0.42, cz - 0.1), (-0.3, 0.2, 0.82), 0.025, m['Hazard'], verts=5), 'chest')
    return f, dict(arm_r=0, leg=24, twist=4)


def bouncer(m):
    f = Figure('Bouncer', hip_z=0.86, hip_x=0.42, shoulder=(1.02, 1.72), neck_z=1.98, top=2.5)
    a = f.add
    for s in (1, -1):
        leg, arm = ('leg.L', 'arm.L') if s > 0 else ('leg.R', 'arm.R')
        a(B('shoe', (0.6, 0.86, 0.3), (s * 0.46, -0.1, 0.15), m['Boot'], bevel=0.11), leg)
        a(L('trouser', (s * 0.42, 0, 0.9), (s * 0.46, 0, 0.24), 0.33, m['Tux'], verts=10), leg)
        a(E('shoulder', (0.6, 0.52, 0.46), (s * 0.84, 0, 1.74), m['Tux'], seg=12, rings=6), 'chest')
        a(L('sleeve', (s * 1.06, 0, 1.72), (s * 1.24, -0.12, 1.08), 0.38, m['Tux'], verts=10, extra=0.05), arm)
        a(L('cuff', (s * 1.232, -0.114, 1.1), (s * 1.262, -0.137, 0.97), 0.34, m['White'], verts=10), arm)
        a(B('fist', (0.68, 0.68, 0.62), (s * 1.28, -0.16, 0.74), m['Skin'], bevel=0.22, seg=2), arm)
        a(B('thumb', (0.2, 0.3, 0.24), (s * 1.0, -0.4, 0.78), m['Skin'], bevel=0.07), arm)
        a(B('ear', (0.08, 0.14, 0.18), (s * 0.37, 0.02, 2.2), m['Skin'], bevel=0), 'head')
        # lapels: two bands that run from the shoulders down to the jacket button (sheet 04)
        lap = [(0.02, -0.4), (0.3, 0.38), (0.56, 0.3), (0.12, -0.52)]
        lap = lap if s > 0 else [(-x, z) for x, z in reversed(lap)]
        a(prism('lapel', lap, 0.09, (0, -0.47, 1.56), m['Lapel']), 'chest')
        wing = [(0.03, -0.03), (0.22, -0.1), (0.22, 0.1), (0.03, 0.03)]
        wing = wing if s > 0 else [(-x, z) for x, z in reversed(wing)]
        a(prism('bow', wing, 0.07, (0, -0.52, 1.9), m['Black']), 'chest')
    a(B('hips', (1.2, 0.76, 0.4), (0, 0, 0.95), m['Tux'], bevel=0.14), 'hips')
    a(B('jacket', (1.66, 0.92, 1.04), (0, 0, 1.5), m['Tux'], bevel=0.18, seg=2), 'chest')
    # white shirt front between the lapels: a wedge, wide at the collar
    a(prism('shirt', [(-0.3, 0.38), (0.3, 0.38), (0.03, -0.4), (-0.03, -0.4)], 0.08, (0, -0.455, 1.56), m['White']), 'chest')
    a(B('bow_knot', (0.09, 0.09, 0.1), (0, -0.525, 1.9), m['Black'], bevel=0), 'chest')
    a(B('button', (0.08, 0.05, 0.08), (0, -0.5, 1.12), m['Black'], bevel=0), 'chest')
    a(B('pocket_square', (0.2, 0.05, 0.1), (0.56, -0.47, 1.72), m['White'], bevel=0, rot=(0, math.radians(-8), 0)), 'chest')
    # small bald head, sunglasses, earpiece
    a(C('neck', 0.3, 0.2, (0, 0, 2.0), m['Skin'], verts=10), 'head')
    a(E('head', (0.37, 0.37, 0.39), (0, 0, 2.26), m['Skin'], seg=12, rings=8), 'head')
    a(B('sunglasses', (0.62, 0.1, 0.15), (0, -0.33, 2.3), m['Black'], bevel=0.03), 'head')
    a(B('sunglasses_arm', (0.74, 0.3, 0.035), (0, -0.16, 2.32), m['Black'], bevel=0), 'head')
    a(B('mouth', (0.2, 0.03, 0.028), (0, -0.345, 2.1), m['Mouth'], bevel=0), 'head')
    a(L('earpiece', (-0.37, 0.05, 2.16), (-0.3, 0.12, 1.94), 0.02, m['Cream'], verts=5), 'head')
    return f, dict(leg=20, arm_l=16, arm_r=16, twist=8, lean=6)


def hot_potato(m):
    f = Figure('HotPotato', hip_z=0.42, hip_x=0.2, shoulder=(0.5, 0.86), neck_z=0.5, top=1.5)
    a = f.add
    cz, r = 0.9, 0.58
    a(E('body', (r, r, r), (0, 0, cz), m['Red'], seg=16, rings=9), 'chest')
    # hazard belt: yellow and black slanted stripes round the lower half (sheets 04 and 15)
    seg = 16
    band = C('belt', 1.0, 0.2, (0, 0, 0), m['Hazard'], verts=seg)
    band.data.materials.append(m['Black'])
    z0, z1 = cz - 0.36, cz - 0.16
    for v in band.data.vertices:
        top = v.co.z > 0
        z = z1 if top else z0
        rr = math.sqrt(r * r - (z - cz) ** 2) + 0.02
        ang = math.atan2(v.co.y, v.co.x) + (math.tau / seg if top else 0)     # the slant
        v.co = Vector((math.cos(ang) * rr, math.sin(ang) * rr, z))
    for poly in band.data.polygons:
        if abs(poly.normal.z) < 0.6:
            c = poly.center
            poly.material_index = int(math.floor(math.atan2(c.y, c.x) / math.tau * seg + 0.25)) % 2
        else:
            poly.material_index = 1
    a(band, 'chest')
    # worried face: big white eyes, raised brows, open mouth
    for s in (1, -1):
        a(E('eye', (0.17, 0.09, 0.2), (s * 0.2, -0.47, cz + 0.2), m['White'], seg=8, rings=5), 'chest')
        a(E('pupil', (0.07, 0.04, 0.085), (s * 0.19, -0.545, cz + 0.19), m['Black'], seg=6, rings=3), 'chest')
        a(B('brow', (0.2, 0.05, 0.05), (s * 0.22, -0.41, cz + 0.46), m['Black'], bevel=0, rot=(math.radians(28), math.radians(20 * s), 0)), 'chest')
        arm = 'arm.L' if s > 0 else 'arm.R'
        leg = 'leg.L' if s > 0 else 'leg.R'
        a(L('arm', (s * 0.5, 0, cz - 0.04), (s * 0.7, -0.04, cz - 0.3), 0.045, m['Black'], verts=6, extra=0.05), arm)
        a(B('glove', (0.26, 0.26, 0.26), (s * 0.73, -0.06, cz - 0.38), m['White'], bevel=0.09), arm)
        a(B('glove_cuff', (0.2, 0.2, 0.07), (s * 0.69, -0.04, cz - 0.25), m['White'], bevel=0, rot=(0, math.radians(-35 * s), 0)), arm)
        a(L('leg', (s * 0.2, 0, cz - 0.5), (s * 0.23, 0, 0.2), 0.05, m['Black'], verts=6, extra=0.04), leg)
        a(B('boot', (0.32, 0.46, 0.24), (s * 0.24, -0.07, 0.12), m['Hazard'], bevel=0.09), leg)
        a(B('boot_sole', (0.3, 0.44, 0.05), (s * 0.24, -0.07, 0.028), m['Accent'], bevel=0), leg)
    a(E('mouth', (0.2, 0.07, 0.15), (0, -0.52, cz - 0.08), m['Mouth'], seg=10, rings=5), 'chest')
    a(E('tongue', (0.12, 0.04, 0.06), (0, -0.56, cz - 0.15), m['Tongue'], seg=8, rings=4), 'chest')
    # gold cap, fuse and spark
    a(C('cap', 0.2, 0.14, (0, 0, cz + r + 0.02), m['Gold'], verts=10), 'chest')
    a(C('cap_rim', 0.23, 0.05, (0, 0, cz + r - 0.03), m['Gold'], verts=10), 'chest')
    a(L('fuse', (0, 0, cz + r + 0.08), (0.06, 0, cz + r + 0.24), 0.045, m['Fuse'], verts=6), 'chest')
    a(L('fuse_tip', (0.06, 0, cz + r + 0.22), (0.2, 0, cz + r + 0.34), 0.045, m['Fuse'], verts=6), 'chest')
    spark = gem('spark', star_outline(0.2, 0.08, 6), 0.02, 0.07, (0.25, 0, cz + r + 0.4), m['Spark'])
    a(spark, 'chest')
    return f, dict(leg=34, arm_l=30, arm_r=30, twist=10, lean=0)


BUILDERS = [stagehand, runner, cameraman, bouncer, hot_potato]


def main():
    reset_scene()
    scene = bpy.context.scene
    m = mats()
    baked_col = bpy.data.collections.new('DA_Baked_For_Game')
    scene.collection.children.link(baked_col)
    baked, figures, report = [], [], []
    for builder in BUILDERS:
        f, walk = builder(m)
        col = bpy.data.collections.new('DA_Enemy_' + f.name)
        scene.collection.children.link(col)
        rig, body = f.build(col)
        pose_a, pose_b = walk_pose(rig, 1, **walk), walk_pose(rig, -1, **walk)
        walk_action(rig, f.name, pose_a, pose_b)
        a = bake(body, rig, pose_a, f'DA_Enemy_{f.name}_A', baked_col)
        b = bake(body, rig, pose_b, f'DA_Enemy_{f.name}_B', baked_col)
        baked += [a, b]
        figures.append((f, a))
        zs = [v.co.z for v in body.data.vertices]
        xs = [v.co.x for v in body.data.vertices]
        report.append(f'{f.name} {triangle_count(a)} tris, {max(zs):.2f} tall, {max(xs) - min(xs):.2f} wide')

    os.makedirs(BLEND_DIR, exist_ok=True)
    os.makedirs(MODEL_DIR, exist_ok=True)
    blend = os.path.join(BLEND_DIR, 'char_staff.blend')
    glb = os.path.join(MODEL_DIR, 'enemies.glb')
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    bpy.ops.object.select_all(action='DESELECT')
    for o in baked:
        o.select_set(True)
    bpy.context.view_layer.objects.active = baked[0]
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=False, export_tangents=False, export_cameras=False, export_lights=False,
                              export_animations=False, export_skins=False)
    print('DEAD AIR staff:', '; '.join(report), f'-> {os.path.relpath(blend, ROOT)}, {os.path.relpath(glb, ROOT)} ({os.path.getsize(glb) // 1024} KB)')

    if RENDER:
        everything = [o for o in scene.objects if o.type in ('MESH', 'ARMATURE')]
        rig_views = None
        for f, a in figures:
            for o in everything:
                o.hide_render = o is not a
            big = f.name == 'Bouncer'
            views = [('front', 0), ('side', 90), ('back', 180), ('threequarter', -35, 20)]
            rig_views = check_renders('staff_' + f.name.lower(), views, (0, 0, 1.3), 3.4, size=(420, 420), reuse=rig_views)
            del big


main()
