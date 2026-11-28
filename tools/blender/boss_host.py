"""DEAD AIR: the Host at his hovering desk (the boss of Channel 01, Studio 13), rigged and animated.

    python tools/blender/boss_host.py [--render]        (needs: pip install bpy)

Design source, in order of authority:
  * the ORIGINAL Host: silver swept-back hair, black sunglasses, purple suit with gold lapels, cream
    shirt, purple bow tie, gold glitter microphone (approved sheet 06, the eight TV reactions, and
    the original Host sheet kept in art/reference/archive_variants/05_host_original_candidate.png);
  * his desk as the approved studio sheets 09 and 13 and the original Host sheet show it: a curved
    purple counter with a gold rim of bulbs top and bottom, a DEAD AIR screen on the front, two desk
    microphones, a purple chair with a gold frame, on a glowing hover unit.
Sheet 19 of the V2 pack is supplementary only. It draws a different presenter (dark hair, moustache,
no sunglasses) and an angular grey desk; neither replaces the originals. It is used for the cut of the
suit from the side and back, the chair back, and the hover unit seen from below.

Output:  assets/blender/boss_host.blend   editable source: rig, mesh, materials, actions
         assets/models/boss_host.glb      what the game loads
         assets/blender/renders/boss_host_*.png (--render): turnaround, and the welcome routine pose by pose

One mesh, DA_Boss_Host, on the skeleton DA_Rig_Host. Every part is bound rigidly to one bone (a toy
with ball joints), so nothing stretches:
  root      desk, chair and hover unit            spine     the seated torso (turns about his waist)
  head      head, hair, sunglasses, upper teeth   jaw       his chin; slides down to open the mouth
  brows     the two eyebrows                      arm_L/R, forearm_L/R, hand_L/R   shoulder, elbow, wrist
  fist_R, open_R, point_R   three shapes of his right hand; an animation shows one by shrinking the
                            other two to nothing (his left hand always holds the gold microphone)
The root, spine, head, jaw and brows bones stand upright with no roll, so that in the game their own
axes are the model's axes (X his left, Y up, Z forward) and the game can still turn them directly
for the boss fight (aim, recoil, taunt), as it did before he had a skeleton.

Clip `welcome` (16 seconds at 24 frames a second, loops): the Host opening the show on the intro
screen. He greets the audience into his microphone, throws his arms wide, leans in, turns to present
the next contestant with an open hand, points down the camera (the pose of the approved WELCOME
picture), celebrates and settles. The cue times of his lines are in src/channels/studio13.ts.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(__file__))
from da_common import (BLEND_DIR, MODEL_DIR, ROOT, _mesh_object, check_renders, cyl, ellipsoid, join, limb, material,  # noqa: E402
                       point_along, prism, rbox, reset_scene, skin, smooth, text_solid, triangle_count)

RENDER = '--render' in sys.argv
FPS = 24


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


# the Host sheet's palette strip: suit, accent, shirt, trim, hair, glasses
COLOURS = dict(Suit='5E2E8C', Gold='F8A000', Shirt='FFF3D6', Trim='2A1447', Hair='9EA3B0', Glasses='1A1A1A',
               HairDark='7B8192', Skin='F2B48C', Mouth='4A1220', White='FFFFFF', DeskTop='7440A8', Metal='24222E',
               Silver='B9BCC8', Screen='140B22', GoldMic='FFC93D')


def mats():
    m = {k: material('Host_' + k, hexrgb(v), roughness=0.28 if k in ('Glasses', 'Gold', 'GoldMic', 'Silver') else 0.45) for k, v in COLOURS.items()}
    m['Bulb'] = material('Host_Bulb', hexrgb('FFE9A0'), emission=3.0)
    m['Neon'] = material('Host_Neon', hexrgb('C86BFF'), emission=3.0)
    m['Glow'] = material('Host_Glow', hexrgb('FF4FD8'), emission=3.0)
    return m


def arc(name, r0, r1, z0, z1, a0, a1, steps, mat):
    """A curved wall: part of a ring between radii r0 and r1, heights z0 and z1, from angle a0 to a1
    (degrees; 0 is the front, positive towards the model's left)."""
    verts, faces = [], []
    for i in range(steps + 1):
        a = math.radians(a0 + (a1 - a0) * i / steps)
        s, c = math.sin(a), -math.cos(a)
        verts += [(r0 * s, r0 * c, z0), (r1 * s, r1 * c, z0), (r1 * s, r1 * c, z1), (r0 * s, r0 * c, z1)]
    for i in range(steps):
        p, q = i * 4, i * 4 + 4
        faces += [[p + 1, q + 1, q + 2, p + 2], [p + 3, q + 3, q, p], [p, q, q + 1, p + 1], [p + 2, q + 2, q + 3, p + 3]]
    faces += [[0, 1, 2, 3], [steps * 4 + 3, steps * 4 + 2, steps * 4 + 1, steps * 4]]
    return smooth(_mesh_object(name, verts, faces, mat), 50)


def bulbs(name, radius, z, a0, a1, count, mat, size=0.075):
    out = []
    for i in range(count):
        a = math.radians(a0 + (a1 - a0) * i / (count - 1))
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=size, location=(radius * math.sin(a), -radius * math.cos(a), z))
        o = bpy.context.active_object
        o.name = name
        o.data.materials.append(mat)
        out.append(o)
    return out


