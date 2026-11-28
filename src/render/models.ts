// TEMPORARY procedural stand-in models.
// Every shape in this file is placeholder geometry built from primitives so the
// prototype is playable. They are to be replaced by Blender-made GLB assets once
// the concept art is approved (see docs/ASSETS.md). Nothing here is final art.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';


/**
 * Placeholder palette for the 1980s late-night studio look: a dark set lit by
 * neon, with bright toy characters. To be replaced by the approved style guide.
 */
export const PAL = {
  bg: 0x07040f,
  // approved Studio 13 colours (sheets 02, 03, 04, Host sheet, style guide candidate)
  p1: 0x5ec8ff, p2: 0x7cff9e, p1Dark: 0x2e4a7b, p2Dark: 0x2e7d52, armour: 0xfff3d6, armourTrim: 0xe8c89a, belt: 0xffd34d, visor: 0x1a1a1a,
  staff: 0xe83d3d, staffDark: 0x9c2222, accent: 0xff8a00, hazard: 0xffd34d, trim: 0xfff3d6, shadow: 0x5e2e8c, detail: 0x1a1a1a,
  hostSuit: 0x5e2e8c, hostGold: 0xf8a000, hostShirt: 0xfff3d6, hostTrim: 0x2a1447, hostHair: 0x9ea3b0,
  neonPurple: 0xa34dff, neonPink: 0xff2ec9, neonCyan: 0x00e5ff, gold: 0xffc94d, deepPurple: 0x2a0f44, midnight: 0x0b1a3a, studioBlack: 0x0d0d14,
  metal: 0x4c4a5c, metalLight: 0x77758a, metalDark: 0x24222e, seat: 0x4a1c7c, seatDark: 0x2c1050,
  danger: 0xff3b3b, skin: 0xf2b48c, dark: 0x1a1a1a, white: 0xffffff, boot: 0x2a2a30,
};

const tmpColor = new THREE.Color();
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e3 = new THREE.Euler();

interface PartOpts { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number }

/** A primitive, tinted with a flat vertex colour and moved into place. */
export function part(geo: THREE.BufferGeometry, color: number, o: PartOpts = {}): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  e3.set(o.rx || 0, o.ry || 0, o.rz || 0);
  q.setFromEuler(e3);
  m4.compose(new THREE.Vector3(o.x || 0, o.y || 0, o.z || 0), q, new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
  g.applyMatrix4(m4);
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  tmpColor.setHex(color, THREE.SRGBColorSpace);
  for (let i = 0; i < n; i++) { colors[i * 3] = tmpColor.r; colors[i * 3 + 1] = tmpColor.g; colors[i * 3 + 2] = tmpColor.b; }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute('uv');
  return g;
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false)!;
  parts.forEach(p => p.dispose());
  g.computeBoundingSphere();
  return g;
}

const sphere = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const cyl = (rt: number, rb: number, h: number, seg = 12) => new THREE.CylinderGeometry(rt, rb, h, seg);
const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 4, 12);

export function toyMaterial(): THREE.MeshPhongMaterial {
  return new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 55, specular: 0x333333 });
}

function eyes(z: number, y: number, gap: number, r = 0.07): THREE.BufferGeometry[] {
  return [
    part(sphere(r, 8, 6), PAL.dark, { x: -gap, y, z }),
    part(sphere(r, 8, 6), PAL.dark, { x: gap, y, z }),
  ];
}

