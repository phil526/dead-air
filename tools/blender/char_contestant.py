"""DEAD AIR: the two contestants, built from approved sheets 02 (blue, number 1) and 03 (green, number 2).

    python tools/blender/char_contestant.py            (needs: pip install bpy)
    blender --background --python tools/blender/char_contestant.py

Output:  assets/blender/char_contestant.blend     editable source: rig, parts, materials, actions
         assets/models/char_contestant.glb        what the game loads
         assets/blender/renders/char_contestant_<n>.png   turnaround check renders (--render)

One rig and one shared body serve both contestants. What differs on the sheets is kept apart:
  DA_Char_Contestant_Body      everything the two share (materials DA_MAT_C1_*, contestant 1's palette)
  DA_Char_Contestant_Extras1   the chest and back number 1
  DA_Char_Contestant_Extras2   the number 2, belt pouches, knee pads and dark glove palms of sheet 03
  DA_Char_Contestant_Palette2  carries contestant 2's palette (materials DA_MAT_C2_*) into the GLB
The game shows the body with Extras1, or the body recoloured to the C2 materials with Extras2.

Proportions were measured from the FRONT and SIDE views of the turnarounds (figure height 1.9 units).
Colours are the hex values printed on each sheet's palette strip. Nothing here is a new design.

Clips: idle, run, dodge, knockout (full body) and fire, hit (small, meant to be layered on top).
The contestant holds a weapon in every clip, as in the sheet's FIRING pose; the weapon itself is a
separate model attached to the `weapon` bone by the game.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(__file__))
from da_common import (BLEND_DIR, MODEL_DIR, ROOT, cut, cyl, ellipsoid, join, limb, material, mirror_x,  # noqa: E402
                       point_along, rbox, reset_scene, skin, text_solid, triangle_count)

RENDER = '--render' in sys.argv
FPS = 30


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


# Colours. Each sheet prints a palette strip, but the figures themselves are painted in deeper
# colours than the strip (strip "suit blue" #5EC8FF against a painted suit of about #3F86E6).
# The models follow the painted figures, because that is what the contestant looks like on
# every approved sheet and in the gameplay mock-up. The strip values are kept for reference.
PALETTE_STRIP = {
    1: dict(Suit='5EC8FF', Highlight='A2E2FF', Armour='FFF3D6', Trim='E8C89A', Belt='FFD34D', Accent='2E4A7B', Visor='1A1A1A'),
    2: dict(Suit='7CFF9E', Highlight='B4FFD1', Armour='FFF3D6', Trim='EBC89A', Belt='FFD34D', Accent='2E7D52', Visor='1A1A1A'),
}
PALETTE = {   # sampled from the lit mid-tones of the FRONT and SIDE turnaround views
    1: dict(Suit='3F86E6', Highlight='7DB6FF', Armour='F5CDB4', Trim='D49F84', Belt='FFC93D', Accent='2E4A7B', Visor='15131C'),
    2: dict(Suit='4FB23C', Highlight='7BE08A', Armour='F5CDB4', Trim='D49F84', Belt='FFC93D', Accent='2E7D52', Visor='15131C'),
}


def mats(n):
    out = {}
    for key, value in PALETTE[n].items():
        rough = {'Visor': 0.18, 'Belt': 0.3}.get(key, 0.42)
        out[key] = material(f'C{n}_{key}', hexrgb(value), roughness=rough)
    return out


# ---------------------------------------------------------------- skeleton
# name, head, tail, parent. +X is the contestant's left, -Y is forward, Z is up.
BONES = [
    ('root', (0, 0, 0), (0, 0, 0.25), None),
    ('hips', (0, 0, 0.70), (0, 0, 0.86), 'root'),
    ('chest', (0, 0, 0.86), (0, 0, 1.28), 'hips'),
    ('head', (0, 0, 1.28), (0, 0, 1.90), 'chest'),
    ('arm.L', (0.33, 0, 1.15), (0.40, 0, 0.93), 'chest'),
    ('forearm.L', (0.40, 0, 0.93), (0.54, 0, 0.70), 'arm.L'),
    ('arm.R', (-0.33, 0, 1.15), (-0.40, 0, 0.93), 'chest'),
    ('forearm.R', (-0.40, 0, 0.93), (-0.54, 0, 0.70), 'arm.R'),
    ('leg.L', (0.14, 0, 0.70), (0.20, 0, 0.42), 'hips'),
    ('shin.L', (0.20, 0, 0.42), (0.28, 0, 0.05), 'leg.L'),
    ('leg.R', (-0.14, 0, 0.70), (-0.20, 0, 0.42), 'hips'),
    ('shin.R', (-0.20, 0, 0.42), (-0.28, 0, 0.05), 'leg.R'),
    # where the weapon's grip sits, pointing the way the weapon points
    ('weapon', (0, -0.40, 0.98), (0, -0.70, 0.98), 'chest'),
]
BONE = {b[0]: b for b in BONES}
GRIP = Vector((0, -0.40, 0.98))


def build_rig():
    bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
    rig = bpy.context.active_object
    rig.name = 'DA_Rig_Contestant'
    rig.data.name = 'DA_Rig_Contestant_data'
    eb = rig.data.edit_bones
    for b in list(eb):
        eb.remove(b)
    for name, head, tail, parent in BONES:
        b = eb.new(name)
        b.head, b.tail, b.roll = head, tail, 0
        if parent:
            b.parent = eb[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    return rig


# ---------------------------------------------------------------- parts
def build_body(m):
    """Everything both contestants share. Returns objects already bound to their bones."""
    parts = []

    def add(obj, bone):
        parts.append(skin(obj, bone))
        return obj

    # --- helmet: cream shell, dark visor set back inside a thick rim, centre stripe, ear discs
    hc = Vector((0, 0, 1.59))                       # helmet centre
    hr = Vector((0.375, 0.335, 0.31))               # helmet radii
    shell = ellipsoid('helmet_shell', hr, hc, m['Armour'], segments=24, rings=14)
    window = rbox('visor_window', (0.59, 0.50, 0.29), (0, -0.37, 1.565), m['Armour'], bevel=0.075, segments=3)
    cut(shell, window)
    add(shell, 'head')
    add(ellipsoid('visor_glass', hr * 0.9, hc, m['Visor'], segments=18, rings=10), 'head')
    stripe = cyl('helmet_stripe', 1.0, 0.17, (0, 0, 0), m['Suit'], axis='X', verts=28)
    for v in stripe.data.vertices:
        v.co.y *= hr.y * 1.022
        v.co.z *= hr.z * 1.022
        v.co += hc
    blocker = rbox('stripe_blocker', (0.4, 0.5, 0.56), (0, -0.25 - 0.03, 1.715 - 0.28), m['Suit'], bevel=0)
    cut(stripe, blocker)                            # no stripe across the visor or the chin
    add(stripe, 'head')
    for side in (1, -1):
        add(cyl('ear_disc', 0.136, 0.07, (side * 0.365, 0.02, 1.575), m['Suit'], axis='X', verts=20, bevel=0.012), 'head')
        add(cyl('ear_disc_centre', 0.078, 0.03, (side * 0.398, 0.02, 1.575), m['Highlight'], axis='X', verts=16, bevel=0.008), 'head')

    # --- torso, hips, belt
    add(rbox('torso', (0.43, 0.32, 0.48), (0, 0, 1.06), m['Suit'], bevel=0.075, segments=3, taper=1.1), 'chest')
    add(rbox('hips', (0.40, 0.30, 0.22), (0, 0, 0.75), m['Suit'], bevel=0.07, segments=3), 'hips')
    add(rbox('belt', (0.435, 0.335, 0.095), (0, 0, 0.895), m['Visor'], bevel=0.02), 'hips')
    add(rbox('buckle', (0.2, 0.03, 0.115), (0, -0.172, 0.895), m['Belt'], bevel=0.008), 'hips')
    add(rbox('buckle_inset', (0.12, 0.03, 0.05), (0, -0.178, 0.895), m['Visor'], bevel=0.004), 'hips')

    # --- shoulder armour: cream plates over tan undersides, sitting on the shoulders
    for side in (1, -1):
        tilt = (0, -side * math.radians(14), 0)
        add(rbox('shoulder_plate', (0.38, 0.41, 0.24), (side * 0.415, 0, 1.2), m['Armour'], bevel=0.07, segments=3, rotation=tilt, taper=0.72), 'chest')
        add(rbox('shoulder_under', (0.34, 0.37, 0.07), (side * 0.41, 0, 1.075), m['Trim'], bevel=0.025, rotation=tilt), 'chest')

    # --- left arm and leg, then mirrored
    left = []
    left.append(skin(limb('upper_arm', BONE['arm.L'][1], BONE['arm.L'][2], 0.095, m['Suit'], verts=12, extra=0.05), 'arm.L'))
    elbow, wrist = Vector(BONE['forearm.L'][1]), Vector(BONE['forearm.L'][2])
    cuff = cyl('forearm_cuff', 0.152, 0.23, (0, 0, 0), m['Armour'], verts=16, bevel=0.04)
    left.append(skin(point_along(cuff, elbow.lerp(wrist, 0.1), elbow.lerp(wrist, 0.72)), 'forearm.L'))
    left.append(skin(rbox('fist', (0.31, 0.32, 0.3), wrist + Vector((0.01, -0.012, -0.02)), m['Armour'], bevel=0.12, segments=3), 'forearm.L'))
    left.append(skin(ellipsoid('thumb', (0.065, 0.08, 0.075), wrist + Vector((-0.095, -0.13, 0.01)), m['Armour'], segments=10, rings=6), 'forearm.L'))
    left.append(skin(limb('thigh', BONE['leg.L'][1], BONE['leg.L'][2], 0.108, m['Suit'], verts=12, extra=0.06), 'leg.L'))
    left.append(skin(cyl('shin_cuff', 0.18, 0.22, (0.235, 0, 0.365), m['Armour'], verts=16, bevel=0.04), 'shin.L'))
    left.append(skin(rbox('boot', (0.44, 0.56, 0.28), (0.30, -0.07, 0.15), m['Armour'], bevel=0.12, segments=3), 'shin.L'))
    left.append(skin(rbox('boot_sole', (0.38, 0.5, 0.05), (0.30, -0.07, 0.027), m['Trim'], bevel=0.02), 'shin.L'))
    for obj in left:
        parts.append(obj)
        parts.append(mirror_x(obj, obj.name + '_R'))
    return parts


def build_extras(n, m):
    """What is particular to one contestant on its sheet."""
    parts = []
    for back in (False, True):
        y = 0.172 if back else -0.172
        flip = -1 if back else 1                    # so the number reads the right way round from behind
        if n == 1:
            # a slab-serif 1, as painted: stem, flag and foot
            parts.append(rbox('number_1_stem', (0.07, 0.03, 0.22), (0.008 * flip, y, 1.12), m['Armour'], bevel=0.006))
            parts.append(rbox('number_1_flag', (0.075, 0.034, 0.055), (-0.038 * flip, y, 1.195), m['Armour'], bevel=0.006, rotation=(0, math.radians(-32 * flip), 0)))
            parts.append(rbox('number_1_foot', (0.16, 0.038, 0.05), (0.008 * flip, y, 1.035), m['Armour'], bevel=0.006))
        else:
            parts.append(text_solid('number_2', '2', 0.22, 0.03, (0, y, 1.12), m['Armour'], bold=0.07, widen=1.2, back=back))
    for obj in parts:
        skin(obj, 'chest')
    if n == 2:
        for side in (1, -1):
            lr = '.L' if side > 0 else '.R'
            parts.append(skin(rbox('belt_pouch', (0.09, 0.15, 0.15), (side * 0.245, -0.03, 0.86), m['Visor'], bevel=0.02), 'hips'))
            parts.append(skin(ellipsoid('knee_pad', (0.105, 0.075, 0.115), (side * 0.205, -0.115, 0.47), m['Armour'], segments=12, rings=8), 'shin' + lr))
            parts.append(skin(ellipsoid('glove_palm', (0.08, 0.125, 0.115), (side * 0.455, -0.02, 0.67), m['Visor'], segments=10, rings=6), 'forearm' + lr))
    return parts


def assemble(name, parts, rig):
    obj = join(name, parts)
    obj.parent = rig
    mod = obj.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    return obj


# ---------------------------------------------------------------- animation
def world_rot(rig, bone, *turns):
    """Pose rotation for a bone from turns about the rig's own axes: ('X', degrees), ...
    X: positive tips an upright part forward and swings a hanging limb back. Z: positive turns left."""
    rest = rig.data.bones[bone].matrix_local.to_3x3()
    r = Matrix.Identity(3)
    for axis, deg in turns:
        r = Matrix.Rotation(math.radians(deg), 3, axis) @ r
    return (rest.inverted() @ r @ rest).to_quaternion()


def aim_bone(rig, bone, direction, up=(0, 0, 1)):
    """Point a pose bone along a direction in rig space; returns the pose rotation that does it."""
    pb = rig.pose.bones[bone]
    y = Vector(direction).normalized()
    x = y.cross(Vector(up)).normalized()
    z = x.cross(y)
    rot = Matrix((x, y, z)).transposed().to_4x4()
    pb.matrix = Matrix.Translation(pb.matrix.to_translation()) @ rot
    bpy.context.view_layer.update()
    return pb.rotation_quaternion.copy()


def armed_pose(rig):
    """Both hands brought to the weapon's grip in front of the chest (sheet: FIRING)."""
    pose = {}
    for side, s in (('.L', 1), ('.R', -1)):
        shoulder = Vector(BONE['arm' + side][1])
        l1 = (Vector(BONE['arm' + side][2]) - shoulder).length
        l2 = (Vector(BONE['forearm' + side][2]) - Vector(BONE['forearm' + side][1])).length
        target = GRIP + Vector((s * 0.085, 0.05, -0.03 if s < 0 else 0.0))
        to = target - shoulder
        d = min(to.length, (l1 + l2) * 0.999)
        # two-bone reach: elbow drops out and down from the line between shoulder and hand
        a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
        h = math.sqrt(max(l1 * l1 - a * a, 0))
        along = to.normalized()
        bend = (Vector((s * 0.7, 0, -1)) - along * Vector((s * 0.7, 0, -1)).dot(along)).normalized()
        elbow = shoulder + along * a + bend * h
        pose['arm' + side] = aim_bone(rig, 'arm' + side, elbow - shoulder, up=(0, -1, 0))
        pose['forearm' + side] = aim_bone(rig, 'forearm' + side, target - elbow, up=(0, 0, 1))
    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion()
    bpy.context.view_layer.update()
    return pose