def sheared(obj, k):
    """Lean lettering to the right, like the DEAD AIR screen on the sheets."""
    zs = [v.co.z for v in obj.data.vertices]
    mid = (min(zs) + max(zs)) / 2
    for v in obj.data.vertices:
        v.co.x += (v.co.z - mid) * k
    return obj


SPAN = 150      # the counter runs this many degrees to each side of the front; the back is open


def desk(m):
    p = []
    p.append(arc('counter', 1.9, 2.45, 0.56, 1.5, -SPAN, SPAN, 30, m['Suit']))
    for a0, a1 in ((-140, -100), (-92, -52), (52, 92), (100, 140)):                 # darker inset panels
        p.append(arc('counter_panel', 2.44, 2.475, 0.72, 1.36, a0, a1, 5, m['Trim']))
    p.append(arc('rim_top', 1.82, 2.6, 1.5, 1.63, -SPAN - 2, SPAN + 2, 30, m['Gold']))
    p.append(arc('top', 1.9, 2.5, 1.63, 1.68, -SPAN, SPAN, 30, m['DeskTop']))
    p.append(arc('rim_bottom', 1.86, 2.52, 0.44, 0.56, -SPAN - 2, SPAN + 2, 30, m['Gold']))
    p += bulbs('bulb_top', 2.6, 1.565, -SPAN, SPAN, 27, m['Bulb'])
    p += bulbs('bulb_bottom', 2.52, 0.5, -SPAN, SPAN, 27, m['Bulb'])
    p.append(cyl('floor', 1.95, 0.1, (0, 0, 0.53), m['Trim'], verts=28))
    # the DEAD AIR screen on the front
    p.append(rbox('screen_frame', (1.9, 0.08, 0.8), (0, -2.44, 1.03), m['Neon'], bevel=0.03, segments=1))
    p.append(rbox('screen', (1.76, 0.08, 0.66), (0, -2.47, 1.03), m['Screen'], bevel=0.02, segments=1))
    p.append(sheared(text_solid('screen_dead', 'DEAD', 0.24, 0.03, (0, -2.515, 1.16), m['White'], bold=0.012, widen=1.25, res=1), 0.28))
    p.append(sheared(text_solid('screen_air', 'AIR', 0.24, 0.03, (0.1, -2.515, 0.89), m['Neon'], bold=0.012, widen=1.35, res=1), 0.28))
    # hover unit (underside as on sheet 19): a dark cone with two rings of light
    hover = cyl('hover', 1.35, 0.32, (0, 0, 0), m['Metal'], verts=24, radius2=2.0)
    p.append(point_along(hover, (0, 0, 0.14), (0, 0, 0.46)))
    p.append(cyl('hover_ring', 1.62, 0.05, (0, 0, 0.2), m['Glow'], verts=24))
    p.append(cyl('hover_core', 0.95, 0.06, (0, 0, 0.1), m['Neon'], verts=20))
    # chair: purple, tall, in a gold frame
    p.append(rbox('chair_frame', (1.46, 0.16, 2.1), (0, 1.4, 2.0), m['Gold'], bevel=0.07, segments=1))
    p.append(rbox('chair_back', (1.3, 0.3, 1.98), (0, 1.4, 2.0), m['Suit'], bevel=0.14, segments=2))
    p.append(rbox('chair_head', (0.9, 0.2, 0.5), (0, 1.3, 2.6), m['DeskTop'], bevel=0.1, segments=2))
    p.append(rbox('chair_seat', (1.3, 1.2, 0.3), (0, 0.9, 1.1), m['Suit'], bevel=0.1, segments=1))
    p.append(cyl('chair_post', 0.2, 0.5, (0, 0.9, 0.8), m['Metal'], verts=10))
    # two desk microphones: silver on his right, gold on his left
    for s, head in ((-1, 'Silver'), (1, 'GoldMic')):
        a = math.radians(72 * s)
        base = Vector((2.2 * math.sin(a), -2.2 * math.cos(a), 1.68))
        tip = base + Vector((-0.2 * s, -0.06, 0.62))
        p.append(cyl('mic_base', 0.13, 0.05, base + Vector((0, 0, 0.02)), m['Metal'], verts=10))
        p.append(limb('mic_stalk', base, tip, 0.028, m['Metal'], verts=6))
        p.append(ellipsoid('mic_head', (0.13, 0.13, 0.15), tip + Vector((0, 0, 0.08)), m[head], segments=10, rings=6))
    return [skin(join('desk', p), 'root')]


# ---------------------------------------------------------------- skeleton
# +X is the Host's left (the microphone arm), -Y is forward, Z is up.
SPINE = Vector((0, 0.15, 1.7))
NECK = Vector((0, 0.05, 3.2))
HEAD = Vector((0, 0, 3.85))
JAW_OPEN, JAW_SHUT = -0.2, 0.15       # how far the chin slides from its resting grin
SIDES = ((1, '_L'), (-1, '_R'))
SHAPES = ('fist', 'open', 'point')