/** Stand-in staff, coloured from sheet 04. `model` is the asset name in the channel data. */
export function enemyGeometry(model: string): THREE.BufferGeometry {
  const boots = (x: number, r: number, c = PAL.boot) => [
    part(sphere(r, 8, 6), c, { x: -x, y: r * 0.62, z: 0.06, sy: 0.6, sz: 1.4 }),
    part(sphere(r, 8, 6), c, { x, y: r * 0.62, z: 0.06, sy: 0.6, sz: 1.4 }),
  ];
  switch (model) {
    case 'enemy_runner':
      return merge([
        part(capsule(0.3, 0.42), PAL.staff, { y: 0.66, z: 0.05, rx: 0.3 }),         // red tracksuit
        part(box(0.08, 0.7, 0.5), PAL.white, { x: -0.3, y: 0.66, z: 0.05, rx: 0.3 }),  // white side stripes
        part(box(0.08, 0.7, 0.5), PAL.white, { x: 0.3, y: 0.66, z: 0.05, rx: 0.3 }),
        part(sphere(0.29), PAL.skin, { y: 1.22, z: 0.26 }),
        part(sphere(0.3, 10, 6), 0x6b4226, { y: 1.34, z: 0.2, sy: 0.7 }),            // spiky brown hair
        part(new THREE.ConeGeometry(0.1, 0.3, 5), 0x6b4226, { y: 1.6, z: 0.2 }),
        part(new THREE.ConeGeometry(0.1, 0.28, 5), 0x6b4226, { x: -0.16, y: 1.55, z: 0.14, rz: 0.5 }),
        part(new THREE.ConeGeometry(0.1, 0.28, 5), 0x6b4226, { x: 0.16, y: 1.55, z: 0.14, rz: -0.5 }),
        part(cyl(0.3, 0.3, 0.09, 14), PAL.white, { y: 1.33, z: 0.24 }),               // headband
        part(cyl(0.305, 0.305, 0.035, 14), PAL.staff, { y: 1.33, z: 0.24 }),
        ...eyes(0.52, 1.22, 0.11, 0.06),
        part(sphere(0.12, 8, 6), PAL.skin, { x: -0.4, y: 0.7, z: -0.15 }),
        part(sphere(0.12, 8, 6), PAL.skin, { x: 0.4, y: 0.8, z: 0.35 }),
        part(box(0.3, 0.38, 0.05), PAL.trim, { x: 0.42, y: 0.84, z: 0.48, rx: -0.4 }), // clipboard
        ...boots(0.16, 0.16, PAL.white),
      ]);
    case 'enemy_cameraman':
      return merge([
        part(capsule(0.42, 0.45), PAL.staff, { y: 0.75 }),
        part(cyl(0.44, 0.44, 0.5, 14), PAL.detail, { y: 0.42 }),                      // dark trousers
        part(sphere(0.32), PAL.skin, { x: -0.12, y: 1.45 }),
        part(cyl(0.33, 0.34, 0.14), PAL.staff, { x: -0.12, y: 1.68 }),                // cap
        part(box(0.5, 0.05, 0.28), PAL.staff, { x: -0.12, y: 1.62, z: 0.3 }),
        ...eyes(0.28, 1.47, 0.1).map(g => { g.translate(-0.12, 0, 0); return g; }),
        part(box(0.5, 0.44, 0.95), PAL.metalLight, { x: 0.36, y: 1.5, z: 0.15 }),     // big shoulder camera
        part(box(0.3, 0.2, 0.3), PAL.metalDark, { x: 0.36, y: 1.5, z: -0.45 }),       // battery pack
        part(cyl(0.2, 0.24, 0.3, 12), PAL.detail, { x: 0.36, y: 1.5, z: 0.7, rx: Math.PI / 2 }),
        part(sphere(0.15, 10, 8), 0xff2a2a, { x: 0.36, y: 1.5, z: 0.84 }),            // red glowing lens
        part(sphere(0.15, 8, 6), PAL.skin, { x: -0.55, y: 0.8, z: 0.1 }),
        ...boots(0.2, 0.19),
      ]);
    case 'enemy_bouncer':
      return merge([
        part(sphere(0.95, 16, 12), PAL.detail, { y: 1.05, sy: 1.08, sz: 0.88 }),      // black tuxedo
        part(box(0.5, 1.0, 0.2), PAL.white, { y: 1.25, z: 0.74 }),                    // shirt front
        part(box(0.42, 0.16, 0.14), PAL.staff, { y: 1.72, z: 0.8 }),                  // bow tie
        part(sphere(0.38), PAL.skin, { y: 2.2, z: 0.1 }),                             // bald head
        part(box(0.66, 0.15, 0.2), PAL.detail, { y: 2.26, z: 0.42 }),                 // sunglasses
        part(sphere(0.46, 10, 8), PAL.skin, { x: -1.08, y: 1.0, z: 0.45 }),           // enormous fists
        part(sphere(0.46, 10, 8), PAL.skin, { x: 1.08, y: 1.0, z: 0.45 }),
        ...boots(0.4, 0.3, PAL.detail),
      ]);
    case 'enemy_hotpotato':
      return merge([
        part(sphere(0.52, 16, 12), PAL.staff, { y: 0.7 }),                            // red bomb body
        part(cyl(0.535, 0.535, 0.14, 20), PAL.hazard, { y: 0.5 }),                    // hazard belt
        part(sphere(0.15, 8, 6), PAL.white, { x: -0.19, y: 0.9, z: 0.4 }),            // worried eyes
        part(sphere(0.15, 8, 6), PAL.white, { x: 0.19, y: 0.9, z: 0.4 }),
        part(sphere(0.07, 8, 6), PAL.dark, { x: -0.19, y: 0.91, z: 0.53 }),
        part(sphere(0.07, 8, 6), PAL.dark, { x: 0.19, y: 0.91, z: 0.53 }),
        part(cyl(0.16, 0.2, 0.14, 10), PAL.gold, { y: 1.24 }),                        // gold cap
        part(cyl(0.05, 0.05, 0.26, 8), PAL.trim, { y: 1.42, rz: 0.3 }),               // fuse
        part(sphere(0.11, 8, 6), PAL.accent, { x: -0.05, y: 1.56 }),                  // spark
        part(sphere(0.16, 8, 6), PAL.white, { x: -0.6, y: 0.62, z: 0.12 }),           // white gloves
        part(sphere(0.16, 8, 6), PAL.white, { x: 0.6, y: 0.62, z: 0.12 }),
        ...boots(0.22, 0.17, PAL.hazard),                                           // yellow boots
      ]);
    default: // enemy_stagehand
      return merge([
        part(capsule(0.4, 0.42), PAL.staff, { y: 0.78 }),                             // red satin jacket
        part(cyl(0.41, 0.41, 0.42, 14), PAL.detail, { y: 0.4 }),                      // black trousers
        part(box(0.3, 0.3, 0.04), PAL.white, { y: 0.92, z: -0.4 }),                   // "13" back patch
        part(sphere(0.34), PAL.skin, { y: 1.42 }),
        part(cyl(0.36, 0.38, 0.14), PAL.staff, { y: 1.66 }),                          // red and white cap
        part(box(0.5, 0.05, 0.28), PAL.white, { y: 1.6, z: 0.3 }),
        part(box(0.06, 0.2, 0.2), PAL.detail, { x: -0.36, y: 1.44 }),                 // headset
        ...eyes(0.3, 1.45, 0.13),
        part(sphere(0.15, 8, 6), PAL.skin, { x: -0.52, y: 0.8, z: 0.15 }),
        part(sphere(0.15, 8, 6), PAL.skin, { x: 0.52, y: 0.8, z: 0.15 }),
        part(cyl(0.04, 0.04, 1.5, 6), PAL.metalLight, { x: 0.52, y: 1.3, z: 0.5, rx: 0.9 }), // boom pole
        part(capsule(0.12, 0.2), PAL.metalDark, { x: 0.52, y: 1.78, z: 1.1, rx: 0.9 }),      // boom microphone
        ...boots(0.2, 0.19),
      ]);
  }
}