def ease(t):
    return t * t * (3 - 2 * t)


def make_clips(rig):
    armed = armed_pose(rig)
    R = lambda bone, *turns: world_rot(rig, bone, *turns)  # noqa: E731

    def with_arms(pose):
        for k, q in armed.items():
            pose.setdefault(k, q)
        return pose

    def idle(t):
        w = math.sin(t * math.tau)
        return with_arms({'hips': ((0, 0, 0.012 * w), None), 'chest': R('chest', ('X', 1.5 * w)), 'head': R('head', ('X', -1.0 * w))})

    def run(t):
        p = t * math.tau
        s, c = math.sin(p), math.cos(p)
        return with_arms({
            'hips': ((0, 0, 0.03 * math.cos(2 * p) - 0.02), R('hips', ('Z', 6 * s))),
            'chest': R('chest', ('X', 8), ('Z', -11 * s)),
            'head': R('head', ('X', -4), ('Z', 5 * s)),
            'leg.L': R('leg.L', ('X', -40 * s)), 'leg.R': R('leg.R', ('X', 40 * s)),
            'shin.L': R('shin.L', ('X', 12 + 58 * max(0, c))), 'shin.R': R('shin.R', ('X', 12 + 58 * max(0, -c))),
        })

    def dodge(t):
        # a tucked forward roll (sheet: DODGE ROLL); the game supplies the travel
        tuck = math.sin(min(1, t * 1.25) * math.pi) ** 0.6
        return with_arms({
            'hips': ((0, 0, -0.28 * tuck), R('hips', ('X', 360 * ease(t)))),
            'chest': R('chest', ('X', 34 * tuck)), 'head': R('head', ('X', 24 * tuck)),
            'leg.L': R('leg.L', ('X', -95 * tuck)), 'leg.R': R('leg.R', ('X', -80 * tuck)),
            'shin.L': R('shin.L', ('X', 105 * tuck)), 'shin.R': R('shin.R', ('X', 95 * tuck)),
        })

    def knockout(t):
        fall = ease(min(1, t / 0.55))
        bounce = math.sin(max(0, (t - 0.55) / 0.45) * math.pi) * 0.05
        pose = {
            'root': ((0, 0, 0.19 * fall + bounce), R('root', ('X', -88 * fall))),
            'chest': R('chest', ('X', -10 * fall)), 'head': R('head', ('X', -14 * fall)),
            'leg.L': R('leg.L', ('X', -22 * fall), ('Y', -12 * fall)), 'leg.R': R('leg.R', ('X', -8 * fall), ('Y', 12 * fall)),
            'shin.L': R('shin.L', ('X', 30 * fall)),
        }
        splay = {'arm.L': R('arm.L', ('Y', -70), ('X', 20)), 'arm.R': R('arm.R', ('Y', 62), ('X', 35)),
                 'forearm.L': R('forearm.L', ('Y', -20)), 'forearm.R': R('forearm.R', ('Y', 25))}
        k = ease(min(1, t / 0.35))
        for bone, q in armed.items():
            pose[bone] = q.slerp(splay[bone], k)
        return pose

    def fire(t):
        kick = math.sin(min(1, t * 2.2) * math.pi) * (1 - t)
        return {'chest': R('chest', ('X', -5 * kick)), 'head': R('head', ('X', 3 * kick)), 'weapon': ((0, 0.07 * kick, 0.02 * kick), None)}

    def hit(t):
        k = math.sin(min(1, t * 1.6) * math.pi) * (1 - t * 0.5)
        return {'chest': R('chest', ('X', -16 * k)), 'head': R('head', ('X', -12 * k)), 'hips': ((0, 0.05 * k, 0), None)}

    clips = [('idle', idle, 60), ('run', run, 16), ('dodge', dodge, 11), ('knockout', knockout, 26), ('fire', fire, 6), ('hit', hit, 9)]
    ad = rig.animation_data_create()
    for name, fn, frames in clips:
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        ad.action = action
        for f in range(frames + 1):
            pose = fn(f / frames)
            for pb in rig.pose.bones:
                value = pose.get(pb.name)
                loc, rot = (value if isinstance(value, tuple) else (None, value)) if value is not None else (None, None)
                # locations are given in rig space; convert to the bone's own space
                pb.location = rig.data.bones[pb.name].matrix_local.to_3x3().inverted() @ Vector(loc) if loc else (0, 0, 0)
                pb.rotation_quaternion = rot if rot is not None else Quaternion()
                pb.keyframe_insert('location', frame=f)
                pb.keyframe_insert('rotation_quaternion', frame=f)
        track = ad.nla_tracks.new()
        track.name = name
        track.strips.new(name, 0, action).name = name
        ad.action = None
    for pb in rig.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = Quaternion()
    return [c[0] for c in clips]