def SH(s):
    return Vector((s * 1.2, 0.05, 2.78))


def EL(s):
    return SH(s) + Vector((s * 0.25, -0.15, -0.78))


def WR(s):
    return EL(s) + Vector((-s * 0.12, -0.95, 0.22))


def FWD(s):
    return (WR(s) - EL(s)).normalized()


def hand_frame(s):
    """Hand space to rig space. In hand space the wrist is the origin, the fingers run along -Y and
    the palm faces down (-Z)."""
    f = FWD(s)
    up = Vector((0, 0, 1))
    up = (up - f * up.dot(f)).normalized()
    m = Matrix(((-f).cross(up), -f, up)).transposed().to_4x4()
    m.translation = WR(s)
    return m


def bones():
    up = Vector((0, 0, 1))
    out = [
        ('root', Vector((0, 0, 0)), up * 0.6, None),
        ('spine', SPINE, SPINE + up * 1.2, 'root'),
        ('head', NECK, NECK + up * 1.2, 'spine'),
        ('jaw', HEAD + Vector((0, -0.4, -0.9)), HEAD + Vector((0, -0.4, -0.6)), 'head'),
        ('brows', HEAD + Vector((0, -0.8, 0.44)), HEAD + Vector((0, -0.8, 0.64)), 'head'),
    ]
    for s, lr in SIDES:
        out += [('arm' + lr, SH(s), EL(s), 'spine'), ('forearm' + lr, EL(s), WR(s), 'arm' + lr),
                ('hand' + lr, WR(s), WR(s) + FWD(s) * 0.5, 'forearm' + lr)]
    out += [(shape + '_R', WR(-1), WR(-1) + FWD(-1) * 0.4, 'hand_R') for shape in SHAPES]
    return out


