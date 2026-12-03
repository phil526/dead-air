// The Blender-built contestant (tools/blender/char_contestant.py -> assets/models/char_contestant.glb).
// One rig and body serve both contestants; contestant 2 swaps to the C2 materials and its own extras.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import glbData from '../../assets/models/packed/char_contestant.glb?inline';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadGLB } from './glb';
import { PAL, merge, part, toyMaterial } from './models';

export const loadContestant = (): Promise<GLTF> => loadGLB(glbData);

export interface ContestantState {
  moving: number;        // 0..1
  moveAngle: number;     // direction of travel, radians (0 = +Z), only read while moving
  aimAngle: number;
  dashing: boolean;
  dashAngle: number;
  firing: boolean;
  alive: boolean;
}

const UP = new THREE.Vector3(0, 1, 0);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Contestant {
  readonly root = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private idle: THREE.AnimationAction;
  private run: THREE.AnimationAction;
  private dodge: THREE.AnimationAction;
  private knockout: THREE.AnimationAction;
  private fire: THREE.AnimationAction;
  private hitAction: THREE.AnimationAction;
  private hips: THREE.Object3D;
  private chest: THREE.Object3D;
  private twist = 0;
  private runDir = 1;
  private wasFiring = false;
  private wasDashing = false;
  private wasAlive = true;
  private facing = 0;
  private holder: THREE.Group | null = null;
  private standIn: THREE.Mesh | null = null;
  private weapons = new Map<string, THREE.Mesh>();
  private weaponId = '';

  /** index 0 is contestant 1 (sheet 02), index 1 is contestant 2 (sheet 03). */
  constructor(gltf: GLTF, index: number) {
    const scene = cloneSkinned(gltf.scene);
    this.root.add(scene);

    // The body and this contestant's extras become one skinned mesh, with each part's material
    // colour baked into vertex colours: one draw call per contestant instead of nine.
    const colours = new Map<string, THREE.Color>();
    const skinned: THREE.SkinnedMesh[] = [];
    scene.traverse(o => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      skinned.push(mesh);
      const m = mesh.material as THREE.MeshStandardMaterial;
      colours.set(m.name, m.color);
    });
    const variant = index === 0 ? '_C1_' : '_C2_';
    const owner = (o: THREE.Object3D): string => /DA_Char_Contestant_/.test(o.name) ? o.name : o.parent ? owner(o.parent) : '';
    const parts: THREE.BufferGeometry[] = [];
    for (const mesh of skinned) {
      const who = owner(mesh);
      if (!/Body/.test(who) && !who.includes('Extras' + (index + 1))) continue;
      const name = (mesh.material as THREE.Material).name;
      const c = colours.get(name.replace(/_C\d_/, variant)) || colours.get(name)!;
      const g = mesh.geometry.clone();
      for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'skinIndex', 'skinWeight'].includes(key)) g.deleteAttribute(key);
      const n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      parts.push(g);
    }
    const first = skinned[0];
    const body = new THREE.SkinnedMesh(mergeGeometries(parts, false)!, new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x30303a }));
    body.name = 'DA_Char_Contestant_Merged';
    body.bind(first.skeleton, first.bindMatrix);
    body.castShadow = true;
    body.frustumCulled = false;        // skinned bounds do not follow the pose
    const home = scene.getObjectByName('DA_Char_Contestant_Body')!;
    home.parent!.add(body);
    for (const mesh of skinned) mesh.removeFromParent();
    parts.forEach(g => g.dispose());

    this.hips = scene.getObjectByName('hips')!;
    this.chest = scene.getObjectByName('chest')!;

    // the weapon rides the `weapon` bone; its holder cancels the bone's rest orientation so that
    // a weapon model built pointing +Z with +Y up sits level in the contestant's hands
    const bone = scene.getObjectByName('weapon');
    if (bone) {
      scene.updateMatrixWorld(true);
      const holder = new THREE.Group();
      holder.quaternion.copy(bone.getWorldQuaternion(new THREE.Quaternion())).invert();
      bone.add(holder);
      this.holder = holder;
      this.standIn = weaponStandIn(index);
      holder.add(this.standIn);
    }

    this.mixer = new THREE.AnimationMixer(scene);
    const clip = (name: string) => gltf.animations.find(c => c.name === name)!;
    const additive = (name: string) => THREE.AnimationUtils.makeClipAdditive(clip(name).clone());
    this.idle = this.mixer.clipAction(clip('idle'));
    this.run = this.mixer.clipAction(clip('run'));
    this.dodge = this.mixer.clipAction(clip('dodge'));
    this.knockout = this.mixer.clipAction(clip('knockout'));
    this.fire = this.mixer.clipAction(additive('fire'));
    this.hitAction = this.mixer.clipAction(additive('hit'));
    for (const a of [this.dodge, this.knockout, this.fire, this.hitAction]) { a.setLoop(THREE.LoopOnce, 1); }
    this.knockout.clampWhenFinished = true;
    this.fire.blendMode = this.hitAction.blendMode = THREE.AdditiveAnimationBlendMode;
    this.idle.play();
    this.run.play();
    this.run.setEffectiveWeight(0);
  }

  /** A Blender-built weapon this contestant can hold: built pointing +Z, top up, held at its origin. */
  addWeapon(id: string, geometry: THREE.BufferGeometry, scale = 1) {
    if (!this.holder || this.weapons.has(id)) return;
    const mesh = new THREE.Mesh(geometry, toyMaterial());
    mesh.scale.setScalar(scale);
    mesh.castShadow = true;
    mesh.visible = false;
    this.holder.add(mesh);
    this.weapons.set(id, mesh);
    const now = this.weaponId;
    this.weaponId = '';
    this.setWeapon(now);
  }

  /** Shows the model of the weapon being carried, or the stand-in block while that weapon has no model. */
  setWeapon(id: string) {
    if (id === this.weaponId) return;
    this.weaponId = id;
    const model = this.weapons.get(id);
    for (const [key, mesh] of this.weapons) mesh.visible = key === id;
    if (this.standIn) this.standIn.visible = !model;
  }

  /** Flinch (called when the contestant takes a hit). */
  hit() { this.hitAction.reset().play(); }

  update(dt: number, s: ContestantState) {
    if (s.alive && !this.wasAlive) { this.knockout.stop(); this.idle.reset().play(); this.run.reset().play(); }
    if (!s.alive && this.wasAlive) { this.dodge.stop(); this.knockout.reset().play(); }
    this.wasAlive = s.alive;

    if (s.alive) {
      if (s.dashing && !this.wasDashing) { this.dodge.reset(); this.dodge.timeScale = 1.35; this.dodge.play(); }
      this.wasDashing = s.dashing;
      const rolling = this.dodge.isRunning();
      if (s.firing && !this.wasFiring && !rolling) this.fire.reset().play();
      this.wasFiring = s.firing;

      // legs follow the direction of travel, the upper body keeps the aim
      let rel = s.moving > 0.1 ? wrap(s.moveAngle - s.aimAngle) : 0;
      let dir = 1;
      if (Math.abs(rel) > Math.PI * 0.58) { rel = wrap(rel + Math.PI); dir = -1; }   // back-pedal
      const k = 1 - Math.exp(-dt * 14);
      this.twist += wrap(rel - this.twist) * k;
      this.runDir += (dir - this.runDir) * k;
      this.run.timeScale = (0.9 + s.moving * 0.55) * (this.runDir >= 0 ? 1 : -1);
      const w = rolling ? 0 : s.moving;
      this.run.setEffectiveWeight(w);
      this.idle.setEffectiveWeight(rolling ? 0 : 1 - w);
      this.dodge.setEffectiveWeight(rolling ? 1 : 0);
      this.knockout.setEffectiveWeight(0);
      this.facing = rolling ? s.dashAngle : s.aimAngle;
    } else {
      this.idle.setEffectiveWeight(0); this.run.setEffectiveWeight(0); this.dodge.setEffectiveWeight(0);
      this.knockout.setEffectiveWeight(1);
    }
    this.root.rotation.y = this.facing;
    this.mixer.update(dt);
    if (s.alive && !this.dodge.isRunning() && Math.abs(this.twist) > 0.001) {
      this.hips.rotateOnAxis(UP, this.twist);
      this.chest.rotateOnAxis(UP, -this.twist);
    }
  }
}

/** TEMPORARY stand-in weapon (the approved weapons have no turnarounds yet). Grip at the origin, pointing +Z. */
function weaponStandIn(index: number): THREE.Mesh {
  const dark = index === 0 ? PAL.p1Dark : PAL.p2Dark;
  const mesh = new THREE.Mesh(merge([
    part(new THREE.BoxGeometry(0.17, 0.2, 0.62), dark, { y: 0.03, z: 0.2 }),
    part(new THREE.BoxGeometry(0.1, 0.2, 0.12), PAL.detail, { y: -0.12, z: -0.02 }),
    part(new THREE.CylinderGeometry(0.075, 0.075, 0.2, 10), PAL.belt, { y: 0.04, z: 0.58, rx: Math.PI / 2 }),
  ]), toyMaterial());
  mesh.castShadow = true;
  return mesh;
}