export interface PlayerModel {
  root: THREE.Group;
  body: THREE.Mesh;
  legL: THREE.Mesh; legR: THREE.Mesh;
  shield: THREE.Mesh;
  ring: THREE.Mesh;
}

/** Stand-in contestant in the approved colours (sheets 02 and 03): cream armour over a blue or green suit. */
export function playerModel(color: number, dark: number): PlayerModel {
  const mat = toyMaterial();
  const root = new THREE.Group();
  const bodyGeo = merge([
    part(capsule(0.38, 0.4), color, { y: 0.82 }),                                 // suit
    part(box(0.34, 0.3, 0.06), PAL.white, { y: 0.98, z: 0.37 }),                  // number plate
    part(cyl(0.4, 0.4, 0.1, 14), PAL.detail, { y: 0.58 }),                        // belt
    part(box(0.2, 0.14, 0.08), PAL.belt, { y: 0.58, z: 0.38 }),                   // buckle
    part(sphere(0.25, 10, 8), PAL.armour, { x: -0.46, y: 1.12, sy: 0.7 }),        // shoulder pads
    part(sphere(0.25, 10, 8), PAL.armour, { x: 0.46, y: 1.12, sy: 0.7 }),
    part(sphere(0.4), PAL.armour, { y: 1.5 }),                                    // helmet
    part(box(0.16, 0.5, 0.82), color, { y: 1.62, sy: 1 }),                        // centre stripe
    part(cyl(0.14, 0.14, 0.84, 10), color, { y: 1.46, rz: Math.PI / 2 }),         // ear discs
    part(sphere(0.33, 12, 8), PAL.visor, { y: 1.46, z: 0.15, sy: 0.6 }),          // visor
    part(sphere(0.17, 8, 6), PAL.armour, { x: -0.52, y: 0.8, z: 0.2 }),           // mitten fists
    part(sphere(0.17, 8, 6), PAL.armour, { x: 0.46, y: 0.88, z: 0.44 }),
    part(box(0.2, 0.26, 0.85), dark, { x: 0.42, y: 0.94, z: 0.66 }),              // blaster
    part(cyl(0.09, 0.09, 0.3, 8), PAL.belt, { x: 0.42, y: 0.94, z: 1.14, rx: Math.PI / 2 }),
  ]);
  const body = new THREE.Mesh(bodyGeo, mat);
  body.castShadow = true;
  const legGeo = merge([
    part(cyl(0.13, 0.13, 0.36, 8), color, { y: -0.18 }),
    part(sphere(0.22, 8, 6), PAL.armour, { y: -0.34, z: 0.07, sy: 0.7, sz: 1.4 }), // big boots
  ]);
  const legL = new THREE.Mesh(legGeo, mat); legL.position.set(-0.18, 0.5, 0); legL.castShadow = true;
  const legR = new THREE.Mesh(legGeo, mat); legR.position.set(0.18, 0.5, 0); legR.castShadow = true;
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(1.0, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0x5ea8ff, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  shield.position.y = 0.9;
  shield.visible = false;
  // floor marker: a ring with a pointer showing where the contestant is aiming
  const ringGeo = new THREE.RingGeometry(0.82, 1.0, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const tip = new THREE.BufferGeometry();
  tip.setAttribute('position', new THREE.Float32BufferAttribute([-0.3, 0, 1.08, 0.3, 0, 1.08, 0, 0, 1.55], 3));
  tip.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  tip.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  const ring = new THREE.Mesh(
    mergeGeometries([ringGeo.toNonIndexed(), tip], false)!,
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }),
  );
  ring.position.y = 0.04;
  root.add(body, legL, legR, shield);
  return { root, body, legL, legR, shield, ring };
}