def build_rig():
    bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
    rig = bpy.context.active_object
    rig.name = 'DA_Rig_Host'
    rig.data.name = 'DA_Rig_Host_data'
    eb = rig.data.edit_bones
    for b in list(eb):
        eb.remove(b)
    for name, head, tail, parent in bones():
        b = eb.new(name)
        b.head, b.tail, b.roll = head, tail, 0
        if parent:
            b.parent = eb[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    return rig


# ---------------------------------------------------------------- the Host
def body(m):
    p = []
    y0 = 0.15
    p.append(rbox('torso', (2.0, 1.25, 1.6), (0, y0, 2.3), m['Suit'], bevel=0.3, segments=2))
    for s in (1, -1):
        p.append(ellipsoid('shoulder', (0.62, 0.6, 0.48), (s * 0.95, y0, 2.92), m['Suit'], segments=12, rings=6))
        lap = [(0.05, -0.78), (0.34, 0.56), (0.66, 0.5), (0.2, -0.9)]
        lap = lap if s > 0 else [(-x, z) for x, z in reversed(lap)]
        p.append(prism('lapel', lap, 0.16, (0, y0 - 0.63, 2.5), m['Gold']))
        wing = [(0.05, -0.05), (0.34, -0.16), (0.34, 0.16), (0.05, 0.05)]
        wing = wing if s > 0 else [(-x, z) for x, z in reversed(wing)]
        p.append(prism('bow', wing, 0.12, (0, y0 - 0.74, 3.02), m['Suit']))
    p.append(prism('waistcoat', [(-0.5, 0.56), (0.5, 0.56), (0.32, -0.72), (-0.32, -0.72)], 0.12, (0, y0 - 0.6, 2.5), m['Trim']))
    p.append(prism('shirt', [(-0.34, 0.56), (0.34, 0.56), (0.06, -0.12), (-0.06, -0.12)], 0.12, (0, y0 - 0.63, 2.5), m['Shirt']))
    p.append(rbox('bow_knot', (0.15, 0.14, 0.15), (0, y0 - 0.76, 3.02), m['Trim'], bevel=0.03, segments=1))
    for z in (2.3, 2.1, 1.9):
        p.append(rbox('button', (0.08, 0.05, 0.08), (0, y0 - 0.675, z), m['Gold'], bevel=0, segments=1))
    p.append(prism('pocket_square', [(-0.14, -0.05), (0.14, -0.05), (0.14, 0.03), (0.07, 0.1), (0, 0.03), (-0.07, 0.1), (-0.14, 0.03)], 0.06, (0.74, y0 - 0.63, 2.72), m['Gold']))
    p.append(cyl('neck', 0.42, 0.3, (0, y0 - 0.05, 3.1), m['Skin'], verts=12))
    p.append(rbox('collar', (0.8, 0.7, 0.14), (0, y0 - 0.1, 3.08), m['Shirt'], bevel=0.04, segments=1))
    return [skin(join('body', p), 'spine')]


def head(m):
    c = HEAD
    p = []
    p.append(ellipsoid('skull', (0.92, 0.88, 0.9), c, m['Skin'], segments=18, rings=12))
    p.append(rbox('face', (1.5, 1.22, 0.86), c + Vector((0, -0.06, -0.44)), m['Skin'], bevel=0.3, segments=2))
    for s in (1, -1):
        p.append(ellipsoid('ear', (0.13, 0.2, 0.26), c + Vector((s * 0.9, 0.12, -0.08)), m['Skin'], segments=8, rings=6))
        p.append(rbox('sideburn', (0.1, 0.3, 0.42), c + Vector((s * 0.86, -0.2, 0.1)), m['Hair'], bevel=0.03, segments=1))
        p.append(rbox('lens', (0.72, 0.2, 0.46), c + Vector((s * 0.42, -0.8, 0.12)), m['Glasses'], bevel=0.09, segments=2))
        p.append(rbox('glasses_arm', (0.07, 0.9, 0.1), c + Vector((s * 0.9, -0.36, 0.22)), m['Glasses'], bevel=0, segments=1))
    p.append(rbox('glasses_bridge', (1.7, 0.16, 0.14), c + Vector((0, -0.8, 0.26)), m['Glasses'], bevel=0.03, segments=1))
    p.append(ellipsoid('nose', (0.17, 0.2, 0.17), c + Vector((0, -0.9, -0.12)), m['Skin'], segments=8, rings=6))
    # the showman's mouth: a dark opening with his top teeth; the chin (its own bone) covers the
    # bottom of it, so sliding the chin down opens his mouth and sliding it up leaves a toothy smile
    opening = [(-0.52, 0.13), (0.52, 0.13), (0.5, -0.25), (0.36, -0.4), (-0.36, -0.4), (-0.5, -0.25)]
    teeth = [(-0.46, 0.1), (0.46, 0.1), (0.42, -0.05), (-0.42, -0.05)]
    p.append(prism('mouth', opening, 0.1, c + Vector((0, -0.66, -0.5)), m['Mouth']))
    p.append(prism('teeth', teeth, 0.1, c + Vector((0, -0.69, -0.5)), m['White']))
    # silver hair swept up and back, with darker streaks
    p.append(ellipsoid('hair_top', (0.99, 0.98, 0.6), c + Vector((0, 0.2, 0.5)), m['Hair'], segments=14, rings=8))
    p.append(ellipsoid('hair_quiff', (0.82, 0.5, 0.44), c + Vector((0, -0.45, 0.86)), m['Hair'], segments=12, rings=6))
    p.append(ellipsoid('hair_back', (0.92, 0.6, 0.74), c + Vector((0, 0.56, 0.08)), m['Hair'], segments=12, rings=8))
    for x in (-0.5, -0.17, 0.17, 0.5):
        streak = ellipsoid('hair_streak', (0.07, 0.07, 0.6), (0, 0, 0), m['HairDark'], segments=6, rings=4)
        p.append(point_along(streak, c + Vector((x * 0.9, -0.86, 1.02)), c + Vector((x, 0.5, 1.06 - abs(x) * 0.5))))
    out = [skin(join('head', p), 'head')]
    out.append(skin(rbox('chin', (1.3, 0.6, 0.26), c + Vector((0, -0.43, -0.81)), m['Skin'], bevel=0.1, segments=2), 'jaw'))
    brows = [rbox('brow', (0.5, 0.14, 0.1), c + Vector((s * 0.42, -0.82, 0.44)), m['HairDark'], bevel=0.02, segments=1, rotation=(0, math.radians(-10 * s), 0))
             for s in (1, -1)]
    out.append(skin(join('brows', brows), 'brows'))
    return out


def in_hand(obj, s):
    """Move a part modelled in hand space to the wrist of that arm."""
    obj.data.transform(hand_frame(s))
    obj.data.update()
    return obj


def arm(m, s):
    """Shoulder to wrist, resting forward over the desk: upper arm, a ball at the elbow, forearm, cuff."""
    lr = '_L' if s > 0 else '_R'
    sh, el, wr, f = SH(s), EL(s), WR(s), FWD(s)
    upper = [limb('upper_arm', sh, el, 0.34, m['Suit'], verts=12),
             ellipsoid('shoulder_ball', (0.37, 0.37, 0.37), sh, m['Suit'], segments=12, rings=8)]
    fore = [ellipsoid('elbow', (0.35, 0.35, 0.35), el, m['Suit'], segments=12, rings=8),
            limb('sleeve', el, wr - f * 0.1, 0.325, m['Suit'], verts=12),
            limb('cuff', wr - f * 0.16, wr + f * 0.05, 0.345, m['Shirt'], verts=12)]
    return [skin(join('upper_arm', upper), 'arm' + lr), skin(join('forearm', fore), 'forearm' + lr)]


def fist(m, s, name='fist'):
    c = Vector((0, -0.34, -0.02))
    p = [rbox(name, (0.66, 0.7, 0.62), c, m['Skin'], bevel=0.2, segments=2),
         rbox('thumb', (0.2, 0.34, 0.24), c + Vector((-s * 0.34, -0.1, 0.12)), m['Skin'], bevel=0.07, segments=1)]
    return p, c


def mic_hand(m):
    """His left hand, closed round the gold glitter microphone of sheet 06."""
    p, c = fist(m, 1)
    p.append(limb('mic_handle', c + Vector((0, -0.05, -0.2)), c + Vector((0, -0.2, 0.62)), 0.085, m['Glasses'], verts=8))
    p.append(limb('mic_collar', c + Vector((0, -0.19, 0.56)), c + Vector((0, -0.21, 0.66)), 0.12, m['Gold'], verts=10))
    p.append(ellipsoid('mic_ball', (0.24, 0.24, 0.26), c + MIC_BALL, m['GoldMic'], segments=12, rings=8))
    return [skin(in_hand(join('mic_hand', p), 1), 'hand_L')]


MIC_BALL = Vector((0, -0.24, 0.86))                       # from the middle of the fist, in hand space
MIC_AXIS = Vector((0, -0.15, 0.82)).normalized()          # the way the microphone points, in hand space


def free_hand(m):
    """His right hand in three shapes: a fist (the boss fight), an open hand (welcoming, presenting)
    and a pointing hand with the thumb up (the approved WELCOME picture)."""
    s = -1
    out = []
    p, _ = fist(m, s)
    out.append(skin(in_hand(join('hand_fist', p), s), 'fist_R'))
    # open hand: palm, four fingers a little fanned, thumb out to the inside
    p = [rbox('palm', (0.6, 0.48, 0.2), (0, -0.3, 0), m['Skin'], bevel=0.08, segments=2)]
    for x, length in ((-0.225, 0.32), (-0.075, 0.4), (0.075, 0.42), (0.225, 0.36)):
        p.append(rbox('finger', (0.13, length, 0.165), (x * 1.12, -0.5 - length / 2, 0), m['Skin'], bevel=0.05, segments=1, rotation=(0, 0, -x * 0.5)))
    p.append(rbox('thumb', (0.15, 0.36, 0.17), (-s * 0.37, -0.26, 0), m['Skin'], bevel=0.05, segments=1, rotation=(0, 0, -s * 0.7)))
    out.append(skin(in_hand(join('hand_open', p), s), 'open_R'))
    # pointing hand: three fingers curled, first finger straight out, thumb up
    p = [rbox('knuckles', (0.64, 0.6, 0.56), (0, -0.3, -0.04), m['Skin'], bevel=0.18, segments=2),
         rbox('first_finger', (0.17, 0.56, 0.19), (-s * 0.2, -0.8, 0.1), m['Skin'], bevel=0.06, segments=1),
         rbox('thumb', (0.19, 0.24, 0.36), (-s * 0.24, -0.22, 0.38), m['Skin'], bevel=0.07, segments=1, rotation=(math.radians(-12), 0, 0))]
    out.append(skin(in_hand(join('hand_point', p), s), 'point_R'))
    return out


def assemble(parts, rig):
    obj = join('DA_Boss_Host', parts)
    obj.parent = rig
    mod = obj.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    return obj


# ---------------------------------------------------------------- posing
def frame3(primary, secondary):
    """Rotation whose first axis is `primary` and whose second is `secondary` squared up to it."""
    p = Vector(primary).normalized()
    q = Vector(secondary)
    q = (q - p * q.dot(p)).normalized()
    return Matrix((p, q, p.cross(q))).transposed()


def turned(rig, bone, turns):
    """Pose rotation for a bone from (x, y, z) degrees about the rig's axes, applied in that order.
    X: positive tips him forward. Y: positive leans him to his right. Z: positive turns him to his left."""
    rest = rig.data.bones[bone].matrix_local.to_3x3()
    r = Matrix.Identity(3)
    for axis, deg in zip('XYZ', turns):
        r = Matrix.Rotation(math.radians(deg), 3, axis) @ r
    return (rest.inverted() @ r @ rest).to_quaternion()


def set_world_rot(rig, bone, rot):
    """Give a bone the rig-space rotation `rot` away from its rest pose, whatever its parents are doing."""
    pb = rig.pose.bones[bone]
    rest = rig.data.bones[bone].matrix_local.to_3x3()
    pb.matrix = Matrix.Translation(pb.matrix.to_translation()) @ (rot @ rest).to_4x4()
    bpy.context.view_layer.update()


def reach(shoulder, target, l1, l2, hint):
    """Two-bone reach: where the elbow goes (bent towards `hint`) and where the wrist ends up."""
    to = target - shoulder
    d = max(min(to.length, (l1 + l2) * 0.999), abs(l1 - l2) + 0.02)
    along = to.normalized()
    a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    h = math.sqrt(max(l1 * l1 - a * a, 0))
    bend = hint - along * hint.dot(along)
    bend = bend.normalized() if bend.length > 1e-5 else Vector((0, 0, -1))
    return shoulder + along * a + bend * h, shoulder + along * d


def apply_pose(rig, P):
    """Pose the rig. Positions and directions for the arms are given as if the torso were upright;
    they turn and lean with it.
      spine, head   (x, y, z) degrees            jaw, brows    slide up (+) or down (-)
      ball, mic, micfwd   where the microphone's gold ball is, the way it points, the way his knuckles face
      wrist, fingers, palm, shape   his right wrist, the way the fingers point, the way the palm faces, hand shape
      hintL, hintR  the side each elbow bends towards
    """
    pb = rig.pose.bones
    for b in pb:
        b.location, b.rotation_quaternion, b.scale = (0, 0, 0), Quaternion(), (1, 1, 1)
    pb['spine'].rotation_quaternion = turned(rig, 'spine', P['spine'])
    pb['head'].rotation_quaternion = turned(rig, 'head', P['head'])
    pb['jaw'].location = (0, P['jaw'], 0)                 # these bones stand upright: their Y is up
    pb['brows'].location = (0, P['brows'], 0)
    for shape in SHAPES:
        k = 1.0 if shape == P['shape'] else 0.001
        pb[shape + '_R'].scale = (k, k, k)
    bpy.context.view_layer.update()
    carry = pb['spine'].matrix @ rig.data.bones['spine'].matrix_local.inverted()
    turn = carry.to_3x3()
    for s, lr in SIDES:
        f0 = FWD(s)
        rest_hand = hand_frame(s).to_3x3()
        if s > 0:        # the microphone hand: put the gold ball where it is wanted, pointing as wanted
            rot = frame3(turn @ Vector(P['mic']), turn @ Vector(P['micfwd'])) @ frame3(rest_hand @ MIC_AXIS, f0).transposed()
            ball0 = rest_hand @ (Vector((0, -0.34, -0.02)) + MIC_BALL)
            wrist = carry @ Vector(P['ball']) - rot @ ball0
        else:
            rot = frame3(turn @ Vector(P['fingers']), turn @ Vector(P['palm'])) @ frame3(f0, rest_hand @ Vector((0, 0, -1))).transposed()
            wrist = carry @ Vector(P['wrist'])
        shoulder = pb['arm' + lr].matrix.to_translation()
        l1, l2 = (EL(s) - SH(s)).length, (WR(s) - EL(s)).length
        elbow, wrist = reach(shoulder, wrist, l1, l2, turn @ Vector(P['hintL' if s > 0 else 'hintR']))
        set_world_rot(rig, 'arm' + lr, (EL(s) - SH(s)).rotation_difference(elbow - shoulder).to_matrix())
        set_world_rot(rig, 'forearm' + lr, f0.rotation_difference(wrist - elbow).to_matrix())
        set_world_rot(rig, 'hand' + lr, rot)
    return {b.name: (b.location.copy(), b.rotation_quaternion.copy(), b.scale.copy()) for b in pb}


def ease(t):
    return t * t * (3 - 2 * t)


def track(*keys):
    """A value over time from (seconds, value) keys, easing in and out between them.
    Values are numbers, tuples or names (names switch half way between their keys)."""
    def at(t):
        if t <= keys[0][0]:
            return keys[0][1]
        for (t0, v0), (t1, v1) in zip(keys, keys[1:]):
            if t <= t1:
                return blend(v0, v1, ease((t - t0) / (t1 - t0)))
        return keys[-1][1]
    return at


def blend(a, b, k):
    if isinstance(a, str):
        return a if k < 0.5 else b
    if isinstance(a, (int, float)):
        return a + (b - a) * k
    return tuple(blend(x, y, k) for x, y in zip(a, b))


# ---------------------------------------------------------------- the welcome routine
WELCOME_SECONDS = 16


def welcome():
    """The Host opening the show. Returns a function from seconds to a pose for apply_pose."""
    rest_hand = hand_frame(1)
    ball_rest = tuple(rest_hand @ (Vector((0, -0.34, -0.02)) + MIC_BALL))
    mic_rest, fwd_rest = tuple(rest_hand.to_3x3() @ MIC_AXIS), tuple(FWD(1))
    wrist_rest, fingers_rest = tuple(WR(-1)), tuple(FWD(-1))

    # his left hand: where the microphone's gold ball is, the way it points, the way the knuckles face, elbow
    MIC_REST = (ball_rest, mic_rest, fwd_rest, (0.5, 0.4, -1))
    MIC_UP = ((0.55, -1.1, 2.86), (-0.6, 0.45, 0.66), (-0.4, -0.85, 0.3), (1, 0.2, -0.6))        # talking into it
    MIC_WIDE = ((2.75, -0.5, 3.75), (0.25, 0, 1), (0.3, -1, 0), (0.3, 0.6, -1))                   # arms thrown wide
    MIC_CHEST = ((1.0, -1.15, 2.72), (-0.2, -0.2, 0.95), (0, -1, 0), (0.6, 0.4, -1))               # as in the WELCOME picture
    MIC_HIGH = ((2.0, -0.5, 4.35), (0.2, 0, 1), (0.3, -1, 0), (0.5, 0.5, -1))                      # held up in triumph
    mic = track((0, MIC_REST), (0.6, MIC_UP), (3.5, MIC_UP), (4.2, MIC_WIDE), (6.0, MIC_WIDE), (6.8, MIC_UP), (10.4, MIC_UP),
                (10.9, MIC_CHEST), (12.5, MIC_CHEST), (13.2, MIC_HIGH), (14.3, MIC_HIGH), (15.3, MIC_REST), (16, MIC_REST))

    # his right hand: wrist, the way the fingers point, the way the palm faces, elbow
    R_REST = (wrist_rest, fingers_rest, (0, 0, -1), (-0.5, 0.4, -1))
    HELLO_A = ((-1.98, -0.7, 3.35), (-0.4, -0.1, 1), (0, -1, 0), (-0.8, 0.4, -1))                  # a raised hand, palm to the audience
    HELLO_B = ((-1.72, -0.7, 3.4), (0.15, -0.1, 1), (0, -1, 0), (-0.8, 0.4, -1))
    WIDE = ((-2.7, -0.45, 3.3), (-0.8, -0.2, 0.6), (0.35, -0.8, 0.5), (-0.2, 0.7, -1))
    ON_DESK = ((-1.2, -1.35, 2.06), (0.3, -1, 0), (0, 0, -1), (-1, 0.4, -0.6))
    PRESENT = ((-2.75, -0.75, 2.7), (-1, -0.3, 0.05), (0, -0.25, 1), (-0.2, 0.5, -1))               # open hand out towards the entrance
    BECKON = ((-2.55, -0.8, 3.0), (-0.85, -0.2, 0.55), (0.3, -0.3, 1), (-0.2, 0.5, -1))
    WIND_UP = ((-1.75, -1.0, 3.3), (-0.2, -0.8, 0.6), (-0.2, 0.3, -1), (-1, 0.2, -0.6))
    POINT = ((-1.0, -1.72, 2.95), (0.3, -1, 0.0), (-0.25, 0, -1), (-1, 0, -0.7))                   # down the camera
    POINT_BACK = ((-1.12, -1.34, 2.98), (0.3, -1, 0.05), (-0.25, 0, -1), (-1, 0, -0.7))
    PUMP_UP = ((-1.75, -0.6, 3.75), (0, 0.1, 1), (1, 0, 0), (-0.6, 0.3, -1))
    PUMP_DOWN = ((-1.75, -0.7, 3.4), (0, 0, 1), (1, 0, 0), (-0.6, 0.3, -1))
    right = track((0, R_REST), (0.7, R_REST), (1.25, HELLO_A), (1.6, HELLO_B), (1.95, HELLO_A), (2.3, HELLO_B), (2.65, HELLO_A), (3.0, HELLO_B), (3.4, HELLO_A),
                  (4.2, WIDE), (6.0, WIDE), (6.8, ON_DESK), (7.6, ON_DESK), (8.4, PRESENT), (8.9, PRESENT), (9.2, BECKON), (9.5, PRESENT), (9.8, BECKON), (10.1, PRESENT), (10.3, PRESENT),
                  (10.6, WIND_UP), (10.9, POINT), (11.2, POINT), (11.4, POINT_BACK), (11.6, POINT), (11.9, POINT), (12.1, POINT_BACK), (12.3, POINT), (12.5, POINT),
                  (13.2, PUMP_UP), (13.5, PUMP_DOWN), (13.8, PUMP_UP), (14.3, PUMP_UP), (15.3, R_REST), (16, R_REST))
    shape = track((0, 'open'), (10.3, 'open'), (10.9, 'point'), (12.5, 'point'), (13.2, 'fist'), (14.3, 'fist'), (15.3, 'open'), (16, 'open'))

    spine = track((0, (0, 0, 0)), (0.6, (3, 0, 0)), (3.4, (3, 0, 4)), (4.2, (-9, 0, 0)), (6.0, (-8, 0, 0)), (6.8, (9, 0, 6)), (7.6, (8, 0, 5)),
                  (8.4, (2, 3, -26)), (10.3, (2, 3, -28)), (10.9, (11, 0, 3)), (12.5, (10, 0, 2)), (13.2, (-6, 0, 0)), (14.3, (-5, 0, 0)), (15.3, (0, 0, 0)), (16, (0, 0, 0)))
    look = track((0, (0, 0, 0)), (0.6, (-4, 0, 5)), (2.0, (-3, 0, -8)), (3.4, (-4, 0, 6)), (4.2, (-14, 0, 0)), (6.0, (-12, 0, 0)), (6.8, (6, 0, -4)), (7.6, (5, 0, -3)),
                 (8.4, (-3, 0, -30)), (9.0, (-3, 0, -28)), (9.6, (0, 0, 22)), (10.3, (0, 0, 24)), (10.9, (4, 0, -2)), (12.5, (4, 0, -2)), (13.2, (-10, 4, 0)), (14.3, (-8, -4, 0)),
                 (15.2, (0, 0, 0)), (15.5, (7, 0, 0)), (15.85, (0, 0, 0)), (16, (0, 0, 0)))
    talk = track((0, 0), (0.6, 0), (0.75, 1), (3.5, 1), (3.8, 0), (6.7, 0), (6.9, 1), (7.5, 1), (7.7, 0), (8.3, 0), (8.5, 1), (10.2, 1), (10.4, 0),
                 (10.85, 0), (11.0, 1), (12.3, 1), (12.5, 0), (16, 0))
    laugh = track((0, 0), (4.0, 0), (4.3, 1), (5.8, 1), (6.2, 0), (13.0, 0), (13.3, 1), (14.2, 1), (14.6, 0), (16, 0))
    brows = track((0, 0), (0.6, 0.05), (4.2, 0.1), (6.0, 0.1), (6.8, -0.03), (7.6, -0.03), (8.4, 0.08), (10.9, 0.1), (13.2, 0.1), (14.3, 0.08), (15.3, 0), (16, 0))

    def pose(t):
        tau = math.tau
        sp, hd, tk, lg = list(spine(t)), list(look(t)), talk(t), laugh(t)
        sp[0] += 0.7 * math.sin(tau * t / 4) + lg * 1.8 * math.sin(tau * 4 * t)                     # breathing; shaking with laughter
        hd[0] += tk * 2.2 * math.sin(tau * 2 * t) + lg * 2.0 * math.sin(tau * 4 * t + 1)
        hd[2] += tk * 1.5 * math.sin(tau * 1.25 * t)
        syllable = abs(math.sin(math.pi * 3.25 * t)) ** 0.8 * (0.62 + 0.38 * math.sin(tau * 0.8125 * t + 1.3))
        jaw = (JAW_SHUT * 0.8 + (JAW_OPEN - JAW_SHUT) * 0.8 * syllable) * tk
        jaw += (JAW_OPEN * (0.62 + 0.38 * math.sin(tau * 4 * t)) - jaw) * lg
        ball, mic_axis, mic_fwd, hint_l = mic(t)
        wrist, fingers, palm, hint_r = right(t)
        return dict(spine=sp, head=hd, jaw=jaw, brows=brows(t), ball=ball, mic=mic_axis, micfwd=mic_fwd, hintL=hint_l,
                    wrist=wrist, fingers=fingers, palm=palm, hintR=hint_r, shape=shape(t))
    return pose


def bake(rig, pose, seconds):
    """Every frame of a routine, worked out before any action exists (so nothing re-poses the rig meanwhile)."""
    frames, last = [], {}
    for f in range(seconds * FPS + 1):
        values = apply_pose(rig, pose((f % (seconds * FPS)) / FPS))
        for name, (loc, rot, scale) in values.items():
            if name in last and last[name].dot(rot) < 0:
                rot.negate()                                   # the same turn, written so it blends the short way
            last[name] = rot
        frames.append(values)
    return frames


def make_clip(rig, name, frames):
    ad = rig.animation_data_create()
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    ad.action = action
    for f, values in enumerate(frames):
        for pb in rig.pose.bones:
            pb.location, pb.rotation_quaternion, pb.scale = values[pb.name]
            pb.keyframe_insert('location', frame=f)
            pb.keyframe_insert('rotation_quaternion', frame=f)
            if pb.name[:-2] in SHAPES:
                pb.keyframe_insert('scale', frame=f)
    track_ = ad.nla_tracks.new()
    track_.name = name
    track_.strips.new(name, 0, action).name = name
    ad.action = None
    for pb in rig.pose.bones:
        pb.location, pb.rotation_quaternion, pb.scale = (0, 0, 0), Quaternion(), (1, 1, 1)


def main():
    reset_scene()
    bpy.context.scene.render.fps = FPS
    m = mats()
    rig = build_rig()
    parts = desk(m) + body(m) + head(m) + arm(m, 1) + arm(m, -1) + mic_hand(m) + free_hand(m)
    host = assemble(parts, rig)
    routine = welcome()
    make_clip(rig, 'welcome', bake(rig, routine, WELCOME_SECONDS))

    os.makedirs(BLEND_DIR, exist_ok=True)
    os.makedirs(MODEL_DIR, exist_ok=True)
    blend = os.path.join(BLEND_DIR, 'boss_host.blend')
    glb = os.path.join(MODEL_DIR, 'boss_host.glb')
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    bpy.ops.object.select_all(action='DESELECT')
    for o in (rig, host):
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=glb, export_format='GLB', use_selection=True, export_apply=False, export_yup=True,
        export_texcoords=False, export_tangents=False, export_skins=True, export_animations=True,
        export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=True,
        export_def_bones=False, export_cameras=False, export_lights=False)
    print(f'DEAD AIR Host: {triangle_count(host)} triangles, {len(rig.data.bones)} bones, clip welcome {WELCOME_SECONDS} s '
          f'-> {os.path.relpath(blend, ROOT)}, {os.path.relpath(glb, ROOT)} ({os.path.getsize(glb) // 1024} KB)')

    if RENDER:
        rig.animation_data_clear()
        for pb in rig.pose.bones:
            pb.location, pb.rotation_quaternion, pb.scale = (0, 0, 0), Quaternion(), (1, 1, 1)
        # the hand shapes all sit on the wrist in the rest pose: show the fist for the turnaround
        for shape in SHAPES[1:]:
            rig.pose.bones[shape + '_R'].scale = (0.001, 0.001, 0.001)
        views = [('front', 0), ('side', 90), ('back', 180), ('threequarter', -35, 22), ('top', 0, 80)]
        reuse = check_renders('boss_host', views, (0, 0, 2.5), 7.4, size=(560, 560), distance=14)
        for t in (0, 1.25, 1.6, 2.6, 4.6, 7.2, 8.9, 9.8, 10.6, 11.2, 13.2, 15.5):
            apply_pose(rig, routine(t))
            check_renders('boss_host_welcome', [(f'{t:05.2f}'.replace('.', '_'), -12, 6)], (0, 0, 3.0), 7.6, size=(400, 400), distance=14, reuse=reuse)


main()