# ---------------------------------------------------------------- check renders
def render_turnaround(rig, body, extras, n, hide):
    """Front, side, back and three-quarter views, to hold against the approved turnaround."""
    import addon_utils
    addon_utils.enable('cycles')
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.resolution_x, scene.render.resolution_y = 420, 560
    scene.render.film_transparent = False
    scene.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new('DA_CheckWorld')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.02, 0.012, 0.035, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    scene.world = world
    cam_data = bpy.data.cameras.new('DA_CheckCam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = 2.08
    cam = bpy.data.objects.new('DA_CheckCam', cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for i, (loc, energy) in enumerate([((-3, -5, 6), 430), ((4, -3, 3), 160), ((0, 5, 4), 190)]):
        light = bpy.data.lights.new(f'DA_CheckLight{i}', 'AREA')
        light.energy, light.size = energy, 5
        lo = bpy.data.objects.new(f'DA_CheckLight{i}', light)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 0.9)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(lo)
    for o in hide:
        o.hide_render = True
    for o in extras:
        o.hide_render = False
    out = os.path.join(BLEND_DIR, 'renders')
    os.makedirs(out, exist_ok=True)
    for view, angle in (('front', 0), ('side', 90), ('back', 180), ('threequarter', -35)):
        a = math.radians(angle)
        cam.location = (math.sin(a) * 6, -math.cos(a) * 6, 0.97)
        cam.rotation_euler = (math.radians(90), 0, a)
        scene.render.filepath = os.path.join(out, f'char_contestant_{n}_{view}.png')
        bpy.ops.render.render(write_still=True)
    for o in hide:
        o.hide_render = False


# ---------------------------------------------------------------- build
def main():
    reset_scene()
    bpy.context.scene.render.fps = FPS
    m1, m2 = mats(1), mats(2)
    rig = build_rig()
    body = assemble('DA_Char_Contestant_Body', build_body(m1), rig)
    extras1 = assemble('DA_Char_Contestant_Extras1', build_extras(1, m1), rig)
    extras2 = assemble('DA_Char_Contestant_Extras2', build_extras(2, m2), rig)
    # contestant 2's suit colours, carried as a tiny hidden strip of swatches
    swatches = [skin(rbox(f'swatch_{k}', (0.01, 0.01, 0.01), (0, 0, 0.9), m2[k], bevel=0), 'hips') for k in ('Suit', 'Highlight', 'Accent', 'Trim')]
    palette2 = assemble('DA_Char_Contestant_Palette2', swatches, rig)
    clips = make_clips(rig)

    if RENDER:
        render_turnaround(rig, body, [extras1], 1, [extras2, palette2])
        for slot in body.material_slots:               # show the body in contestant 2's colours
            slot.material = bpy.data.materials.get(slot.material.name.replace('_C1_', '_C2_')) or slot.material
        render_turnaround(rig, body, [extras2], 2, [extras1, palette2])
        for slot in body.material_slots:
            slot.material = bpy.data.materials.get(slot.material.name.replace('_C2_', '_C1_')) or slot.material

    os.makedirs(BLEND_DIR, exist_ok=True)
    os.makedirs(MODEL_DIR, exist_ok=True)
    blend = os.path.join(BLEND_DIR, 'char_contestant.blend')
    glb = os.path.join(MODEL_DIR, 'char_contestant.glb')
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    bpy.ops.object.select_all(action='DESELECT')
    for o in (rig, body, extras1, extras2, palette2):
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=glb, export_format='GLB', use_selection=True, export_apply=False, export_yup=True,
        export_texcoords=False, export_tangents=False, export_skins=True, export_animations=True,
        export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=True,
        export_def_bones=False, export_cameras=False, export_lights=False)
    tris = {o.name: triangle_count(o) for o in (body, extras1, extras2)}
    print(f'DEAD AIR contestant: {tris}, clips {clips} -> {os.path.relpath(blend, ROOT)}, {os.path.relpath(glb, ROOT)} ({os.path.getsize(glb) // 1024} KB)')


main()