export interface BossModel { root: THREE.Group; head: THREE.Mesh; armL: THREE.Mesh; armR: THREE.Mesh; base: THREE.Mesh; mats: THREE.MeshPhongMaterial[] }

/** Stand-in Host at his hover desk, in the approved colours: silver hair, sunglasses, purple and gold. */
export function bossModel(): BossModel {
  const mat = toyMaterial();
  const root = new THREE.Group();
  const baseParts = [
    part(cyl(2.5, 2.2, 1.0, 28), PAL.hostTrim, { y: 0.95 }),                     // desk body
    part(cyl(2.58, 2.58, 0.16, 28), PAL.hostGold, { y: 1.5 }),                   // gold rim
    part(cyl(2.3, 2.3, 0.14, 28), PAL.hostSuit, { y: 1.6 }),                     // desk top
    part(cyl(2.3, 2.1, 0.12, 28), PAL.hostGold, { y: 0.44 }),
    part(cyl(1.5, 1.9, 0.3, 24), PAL.metalDark, { y: 0.26 }),                    // hover unit
    part(box(1.9, 0.62, 0.1), PAL.detail, { y: 1.0, z: 2.38 }),                  // front screen
    part(box(1.2, 1.5, 0.3), PAL.hostSuit, { y: 2.1, z: -1.5 }),                 // chair back
    part(capsule(0.85, 0.6), PAL.hostSuit, { y: 2.3, z: -0.2 }),                 // suit
    part(box(0.46, 0.9, 0.3), PAL.hostShirt, { y: 2.4, z: 0.52 }),               // shirt front
    part(box(0.24, 1.0, 0.24), PAL.hostGold, { x: -0.36, y: 2.5, z: 0.5, rz: 0.2 }), // gold lapels
    part(box(0.24, 1.0, 0.24), PAL.hostGold, { x: 0.36, y: 2.5, z: 0.5, rz: -0.2 }),
    part(box(0.6, 0.24, 0.2), PAL.hostSuit, { y: 3.0, z: 0.62 }),                // purple bow tie
    part(cyl(0.04, 0.04, 0.8, 6), PAL.metalLight, { x: -1.5, y: 2.0, z: 1.2, rz: 0.3 }),   // desk microphones
    part(sphere(0.12, 8, 6), PAL.metalLight, { x: -1.62, y: 2.4, z: 1.2 }),
    part(cyl(0.04, 0.04, 0.8, 6), PAL.metalLight, { x: 1.5, y: 2.0, z: 1.2, rz: -0.3 }),
    part(sphere(0.12, 8, 6), PAL.hostGold, { x: 1.62, y: 2.4, z: 1.2 }),
  ];
  const base = new THREE.Mesh(merge(baseParts), mat);
  base.castShadow = true;
  const head = new THREE.Mesh(merge([
    part(sphere(0.95, 20, 14), PAL.skin, { y: 0 }),
    part(sphere(0.8, 14, 10), PAL.hostHair, { y: 0.62, z: -0.12, sx: 1.2, sy: 0.75, sz: 1.25 }), // swept-back silver hair
    part(sphere(0.5, 10, 8), PAL.hostHair, { y: 0.95, z: 0.35, sx: 1.3, sy: 0.6 }),
    part(box(1.4, 0.36, 0.22), PAL.detail, { y: 0.14, z: 0.86 }),                // black sunglasses
    part(box(1.0, 0.3, 0.2), PAL.white, { y: -0.42, z: 0.8 }),                   // grin
    part(box(1.04, 0.045, 0.22), PAL.dark, { y: -0.42, z: 0.8 }),
  ]), mat);
  head.position.set(0, 3.85, 0.0);
  head.castShadow = true;
  const armGeo = merge([
    part(capsule(0.3, 1.0), PAL.hostSuit, { z: 0.6, rx: Math.PI / 2 }),
    part(sphere(0.36, 10, 8), PAL.skin, { z: 1.4 }),
    part(cyl(0.09, 0.09, 0.7, 8), PAL.detail, { y: 0.3, z: 1.45 }),               // gold glitter microphone
    part(sphere(0.2, 10, 8), PAL.hostGold, { y: 0.72, z: 1.45 }),
  ]);
  const armL = new THREE.Mesh(armGeo, mat); armL.position.set(-1.25, 2.5, 0.1); armL.castShadow = true;
  const armR = new THREE.Mesh(armGeo, mat); armR.position.set(1.25, 2.5, 0.1); armR.castShadow = true;
  root.add(base, head, armL, armR);
  return { root, head, armL, armR, base, mats: [mat] };
}

/** Stand-in pick-ups (sheet 08). `key` is a pick-up kind, or "weapon:<id>". */
export function pickupGeometry(key: string): THREE.BufferGeometry {
  const gun = (body: number, extra: THREE.BufferGeometry[]) => merge([
    part(box(0.28, 0.3, 1.1), body, { y: 0.6 }),
    part(box(0.2, 0.34, 0.26), PAL.belt, { y: 0.4, z: -0.3, rx: 0.3 }),             // grip
    part(box(0.3, 0.12, 0.5), PAL.belt, { y: 0.78, z: 0.05 }),
    ...extra,
  ]);
  switch (key) {
    case 'token': return merge([                                                 // rating token: a little purple TV
      part(box(0.7, 0.52, 0.4), PAL.neonPurple, { y: 0.4 }),
      part(box(0.54, 0.38, 0.05), 0x7fe8ff, { y: 0.42, z: 0.2 }),
      part(box(0.11, 0.38, 0.06), 0xffe14a, { x: -0.16, y: 0.42, z: 0.2 }),
      part(box(0.11, 0.38, 0.06), 0xff5fc8, { x: 0.05, y: 0.42, z: 0.2 }),
      part(box(0.11, 0.38, 0.06), 0x6dff8a, { x: 0.2, y: 0.42, z: 0.2 }),
      part(cyl(0.02, 0.02, 0.34, 5), PAL.metalLight, { x: -0.12, y: 0.8, rz: 0.5 }),
      part(cyl(0.02, 0.02, 0.34, 5), PAL.metalLight, { x: 0.12, y: 0.8, rz: -0.5 }),
    ]);
    case 'star': {
      const pts: THREE.BufferGeometry[] = [part(cyl(0.3, 0.3, 0.16, 10), PAL.gold, { y: 0.55, rx: Math.PI / 2 })];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        pts.push(part(new THREE.ConeGeometry(0.2, 0.42, 4), PAL.gold, { x: Math.sin(a) * 0.42, y: 0.55 + Math.cos(a) * 0.42, rz: -a, sz: 0.4 }));
      }
      return merge(pts);
    }
    case 'life': return merge([
      part(sphere(0.28, 10, 8), 0xff4f7d, { x: -0.18, y: 0.7 }),
      part(sphere(0.28, 10, 8), 0xff4f7d, { x: 0.18, y: 0.7 }),
      part(new THREE.ConeGeometry(0.45, 0.55, 4), 0xff4f7d, { y: 0.36, rx: Math.PI, ry: Math.PI / 4, sz: 0.6 }),
    ]);
    case 'shield': return merge([
      part(cyl(0.42, 0.42, 0.16, 6), 0x3f8cff, { y: 0.62, rx: Math.PI / 2 }),
      part(new THREE.ConeGeometry(0.42, 0.4, 6), 0x3f8cff, { y: 0.28, rx: Math.PI, sz: 0.2 }),
      part(sphere(0.16, 8, 6), PAL.white, { y: 0.62, z: 0.1, sz: 0.5 }),
    ]);
    case 'speed': return merge([
      part(box(0.24, 0.5, 0.12), PAL.hazard, { x: 0.08, y: 0.84, rz: -0.5 }),
      part(box(0.24, 0.5, 0.12), PAL.accent, { x: -0.08, y: 0.46, rz: -0.5 }),
    ]);
    case 'power': return merge([                                                 // clapperboard
      part(box(0.8, 0.5, 0.1), PAL.neonPurple, { y: 0.45 }),
      part(box(0.82, 0.14, 0.12), PAL.white, { y: 0.8, rz: 0.12 }),
      part(new THREE.ConeGeometry(0.16, 0.24, 3), PAL.white, { y: 0.45, z: 0.07, rz: -Math.PI / 2, sz: 0.3 }),
    ]);
    case 'medkit': return merge([
      part(box(0.78, 0.52, 0.42), 0xff3f8c, { y: 0.4 }),
      part(box(0.4, 0.13, 0.44), PAL.white, { y: 0.4 }),
      part(box(0.13, 0.36, 0.44), PAL.white, { y: 0.4 }),
      part(box(0.3, 0.08, 0.1), 0xff3f8c, { y: 0.72 }),
    ]);
    case 'crate': return merge([                                                 // mystery crate: purple with gold corners
      part(box(0.95, 0.85, 0.95), PAL.shadow, { y: 0.48 }),
      part(box(1.02, 0.14, 1.02), PAL.gold, { y: 0.1 }),
      part(box(1.02, 0.14, 1.02), PAL.gold, { y: 0.86 }),
      part(box(0.3, 0.36, 0.03), PAL.gold, { y: 0.5, z: 0.49 }),
      part(box(0.03, 0.36, 0.3), PAL.gold, { y: 0.5, x: 0.49 }),
      part(box(0.03, 0.36, 0.3), PAL.gold, { y: 0.5, x: -0.49 }),
      part(box(0.3, 0.36, 0.03), PAL.gold, { y: 0.5, z: -0.49 }),
    ]);
    case 'weapon:showgun': return gun(PAL.shadow, [part(cyl(0.2, 0.2, 0.5, 12), PAL.belt, { y: 0.42, z: 0.22, rz: Math.PI / 2 })]);
    case 'weapon:launcher': return gun(PAL.shadow, [part(cyl(0.3, 0.2, 0.5, 14), PAL.detail, { y: 0.6, z: 0.75, rx: Math.PI / 2 }), part(sphere(0.2, 10, 8), 0xffe9a0, { y: 0.6, z: 0.98 })]);
    case 'weapon:buzzsaw': return gun(PAL.shadow, [part(cyl(0.45, 0.45, 0.06, 20), 0xd9a8ff, { y: 0.6, z: 0.85, rz: Math.PI / 2 })]);
    default: return gun(PAL.shadow, [part(cyl(0.07, 0.07, 0.4, 8), PAL.detail, { y: 0.6, z: 0.72, rx: Math.PI / 2 })]);
  }
}
