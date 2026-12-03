// Draws the simulation with Three.js. Reads the World each frame; never changes it.
// Everything channel-specific (which staff, which weapons, where the hazards
// are) is read from world.channel, so a new studio needs no changes here.
import * as THREE from 'three';
import { rayToWall } from '../sim/arena';
import type { Reaction } from '../sim/channel';
import { enemyOf } from '../sim/channel';
import { ENEMY_TUNE, HAZARD_TUNE } from '../sim/config';
import type { GameEvent } from '../sim/types';
import type { World } from '../sim/world';
import { buildArena, MARQUEE_Y, type Arena, type SetKit } from './arena';
import { CONFETTI, Fx } from './fx';
import { Contestant, loadContestant } from './contestant';
import { bakedGeometry, loadGLB, pivotGeometry } from './glb';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Glow } from './glow';
import { HostRig } from './host';
import flameJetData from '../../assets/models/packed/hazard_flame_jet.glb?inline';
import sawData from '../../assets/models/packed/hazard_saw.glb?inline';
import pickupData from '../../assets/models/packed/pickups.glb?inline';
import enemyData from '../../assets/models/packed/enemies.glb?inline';
import bossData from '../../assets/models/packed/boss_host.glb?inline';
import weaponData from '../../assets/models/packed/weapons.glb?inline';
import setData from '../../assets/models/packed/env_studio13.glb?inline';
import shellData from '../../assets/models/packed/env_shell.glb?inline';
import showgunData from '../../assets/models/packed/wpn_showgun.glb?inline';
import { PAL, bossModel, enemyGeometry, merge, part, pickupGeometry, playerModel, toyMaterial, type BossModel, type PlayerModel } from './models';

export type Quality = 'low' | 'medium' | 'high';

/** Glow colour under each pick-up (sheet 08). */
/** Pick-ups built in Blender (tools/blender/pickups.py): the game's name for each, and its object in pickups.glb. */
/** Channel data's enemy model name to the Blender object (each has an _A and a _B walking pose). */
const ENEMY_MODELS: Record<string, string> = {
  enemy_stagehand: 'DA_Enemy_Stagehand', enemy_runner: 'DA_Enemy_Runner', enemy_cameraman: 'DA_Enemy_Cameraman',
  enemy_bouncer: 'DA_Enemy_Bouncer', enemy_hotpotato: 'DA_Enemy_HotPotato',
};
const PICKUP_MODELS: Record<string, string> = {
  token: 'DA_Pickup_Token', star: 'DA_Pickup_Star', life: 'DA_Pickup_Life', shield: 'DA_Pickup_Shield',
  speed: 'DA_Pickup_Speed', power: 'DA_Pickup_Power', medkit: 'DA_Pickup_Medkit', crate: 'DA_Pickup_Crate',
};
const FLAT_PICKUPS = new Set(['star', 'life', 'shield', 'speed', 'power']);
const PICKUP_GLOW: Record<string, number> = {
  token: 0xb06bff, star: 0xffc94d, life: 0xff4f7d, shield: 0x4f9bff, speed: 0xffd34d, power: 0xc77dff,
  medkit: 0xff5fa8, crate: 0xffc94d, weapon: 0xffffff,
};
export const PLAYER_COLORS = [PAL.p1, PAL.p2];
const PLAYER_DARK = [PAL.p1Dark, PAL.p2Dark];
const SHOT_RIM = [0x1f8fff, 0x18c765];

const dummy = new THREE.Object3D();
const col = new THREE.Color();
const v3 = new THREE.Vector3();
/**
 * The approved camera: fixed, pitched 55 degrees from straight down, which is 35
 * degrees above the floor. That reading of the brief's "55-degree camera" is the one
 * that reproduces the approved gameplay mock-up (sheet 13), where a square floor
 * tile is drawn about half as deep as it is wide.
 */
const CAMERA_PITCH = 55;
const TILT = ((90 - CAMERA_PITCH) * Math.PI) / 180;
/** Characters are drawn a little larger than their collision size so they read on small screens. */
const CHAR = 1.28;
const MAX_SHOTS = 700;
const MAX_BARS = 72;

interface FloatText { el: HTMLDivElement; x: number; y: number; z: number; age: number; life: number }
type Inst = THREE.InstancedMesh;

function inst(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, shadow = false): Inst {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.castShadow = shadow;
  m.frustumCulled = false;
  m.count = 0;
  m.setColorAt(0, col.set(1, 1, 1));
  return m;
}
function flush(m: Inst, n: number) {
  m.count = n;
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
}
const flat = (color: number, opacity = 1, additive = false) => new THREE.MeshBasicMaterial({
  color, transparent: opacity < 1 || additive, opacity, depthWrite: false, toneMapped: false,
  blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide,
});

/** A flat pie slice on the floor from angle a0 to a1 (angles as the simulation measures them: 0 = +Z). */
function sector(len: number, a0: number, a1: number): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(len, 20, a0 - Math.PI / 2, a1 - a0);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** White lightning bolts on a clear background, one per floor tile; tinted by the material. */
function zapTexture(cols: number, rows: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = cols * 96; c.height = rows * 96;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#fff'; g.fillStyle = '#fff';
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = i * 96, y = j * 96;
    g.globalAlpha = 0.28; g.fillRect(x + 5, y + 5, 86, 86);
    g.globalAlpha = 1; g.lineWidth = 6; g.strokeRect(x + 6, y + 6, 84, 84);
    g.save(); g.translate(x + 48, y + 48); g.scale(58, 58);
    g.beginPath(); g.moveTo(0.1, -0.5); g.lineTo(-0.28, 0.06); g.lineTo(-0.02, 0.06); g.lineTo(-0.12, 0.5); g.lineTo(0.28, -0.1); g.lineTo(0.02, -0.1); g.closePath(); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const v2 = new THREE.Vector2();

export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(46, 1, 1, 300);
  readonly fx = new Fx();
  quality: Quality;
  /** What the Host is doing on the studio monitors. */
  reaction: Reaction = 'welcome';
  /** True during a commercial break (the monitors show the STAY TUNED card). */
  onBreak = false;
  /** Show the P1 / P2 tags and RELOADING labels (off while the show is only a backdrop). */
  labels = true;
  /** Draw calls and triangles of the last frame, mirror pass included. */
  stats = { calls: 0, triangles: 0 };
  /** Neon glow (Medium and High graphics only; the Options screen can turn it off). */
  glowOn = true;
  glow: Glow | null = null;
  private arena: Arena | null = null;
  private arenaKey = '';
  private arenaDef = { hw: 15, hh: 9.5, chamfer: 5, stage: { x: 0, z: -14, r: 4.4 } } as World['channel']['arena'];
  private sun: THREE.DirectionalLight;
  private camBase = new THREE.Vector3();
  private camTarget = new THREE.Vector3(0, 0, -2);
  private follow = new THREE.Vector3();
  private channelGroup = new THREE.Group();
  private enemyMeshes: Record<string, Inst> = {};
  /** The second walking pose of each kind of staff (empty until the Blender models are in). */
  private enemyMeshesB: Record<string, Inst> = {};
  private enemyGeo: Record<string, [THREE.BufferGeometry, THREE.BufferGeometry]> = {};
  private enemyDefs: World['channel']['enemies'] = [];
  private pickupMeshes: Record<string, Inst> = {};
  private pickupGeo: Record<string, THREE.BufferGeometry> = {};
  /** Blender-built weapons, by weapon id, as held in the hand. */
  private weaponGeo: Record<string, THREE.BufferGeometry> = {};
  private pickupRings: Inst;
  private bullets: Inst;
  private bulletRims: Inst;
  private discs: Inst;
  private barBack: Inst;
  private barFill: Inst;
  private crates: Inst;
  private dropRings: Inst;
  private players: PlayerModel[] = [];
  private tags: HTMLDivElement[] = [];
  private reloads: HTMLDivElement[] = [];
  private boss: BossModel;
  private bossHeadY = 3.85;
  /** The Blender-built Host on his skeleton, once loaded; the stand-in shows until then. */
  private host: HostRig | null = null;
  /** True on the intro screen: the Host plays his welcome routine at his desk. */
  hosting = false;
  private hostOnAir = false;
  /** The Blender-built set pieces, once loaded. */
  private setKit: SetKit = {};
  private lastWorld: World | null = null;
  private beam: THREE.Mesh;
  private zapMeshes: THREE.Mesh[] = [];
  private sawMeshes: THREE.Group[] = [];
  private nozzles: THREE.Mesh[] = [];
  private sawSpins: { mesh: THREE.Mesh; radius: number }[] = [];
  private jetBases: THREE.Mesh[] = [];
  /** Blender-built hazard parts (tools/blender/hazards.py), once loaded. */
  private hazardGeo: { saw: THREE.BufferGeometry; jetBase: THREE.BufferGeometry; jetNozzle: THREE.BufferGeometry } | null = null;
  private flameWarns: THREE.Mesh[] = [];
  private lines: THREE.Mesh[] = [];
  private lineUsed = 0;
  private texts: FloatText[] = [];
  private textLayer: HTMLElement;
  private walk = [0, 0];
  /** The Blender-built contestants, once loaded; the stand-in shows until then. */
  private rigs: (Contestant | null)[] = [null, null];
  private downT = [0, 0];
  private frame = 0;
  private confetti = 0;
  private raycaster = new THREE.Raycaster();
  private aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9);
  private worldGroup = new THREE.Group();
  private doorGlows: { id: string; mesh: THREE.Mesh; k: number }[] = [];

  /** Called when the browser takes the picture away (out of graphics memory), and when it gives it back. */
  onPictureLost: () => void = () => {};
  onPictureBack: () => void = () => {};

  constructor(canvas: HTMLCanvasElement, textLayer: HTMLElement, quality: Quality) {
    this.quality = quality;
    this.textLayer = textLayer;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' });
    // A console or phone that runs out of graphics memory drops the picture; say so instead of freezing.
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.onPictureLost(); });
    canvas.addEventListener('webglcontextrestored', () => this.onPictureBack());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    this.scene.background = new THREE.Color(PAL.bg);
    this.scene.fog = new THREE.Fog(PAL.bg, 60, 130);

    // A dark studio: soft purple fill, one warm key light that casts the shadows,
    // and pink and cyan rim lights. No per-object lights.
    this.scene.add(new THREE.HemisphereLight(0xcdbcff, 0x35186a, 1.15));
    this.sun = new THREE.DirectionalLight(0xfff1dc, 1.7);
    this.sun.position.set(-8, 24, 12);
    this.sun.target.position.set(0, 0, -1);
    const sc = this.sun.shadow.camera;
    sc.left = -20; sc.right = 20; sc.top = 15; sc.bottom = -15; sc.near = 2; sc.far = 60;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    const pink = new THREE.DirectionalLight(PAL.neonPink, 0.5);
    pink.position.set(16, 7, -8);
    const cyan = new THREE.DirectionalLight(PAL.neonCyan, 0.4);
    cyan.position.set(-16, 7, -8);
    this.scene.add(this.sun, this.sun.target, pink, cyan);
    this.scene.add(this.worldGroup, this.fx.group);
    this.worldGroup.add(this.channelGroup);

    const ringGeo = new THREE.RingGeometry(0.62, 0.8, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.pickupRings = inst(ringGeo, flat(0xffffff, 0.85), 96);

    const bulletGeo = new THREE.SphereGeometry(1, 10, 8);
    this.bullets = inst(bulletGeo, new THREE.MeshBasicMaterial({ toneMapped: false }), MAX_SHOTS);
    this.bulletRims = inst(bulletGeo, new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.BackSide }), MAX_SHOTS);
    // Buzzsaw Cannon discs
    const teeth: THREE.BufferGeometry[] = [part(new THREE.CylinderGeometry(0.8, 0.8, 0.1, 14), 0xe9dcff, {}), part(new THREE.CylinderGeometry(0.3, 0.3, 0.14, 10), PAL.neonPurple, {})];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      teeth.push(part(new THREE.ConeGeometry(0.22, 0.4, 3), 0xffffff, { x: Math.cos(a) * 0.9, z: Math.sin(a) * 0.9, rz: -Math.PI / 2, ry: -a + 0.6, sz: 0.3 }));
    }
    this.discs = inst(merge(teeth), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), 160);

    // staff health bars (HUD sheet): a dark strip with a red fill, facing the camera
    const back = new THREE.PlaneGeometry(1, 0.2);
    const fill = new THREE.PlaneGeometry(1, 0.12);
    fill.translate(0.5, 0, 0.01);
    this.barBack = inst(back, flat(0x160a12, 0.85), MAX_BARS);
    this.barFill = inst(fill, flat(0xff3b3b), MAX_BARS);
    this.barBack.renderOrder = 5; this.barFill.renderOrder = 6;

    // Studio Drop: flight cases on their way down, and where they will land
    this.crates = inst(merge([
      part(new THREE.BoxGeometry(2.6, 1.9, 2.0), 0x26222f, { y: 0.95 }),
      part(new THREE.BoxGeometry(2.7, 0.16, 2.1), PAL.metalLight, { y: 0.08 }),
      part(new THREE.BoxGeometry(2.7, 0.16, 2.1), PAL.metalLight, { y: 1.86 }),
      part(new THREE.BoxGeometry(2.62, 0.5, 2.02), PAL.hazard, { y: 0.95 }),
      part(new THREE.CylinderGeometry(0.04, 0.04, 30, 5), PAL.metalLight, { y: 17 }),
    ]), toyMaterial(), 16, true);
    const dropGeo = new THREE.RingGeometry(0.86, 1, 36);
    dropGeo.rotateX(-Math.PI / 2);
    this.dropRings = inst(dropGeo, flat(PAL.hazard, 0.9), 32);
    this.worldGroup.add(this.pickupRings, this.bullets, this.bulletRims, this.discs, this.barBack, this.barFill, this.crates, this.dropRings);

    for (let i = 0; i < 2; i++) {
      const pm = playerModel(PLAYER_COLORS[i], PLAYER_DARK[i]);
      pm.root.visible = false; pm.ring.visible = false;
      this.players.push(pm);
      this.worldGroup.add(pm.root, pm.ring);
      const tag = document.createElement('div');
      tag.className = `ptag p${i + 1}`;
      tag.textContent = `P${i + 1}`;
      const rl = document.createElement('div');
      rl.className = 'reloadtag';
      rl.textContent = 'RELOADING';
      textLayer.append(tag, rl);
      this.tags.push(tag); this.reloads.push(rl);
    }

    this.boss = bossModel();
    this.boss.root.visible = false;
    this.worldGroup.add(this.boss.root);

    // Rating Beam: a cone of light on the floor, cut off at the walls
    const beamGeo = new THREE.BufferGeometry();
    beamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18 * 3), 3));
    const idx: number[] = [];
    for (let i = 1; i < 17; i++) idx.push(0, i, i + 1);
    beamGeo.setIndex(idx);
    this.beam = new THREE.Mesh(beamGeo, flat(PAL.neonPurple, 0.3, true));
    this.beam.frustumCulled = false;
    this.beam.visible = false;
    this.beam.position.y = 0.07;
    this.worldGroup.add(this.beam);

    for (let i = 0; i < 40; i++) {
      const g = new THREE.PlaneGeometry(1, 1);
      g.rotateX(-Math.PI / 2);
      g.translate(0, 0, 0.5);
      const line = new THREE.Mesh(g, flat(PAL.danger, 0.5));
      line.visible = false;
      this.lines.push(line);
      this.worldGroup.add(line);
    }
    Promise.all([loadGLB(flameJetData), loadGLB(sawData)]).then(([jet, saw]) => {
      this.hazardGeo = { saw: bakedGeometry(saw, 'DA_Hazard_Saw_Blade'), jetBase: bakedGeometry(jet, 'DA_Hazard_FlameJet_Base'), jetNozzle: bakedGeometry(jet, 'DA_Hazard_FlameJet_Nozzle') };
      this.useHazardModels();
    }).catch(err => console.warn('Hazard models not loaded; the stand-ins stay.', err));
    loadGLB(enemyData).then(g => {
      for (const [model, name] of Object.entries(ENEMY_MODELS)) this.enemyGeo[model] = [bakedGeometry(g, name + '_A'), bakedGeometry(g, name + '_B')];
      this.useEnemyModels();
    }).catch(err => console.warn('Staff models not loaded; the stand-ins stay.', err));
    Promise.all([loadGLB(setData), loadGLB(shellData)]).then(([g, shell]) => {
      for (const name of ['DoorFrame', 'DoorLeaf', 'CRT', 'BigScreen', 'SignBox', 'FlightCase', 'Camera', 'Seat', 'StageRiser']) this.setKit['DA_Env_' + name] = bakedGeometry(g, 'DA_Env_' + name);
      for (const name of ['WallPanel', 'WallLintel', 'WallCorner', 'Kerb', 'KerbCorner', 'BackPanel', 'StandSide', 'StandCorner', 'Curtain', 'Marquee', 'Truss', 'Spotlight', 'AudienceA', 'AudienceB']) this.setKit['DA_Env_' + name] = bakedGeometry(shell, 'DA_Env_' + name);
      // the studio was put up with stand-in blocks while the model loaded: build it again with the real pieces
      this.arenaKey = '';
      if (this.lastWorld) this.setWorld(this.lastWorld);
    }).catch(err => console.warn('Set pieces not loaded; the stand-ins stay.', err));
    loadGLB(bossData).then(g => {
      // the Host on his skeleton takes over from the stand-in, which goes on keeping the pose the game asks for
      const bm = this.boss;
      this.host = new HostRig(g, bm.mats[0]);
      for (const mesh of [bm.base, bm.head, bm.armL, bm.armR]) mesh.visible = false;
      bm.root.add(this.host.root);
    }).catch(err => console.warn('Host model not loaded; the stand-in stays.', err));
    loadGLB(pickupData).then(g => {
      for (const [key, name] of Object.entries(PICKUP_MODELS)) this.pickupGeo[key] = bakedGeometry(g, name);
      this.usePickupModels();
    }).catch(err => console.warn('Pick-up models not loaded; the stand-ins stay.', err));
    loadGLB(showgunData).then(g => {
      const held = bakedGeometry(g, 'DA_Wpn_Showgun');
      this.weaponGeo.showgun = held;
      // lying on the floor as a pick-up: lifted, and centred along its length so that it turns on the spot
      this.pickupGeo['weapon:showgun'] = held.clone().translate(0, 0.62, -0.38);
      this.usePickupModels();
      this.useWeaponModels();
    }).catch(err => console.warn('Showgun model not loaded; the stand-in stays.', err));
    loadGLB(weaponData).then(g => {
      // weapon id, Blender object, and how far forward its middle is (so it turns on the spot on the floor)
      for (const [id, name, mid] of [['rifle', 'DA_Wpn_Rifle', 0.28], ['launcher', 'DA_Wpn_Launcher', 0.28], ['buzzsaw', 'DA_Wpn_Buzzsaw', 0.36]] as const) {
        const held = bakedGeometry(g, name);
        this.weaponGeo[id] = held;
        this.pickupGeo['weapon:' + id] = held.clone().translate(0, 0.62, -mid);
      }
      this.usePickupModels();
      this.useWeaponModels();
    }).catch(err => console.warn('Weapon models not loaded; the stand-ins stay.', err));
    loadContestant().then(gltf => {
      for (let i = 0; i < 2; i++) {
        const rig = new Contestant(gltf, i), pm = this.players[i];
        pm.body.visible = pm.legL.visible = pm.legR.visible = false;
        pm.root.add(rig.root);
        this.rigs[i] = rig;
      }
      this.useWeaponModels();
    }).catch(err => console.warn('Contestant model not loaded; the stand-in stays.', err));
    this.setQuality(quality);
  }

  /** Gives the contestants the Blender-built weapons loaded so far (the others stay a stand-in block). */
  private useWeaponModels() {
    for (const rig of this.rigs) if (rig) for (const id in this.weaponGeo) rig.addWeapon(id, this.weaponGeo[id], 0.95);
  }

  /** Swaps the stand-in staff for the Blender-built ones: two meshes per kind, the two ends of the walk. */
  private useEnemyModels() {
    for (const e of this.enemyDefs) {
      const geo = this.enemyGeo[e.model], a = this.enemyMeshes[e.id], b = this.enemyMeshesB[e.id];
      if (!geo || !a || !b) continue;
      if (a.geometry !== geo[0]) { a.geometry.dispose(); a.geometry = geo[0]; }
      if (b.geometry !== geo[1]) { b.geometry.dispose(); b.geometry = geo[1]; }
    }
  }

  /** Swaps the stand-in pick-ups for the Blender-built ones (three of the four weapons on the floor are still stand-ins). */
  private usePickupModels() {
    for (const key in this.pickupGeo) { const mesh = this.pickupMeshes[key]; if (mesh && mesh.geometry !== this.pickupGeo[key]) { mesh.geometry.dispose(); mesh.geometry = this.pickupGeo[key]; } }
  }

  /** Swaps the stand-in saw blades and flame jets for the Blender-built ones. */
  private useHazardModels() {
    const geo = this.hazardGeo;
    if (!geo) return;
    for (const s of this.sawSpins) { s.mesh.geometry = geo.saw; s.mesh.scale.setScalar(s.radius * 1.06); }
    for (const n of this.nozzles) n.geometry = geo.jetNozzle;
    for (const b of this.jetBases) { b.geometry = geo.jetBase; b.visible = true; b.receiveShadow = true; }
  }

  setQuality(q: Quality) {
    const rebuild = (q === 'low') !== (this.quality === 'low');
    this.quality = q;
    this.renderer.shadowMap.enabled = q !== 'low';
    this.sun.castShadow = q !== 'low';
    const size = q === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      (this.sun.shadow as any).map = null;
    }
    if (q !== 'low' && !this.glow) {
      try { this.glow = new Glow(this.renderer); } catch (err) { console.warn('Neon glow is not available on this device.', err); this.glowOn = false; }
    }
    if (this.glow) { this.glow.detail = q === 'high' ? 1 : 0.5; this.glow.reset(); }
    this.fx.scale = q === 'low' ? 0.5 : 1;
    if (rebuild) this.arenaKey = '';
    this.arena?.setReflections(q !== 'low', q === 'high' ? 1024 : 512);
    this.scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
    this.resize();
  }

  private disposeGroup(g: THREE.Object3D) {
    g.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.MeshBasicMaterial | undefined;
      if (mat) { mat.map?.dispose(); mat.dispose(); }
    });
  }

  /** Point the view at a show. The set and the channel's models are only rebuilt when the channel changes. */
  setWorld(world: World) {
    this.lastWorld = world;
    const ch = world.channel, a = ch.arena;
    this.arenaDef = a;
    const key = ch.id + (this.quality === 'low' ? ':low' : '');
    if (key !== this.arenaKey) {
      this.arenaKey = key;
      if (this.arena) { this.worldGroup.remove(this.arena.group); this.disposeGroup(this.arena.group); }
      this.disposeGroup(this.channelGroup);
      this.channelGroup.clear();
      this.zapMeshes = []; this.sawMeshes = []; this.nozzles = []; this.sawSpins = []; this.jetBases = []; this.flameWarns = []; this.doorGlows = [];
      this.enemyMeshes = {}; this.enemyMeshesB = {}; this.pickupMeshes = {};
      this.enemyDefs = ch.enemies;

      this.arena = buildArena(ch, this.quality === 'low', this.setKit);
      this.arena.setReflections(this.quality !== 'low', this.quality === 'high' ? 1024 : 512);
      this.worldGroup.add(this.arena.group);

      // staff: one instanced mesh per kind
      for (const e of ch.enemies) {
        const mesh = inst(enemyGeometry(e.model), toyMaterial(), ENEMY_TUNE.maxAlive + 24, true);
        this.enemyMeshes[e.id] = mesh;
        const second = inst(new THREE.BufferGeometry(), mesh.material as THREE.Material, ENEMY_TUNE.maxAlive + 24, true);
        this.enemyMeshesB[e.id] = second;
        this.channelGroup.add(mesh, second);
      }
      // pick-ups, and each special weapon lying on the floor
      const keys = ['token', 'star', 'life', 'shield', 'speed', 'power', 'medkit', 'crate', ...ch.weapons.filter(w => w.id !== ch.startWeapon).map(w => 'weapon:' + w.id)];
      for (const k of keys) {
        const mesh = inst(pickupGeometry(k), toyMaterial(), 48, true);
        this.pickupMeshes[k] = mesh;
        this.channelGroup.add(mesh);
      }
      // doors glow on the floor just before company arrives
      for (const d of a.doors) {
        const g = new THREE.PlaneGeometry(a.doorHalf * 2, 2.4);
        g.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(g, flat(0xff5a3a, 0, true));
        mesh.position.set(d.x + d.nx * 1.2, 0.05, d.z + d.nz * 1.2);
        mesh.rotation.y = Math.atan2(d.nx, d.nz);
        this.doorGlows.push({ id: d.id, mesh, k: 0 });
        this.channelGroup.add(mesh);
      }
      // hazards
      const metal = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90 });
      for (const h of world.hazards) {
        if (h.kind === 'zap') {
          const g = new THREE.PlaneGeometry(h.hw * 2, h.hh * 2);
          g.rotateX(-Math.PI / 2);
          const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
            map: zapTexture(Math.round((h.hw * 2) / a.tile), Math.round((h.hh * 2) / a.tile)), color: 0xffc933, transparent: true, opacity: 0,
            depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
          }));
          mesh.position.set(h.x, 0.04, h.z);
          mesh.visible = false;
          this.zapMeshes.push(mesh);
          this.channelGroup.add(mesh);
        } else if (h.kind === 'saw') {
          const blade: THREE.BufferGeometry[] = [part(new THREE.CylinderGeometry(h.radius * 0.86, h.radius * 0.86, 0.1, 24), 0xd9deea, {})];
          for (let i = 0; i < 12; i++) {
            const an = (i / 12) * Math.PI * 2;
            blade.push(part(new THREE.ConeGeometry(0.2, 0.36, 4), 0xeef1f7, { x: Math.cos(an) * h.radius * 0.9, z: Math.sin(an) * h.radius * 0.9, rz: -Math.PI / 2, ry: -an + 0.5, sz: 0.3 }));
          }
          blade.push(part(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12), PAL.danger, {}));
          blade.push(part(new THREE.CylinderGeometry(0.12, 0.12, 0.24, 8), PAL.gold, {}));
          // the blade stands upright in its slot and spins about the rail's cross axis
          const spin = new THREE.Mesh(merge(blade), metal);
          spin.castShadow = true;
          this.sawSpins.push({ mesh: spin, radius: h.radius });
          const upright = new THREE.Group();
          upright.rotation.set(0, Math.atan2(h.bx - h.ax, h.bz - h.az), Math.PI / 2, 'YXZ');
          upright.add(spin);
          const grp = new THREE.Group();
          grp.add(upright);
          grp.visible = false;
          this.sawMeshes.push(grp);
          this.channelGroup.add(grp);
        } else {
          const nozzle = new THREE.Mesh(merge([
            part(new THREE.CylinderGeometry(0.62, 0.72, 0.5, 14), PAL.metalDark, { y: 0.25 }),
            part(new THREE.CylinderGeometry(0.3, 0.4, 0.5, 10), PAL.metal, { y: 0.7 }),
            part(new THREE.CylinderGeometry(0.34, 0.26, 1.2, 12), 0xb8792e, { y: 0.98, z: 0.42, rx: Math.PI / 2 }),
            part(new THREE.CylinderGeometry(0.42, 0.36, 0.22, 12), 0xe0a548, { y: 0.98, z: 1.0, rx: Math.PI / 2 }),
          ]), metal);
          nozzle.position.set(h.x, 0, h.z);
          nozzle.castShadow = true;
          this.nozzles.push(nozzle);
          const base = new THREE.Mesh(new THREE.BufferGeometry(), metal);
          base.position.set(h.x, 0, h.z);
          base.visible = false;
          this.jetBases.push(base);
          this.channelGroup.add(base);
          const warn = new THREE.Mesh(sector(h.len, h.base - h.sweep - 0.1, h.base + h.sweep + 0.1), flat(0xff8a00, 0, true));
          warn.position.set(h.x, 0.06, h.z);
          warn.visible = false;
          this.flameWarns.push(warn);
          this.channelGroup.add(nozzle, warn);
        }
      }
      this.useHazardModels();
      this.usePickupModels();
      this.useEnemyModels();
    }
    for (const t of this.texts) t.el.remove();
    this.texts = [];
    this.confetti = 0;
    this.follow.set(0, 0, 0);
    this.resize();
  }

  resize() {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    // How sharp to draw: the screen's own sharpness up to a cap, and never more pixels than the
    // setting allows, so a 4K television or monitor does not make the game draw a 4K picture.
    const q = this.quality, cap = q === 'low' ? 1 : q === 'medium' ? 1.5 : 2;
    const budget = q === 'low' ? 1920 * 1080 : q === 'medium' ? 2560 * 1440 : 3840 * 2160;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap, Math.sqrt(budget / Math.max(1, w * h))));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // Pull the camera back until the whole floor, all four doors, the Host's stage and the
    // studio's name sign are in view, with the floor clear of the HUD's bottom row (sheet 13).
    const dir = new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT));
    const a = this.arenaDef;
    const st = a.stage;
    const hudBottom = -1 + (2 * (h < 500 ? 38 : 62)) / h;
    // x, y, z, highest screen y allowed, lowest screen y allowed
    const pts: [number, number, number, number, number][] = [
      [-a.hw - 0.9, 0, 0.4, 2, -2], [a.hw + 0.9, 0, 0.4, 2, -2],
      [-a.hw + a.chamfer - 1, 0, a.hh + 0.6, 2, hudBottom], [a.hw - a.chamfer + 1, 0, a.hh + 0.6, 2, hudBottom],
      [st.x, MARQUEE_Y + 1.6, st.z - st.r, 0.985, -2],
    ];
    for (let d = 16; d < 160; d += 0.5) {
      this.camera.position.copy(this.camTarget).addScaledVector(dir, d);
      this.camera.lookAt(this.camTarget);
      this.camera.updateMatrixWorld();
      let ok = true;
      for (const p of pts) {
        v3.set(p[0], p[1], p[2]).project(this.camera);
        if (Math.abs(v3.x) > 0.97 || v3.y > p[3] || v3.y < p[4]) { ok = false; break; }
      }
      if (ok) break;
    }
    this.camBase.copy(this.camera.position);
  }

  /** Where a screen point lands on the floor (for mouse aiming). */
  screenToGround(clientX: number, clientY: number): { x: number; z: number } | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    v3.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1, 0.5);
    this.raycaster.setFromCamera(new THREE.Vector2(v3.x, v3.y), this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.aimPlane, new THREE.Vector3());
    return hit ? { x: hit.x, z: hit.z } : null;
  }

  floatText(x: number, z: number, text: string, cls = '', life = 1.1, y = 1.8) {
    if (this.texts.length > 28) { const old = this.texts.shift()!; old.el.remove(); }
    const el = document.createElement('div');
    el.className = 'ftext ' + cls;
    el.textContent = text;
    this.textLayer.appendChild(el);
    this.texts.push({ el, x, y, z, age: 0, life });
  }

  private line(x: number, z: number, angle: number, len: number, width: number, opacity: number, color = PAL.danger) {
    if (this.lineUsed >= this.lines.length) return;
    const l = this.lines[this.lineUsed++];
    l.visible = true;
    l.position.set(x, 0.05, z);
    l.rotation.y = angle;
    l.scale.set(width, 1, len);
    const m = l.material as THREE.MeshBasicMaterial;
    m.opacity = opacity;
    m.color.setHex(color);
  }

  // ---------------------------------------------------------------- events
  handleEvents(events: GameEvent[], world: World) {
    const fx = this.fx;
    const ch = world.channel;
    for (const ev of events) {
      switch (ev.type) {
        case 'shoot': {
          const big = ev.weapon === 'launcher' || ev.weapon === 'showgun';
          const gun = ev.weapon === 'rifle' || ev.weapon === 'showgun';
          // bullets leave a warm muzzle flash; energy bolts flash in the contestant's colour
          fx.flash(ev.x, 0.95, ev.z, big ? 0.8 : 0.45, ev.weapon === 'buzzsaw' ? 0xe0b8ff : ev.energy ? (SHOT_RIM[ev.p] ?? SHOT_RIM[0]) : 0xffd27a, 0.06);
          if (big) fx.shake = Math.max(fx.shake, ev.weapon === 'launcher' ? 0.2 : 0.14);
          if (gun && !ev.energy && this.quality !== 'low') {
            // a spent brass case flips out to the right of the gun
            const k = 2.2 + Math.random() * 1.6;
            fx.spawn(ev.x - ev.ax * 0.5, 1.0, ev.z - ev.az * 0.5, ev.az * k - ev.ax, 3.2 + Math.random() * 1.5, -ev.ax * k - ev.az, 0.45, ev.weapon === 'showgun' ? 0.13 : 0.09, ev.weapon === 'showgun' ? 0xd8443a : 0xffc64a, 20, 1);
          }
          break;
        }
        case 'hit':
          fx.sparks(ev.x, 0.9, ev.z, ev.big ? 14 : 4, ev.big ? 0xffffff : 0xfff1a8, ev.big ? 12 : 7);
          if (ev.big) { fx.ring(ev.x, ev.z, 2.2, 0xffffff, 0.3); fx.shake = Math.max(fx.shake, 0.4); }
          break;
        case 'enemyDie': {
          const def = enemyOf(ch, ev.enemy);
          // toys, not people: they burst into bolts, stuffing and confetti
          fx.burst(ev.x, ev.z, ev.big ? 46 : 14, [PAL.staff, PAL.accent, PAL.armour, ...CONFETTI], ev.big ? 10 : 7);
          fx.ring(ev.x, ev.z, def.radius * 2.4, 0xffffff, 0.22);
          if (ev.big) fx.shake = Math.max(fx.shake, 0.5);
          if (ev.value > 0 && (ev.value >= 300 || Math.random() < 0.5)) this.floatText(ev.x, ev.z, world.money(ev.value), ev.p === 1 ? 'p2' : 'p1', 0.8);
          if (ev.hazard) this.floatText(ev.x, ev.z, 'OUCH!', 'crowd', 0.9, 2.6);
          break;
        }
        case 'explosion':
          if (ev.spotlight) {
            fx.ring(ev.x, ev.z, ev.r, 0xfff3b0, 0.4);
            fx.flash(ev.x, 1, ev.z, ev.r * 0.7, 0xfff6d0, 0.25);
            fx.burst(ev.x, ev.z, 26, [0xffffff, 0xffe9a0, PAL.gold], 11, 0.8, 0.16);
            fx.shake = Math.min(1.2, fx.shake + 0.4);
          } else fx.explosion(ev.x, ev.z, Math.min(ev.r, 9), ev.hostile);
          if (ev.r > 20) { fx.ring(ev.x, ev.z, 30, 0xffffff, 0.7); fx.shake = 1.2; }
          break;
        case 'enemyShoot':
          fx.flash(ev.x, 1.2, ev.z, 0.6, 0xff4a4a, 0.1);
          break;
        case 'playerHit':
          fx.sparks(ev.x, 1, ev.z, 16, ev.shield ? 0x9be7ff : 0xff5a5a, 10);
          fx.ring(ev.x, ev.z, 2, ev.shield ? 0x9be7ff : 0xff3b2f, 0.3);
          fx.shake = Math.max(fx.shake, ev.shield ? 0.3 : 0.7);
          this.rigs[ev.p]?.hit();
          break;
        case 'playerDie':
          fx.burst(ev.x, ev.z, 60, [PLAYER_COLORS[ev.p], 0xffffff, ...CONFETTI], 11);
          fx.explosion(ev.x, ev.z, 3, true);
          fx.shake = 1.1;
          break;
        case 'respawn':
          fx.ring(ev.x, ev.z, 5, PLAYER_COLORS[ev.p], 0.5);
          break;
        case 'dash':
          for (let i = 0; i < 6; i++) fx.puff(ev.x, 0.4, ev.z, 0xffffff, 0.35, 0.35, 0.8);
          break;
        case 'pickup': {
          const glow = PICKUP_GLOW[ev.kind] ?? 0xffffff;
          fx.sparks(ev.x, 0.8, ev.z, 10, glow, 6);
          fx.ring(ev.x, ev.z, 1.6, glow, 0.3);
          const prize = ev.kind === 'token' || ev.kind === 'star';
          this.floatText(ev.x, ev.z, ev.text, prize ? (ev.kind === 'token' ? 'cash' : 'cash big') : 'power', prize ? 0.9 : 1.6, 2.2);
          if (ev.kind === 'crate') fx.burst(ev.x, ev.z, 30, CONFETTI, 8);
          break;
        }
        case 'pickupSpawn':
          if (ev.kind !== 'token') fx.ring(ev.x, ev.z, 1.4, PICKUP_GLOW[ev.kind] ?? 0xffffff, 0.35);
          break;
        case 'sponsorDrop':
          fx.ring(ev.x, ev.z, 5, PAL.gold, 0.7);
          fx.burst(ev.x, ev.z, 40, CONFETTI, 9, 4);
          this.floatText(ev.x, ev.z, 'SPONSOR DROP!', 'crowd', 2, 3);
          break;
        case 'hazard':
          if (ev.warn) break;
          if (ev.hazard === 'zap') fx.sparks(ev.x, 0.3, ev.z, 12, 0x9ff3ff, 8);
          else if (ev.hazard === 'saw') fx.sparks(ev.x, 0.5, ev.z, 8, 0xffe066, 9);
          break;
        case 'bossAttack':
          if (ev.name) this.floatText(ev.x, ev.z, ev.name + '!', 'attack', 1.5, 6.2);
          break;
        case 'bossBeam':
          fx.flash(ev.x, 1.6, ev.z, 3.5, 0xd9a8ff, 0.3);
          fx.shake = Math.max(fx.shake, 0.6);
          break;
        case 'dropLand':
          fx.ring(ev.x, ev.z, ev.r * 1.5, 0xffffff, 0.35);
          fx.burst(ev.x, ev.z, 24, [0x26222f, PAL.metalLight, PAL.hazard, 0x8b82a8], 9, 0.6, 0.3);
          for (let i = 0; i < 6; i++) fx.puff(ev.x + (Math.random() - 0.5) * ev.r * 2, 0.3, ev.z + (Math.random() - 0.5) * ev.r * 2, 0x8b82a8, 0.6, 0.7, 2);
          fx.shake = Math.max(fx.shake, 0.7);
          break;
        case 'bossSlam':
          fx.ring(ev.x, ev.z, 7, 0xffffff, 0.5);
          fx.shake = 1.2;
          for (let i = 0; i < 14; i++) fx.puff(ev.x + (Math.random() - 0.5) * 5, 0.3, ev.z + (Math.random() - 0.5) * 5, 0xd9d2ee, 0.6, 0.8, 2);
          break;
        case 'bossStage':
          if (world.boss) { fx.burst(world.boss.x, world.boss.z, 50, CONFETTI, 12, 2.5); fx.ring(world.boss.x, world.boss.z, 8, PAL.neonPink, 0.6); }
          fx.shake = 1;
          break;
        case 'bossDie':
          fx.burst(ev.x, ev.z, 160, [PAL.gold, PAL.hostSuit, ...CONFETTI], 16, 2.5, 0.3);
          this.confetti = 7;
          break;
        case 'victory':
          this.confetti = Math.max(this.confetti, 6);
          break;
      }
    }
  }

  private place(el: HTMLElement, x: number, y: number, z: number, show: boolean) {
    if (!show) { if (el.style.display !== 'none') el.style.display = 'none'; return; }
    v3.set(x, y, z).project(this.camera);
    const cw = this.renderer.domElement.clientWidth, ch = this.renderer.domElement.clientHeight;
    el.style.display = '';
    el.style.transform = `translate(${((v3.x * 0.5 + 0.5) * cw).toFixed(1)}px,${((-v3.y * 0.5 + 0.5) * ch).toFixed(1)}px) translate(-50%,-50%)`;
  }

  // ---------------------------------------------------------------- frame
  render(world: World, dt: number, time: number) {
    this.frame++;
    const fx = this.fx;
    const ch = world.channel, a = ch.arena;
    this.lineUsed = 0;
    this.arena?.update(time, dt, world, this.frame, this.reaction, this.onBreak);

    // contestants
    let cx = 0, cz = 0, cn = 0;
    for (let i = 0; i < 2; i++) {
      const pm = this.players[i], p = world.players[i], rig = this.rigs[i];
      if (!p || p.out || (!p.alive && (!rig || this.downT[i] > 1.3))) { pm.root.visible = false; pm.ring.visible = false; continue; }
      if (!p.alive && rig) {
        // knocked out: the contestant lies where they fell for a moment
        this.downT[i] += dt;
        pm.root.visible = true; pm.ring.visible = false; pm.shield.visible = false;
        pm.root.position.set(p.x, 0, p.z);
        pm.root.rotation.y = 0;
        pm.root.scale.setScalar(CHAR);
        rig.update(dt, { moving: 0, moveAngle: 0, aimAngle: Math.atan2(p.aimX, p.aimZ), dashing: false, dashAngle: 0, firing: false, alive: false });
        continue;
      }
      this.downT[i] = 0;
      cx += p.x; cz += p.z; cn++;
      this.walk[i] += dt * (5 + p.moving * 11) * (p.moving > 0.1 ? 1 : 0);
      const sw = Math.sin(this.walk[i]) * 0.9 * p.moving;
      pm.root.visible = p.invuln <= 0 || Math.floor(time * 14) % 2 === 0;
      pm.root.position.set(p.x, Math.abs(Math.sin(this.walk[i])) * 0.08 * p.moving, p.z);
      pm.root.rotation.y = Math.atan2(p.aimX, p.aimZ);
      pm.legL.rotation.x = sw; pm.legR.rotation.x = -sw;
      const dash = p.dashT > 0;
      const kick = p.firing > 0 ? 0.94 : 1;
      pm.root.scale.set((dash ? 0.85 : 1) * CHAR, (dash ? 0.9 : 1) * CHAR, (dash ? 1.35 : kick) * CHAR);
      if (rig) {
        pm.root.position.y = 0;
        pm.root.rotation.y = 0;
        pm.root.scale.setScalar(CHAR);
        rig.setWeapon(p.weapon);
        rig.update(dt, {
          moving: p.moving, moveAngle: Math.atan2(p.vx, p.vz), aimAngle: Math.atan2(p.aimX, p.aimZ),
          dashing: dash, dashAngle: Math.atan2(p.dashX, p.dashZ), firing: p.firing > 0, alive: true,
        });
      }
      pm.shield.visible = p.shieldT > 0 && (p.shieldT > 2 || Math.floor(time * 8) % 2 === 0);
      pm.shield.scale.setScalar(1 + Math.sin(time * 9) * 0.04);
      pm.ring.visible = true;
      pm.ring.position.set(p.x, 0.06, p.z);
      pm.ring.rotation.y = Math.atan2(p.aimX, p.aimZ);
      pm.ring.scale.setScalar(p.dashCd > 0 ? 0.86 : 1.05 + Math.sin(time * 5) * 0.04);
      (pm.ring.material as THREE.MeshBasicMaterial).opacity = p.dashCd > 0 ? 0.45 : 0.95;
      if (dash && this.frame % 2 === 0) fx.puff(p.x, 0.7, p.z, PLAYER_COLORS[i], 0.5, 0.25, 0.2);
      if ((p.speedT > 0 || world.roundSpeed) && p.moving > 0.3 && this.frame % 3 === 0) fx.puff(p.x, 0.3, p.z, 0xffd84a, 0.25, 0.3, 0.6);
      if (p.damageT > 0 && this.frame % 4 === 0) fx.spawn(p.x + (Math.random() - 0.5), 1.9, p.z + (Math.random() - 0.5), 0, 2, 0, 0.3, 0.14, PAL.neonPink, 0, 0);
    }

    // staff
    const counts: Record<string, number> = {}, countsB: Record<string, number> = {};
    let bars = 0;
    for (const e of world.enemies) {
      if (!this.enemyMeshes[e.type]) continue;
      const def = enemyOf(ch, e.type);
      const moving = Math.min(1, Math.hypot(e.vx, e.vz) / 3);
      const stepRate = def.behaviour === 'zigzag' ? 17 : def.behaviour === 'charger' ? 7 : 11;
      const ph = e.age * stepRate + e.phase;
      // Blender-built staff walk by swapping between the two ends of their walk cycle
      const built = !!this.enemyGeo[def.model];
      const second = built && moving > 0.25 && Math.sin(ph) < 0;
      const mesh = second ? this.enemyMeshesB[e.type] : this.enemyMeshes[e.type];
      const tally = second ? countsB : counts;
      const i = tally[e.type] = (tally[e.type] ?? -1) + 1;
      if (i >= mesh.instanceMatrix.count) continue;
      let tilt = 0;
      const y = Math.abs(Math.sin(ph)) * 0.12 * moving;
      let roll = Math.sin(ph) * (built ? 0.07 : 0.14) * moving;
      let r = 1, g = 1, b = 1;
      const pop = Math.min(1, e.age * 5);
      let sx = (0.5 + pop * 0.5) * CHAR, sy = sx, sz = sx;
      if (e.state === 'windup') { const k = Math.sin(time * 40) > 0 ? 1 : 0; r = 1.3 + k; g = 0.75; b = 0.75; tilt = -0.22; sy *= 0.9; sx *= 1.08; }
      else if (e.state === 'charge') { tilt = 0.3; r = 1.5; g = 0.8; b = 0.8; }
      else if (e.state === 'stun') { roll = Math.sin(time * 9) * 0.18; r = g = b = 0.8; }
      else if (e.state === 'fuse') { const k = Math.sin(time * 55) > 0; r = k ? 3 : 2.2; g = k ? 3 : 0.5; b = k ? 3 : 0.5; const sw = 1 + (1 - e.t / ENEMY_TUNE.bomberFuse) * 0.4; sx *= sw; sy *= sw; sz *= sw; }
      else if (e.state === 'aim') { const k = Math.sin(time * 30) > 0 ? 1.7 : 1.1; r = g = b = k; }
      if (e.dazed > 0) { roll = Math.sin(time * 11 + e.uid) * 0.2; r = 1.5; g = 1.4; b = 0.9; if (this.frame % 6 === 0) fx.spawn(e.x, 2.1, e.z, (Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2, 0.4, 0.14, 0xffe9a0, 0, 0); }
      if (e.hitFlash > 0) { r = g = b = 3; sx *= 1.07; sz *= 1.07; sy *= 0.94; }
      dummy.position.set(e.x, y, e.z);
      dummy.rotation.set(tilt, e.facing, roll, 'YXZ');
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, col.setRGB(r, g, b));
      // warnings: a thin laser while a Cameraman lines up a shot, a wide lane before a Bouncer charges
      if (e.state === 'aim') this.line(e.x, e.z, Math.atan2(e.dirX, e.dirZ), 6.5, 0.1, 0.7);
      else if (e.state === 'windup') this.line(e.x, e.z, Math.atan2(e.dirX, e.dirZ), 12, 1.8, 0.18 + (Math.sin(time * 30) > 0 ? 0.14 : 0));
      // health bar once hurt
      if (e.hp < e.maxHp && bars < MAX_BARS) {
        const w = def.radius * 2.2, top = (def.behaviour === 'charger' ? 3.2 : 2.3) * CHAR * 0.85;
        dummy.rotation.set(-TILT, 0, 0);
        dummy.position.set(e.x - w / 2, top, e.z);
        dummy.scale.set(w * Math.max(0.02, e.hp / e.maxHp), 1, 1);
        dummy.updateMatrix();
        this.barFill.setMatrixAt(bars, dummy.matrix);
        dummy.position.set(e.x, top, e.z);
        dummy.scale.set(w + 0.1, 1, 1);
        dummy.updateMatrix();
        this.barBack.setMatrixAt(bars++, dummy.matrix);
      }
    }
    for (const id in this.enemyMeshes) {
      const mesh = this.enemyMeshes[id];
      flush(mesh, Math.min((counts[id] ?? -1) + 1, mesh.instanceMatrix.count));
      const second = this.enemyMeshesB[id];
      flush(second, Math.min((countsB[id] ?? -1) + 1, second.instanceMatrix.count));
    }
    flush(this.barBack, bars); flush(this.barFill, bars);

    // shots
    let bn = 0, rn = 0, dn = 0;
    const pulse = 1 + Math.sin(time * 22) * 0.12;
    for (const b of world.bullets) {
      if (bn >= MAX_SHOTS - 1) break;
      const ang = Math.atan2(b.vx, b.vz);
      if (b.kind === 'saw') {
        if (dn >= 160) continue;
        dummy.position.set(b.x, 0.85, b.z);
        dummy.rotation.set(0, time * 30 + b.x, 0);
        dummy.scale.setScalar(b.radius * 1.25);
        dummy.updateMatrix();
        this.discs.setMatrixAt(dn++, dummy.matrix);
        if (this.frame % 3 === 0) fx.spawn(b.x, 0.85, b.z, -b.vx * 0.1, 1, -b.vz * 0.1, 0.16, 0.1, 0xe0b8ff, 0, 0);
        continue;
      }
      dummy.rotation.set(0, ang, 0);
      dummy.position.set(b.x, 0.95, b.z);
      if (b.owner >= 0) {
        let rim = SHOT_RIM[b.owner] ?? SHOT_RIM[0];
        if (b.kind === 'charge') {
          // the Spotlight Launcher's charge: a pulsing ball of light
          const s = b.radius * (1.25 + Math.sin(time * 40) * 0.15);
          dummy.scale.set(s, s, s); col.setHex(0xfffbe6); rim = 0xffc94d;
          if (this.frame % 2 === 0) fx.puff(b.x - b.vx * 0.02, 0.95, b.z - b.vz * 0.02, 0xffe9a0, 0.3, 0.3, 0.3);
        } else if (b.energy) {
          // ENERGY ROUNDS: a hot white-gold bolt glowing in the contestant's colour
          if (b.kind === 'pellet') dummy.scale.set(b.radius * 0.5, b.radius * 0.5, b.radius * 1.9);
          else dummy.scale.set(b.radius * 0.4, b.radius * 0.4, b.radius * 4);
          col.setHex(0xfff3c4);
        } else {
          // bullets: a brass slug (lead shot from the Showgun) with a dark cartoon outline, and a
          // thin streak behind it in the contestant's colour so each player can follow their own
          const sp = Math.hypot(b.vx, b.vz) || 1, ux = b.vx / sp, uz = b.vz / sp;
          const len = b.kind === 'pellet' ? 0.5 : 0.9;
          dummy.position.set(b.x - ux * (len + b.radius * 0.6), 0.95, b.z - uz * (len + b.radius * 0.6));
          dummy.scale.set(0.045, 0.045, len);
          dummy.updateMatrix();
          this.bullets.setMatrixAt(bn, dummy.matrix);
          this.bullets.setColorAt(bn++, col.setHex(rim));
          dummy.position.set(b.x, 0.95, b.z);
          if (b.kind === 'pellet') { dummy.scale.set(b.radius * 0.55, b.radius * 0.55, b.radius * 0.7); col.setHex(0xd8dbe6); }
          else { dummy.scale.set(b.radius * 0.55, b.radius * 0.55, b.radius * 1.45); col.setHex(0xffc64a); }
          rim = 0x231405;
        }
        dummy.updateMatrix();
        this.bullets.setMatrixAt(bn, dummy.matrix);
        this.bullets.setColorAt(bn++, col);
        dummy.scale.x += 0.07; dummy.scale.y += 0.07; dummy.scale.z += 0.1;
        dummy.updateMatrix();
        this.bulletRims.setMatrixAt(rn, dummy.matrix);
        this.bulletRims.setColorAt(rn++, col.setHex(rim));
      } else {
        // hostile shots are always round and red (staff) or hot pink (the Host)
        const r = b.radius * pulse;
        dummy.scale.set(r, r, r);
        dummy.updateMatrix();
        this.bullets.setMatrixAt(bn, dummy.matrix);
        this.bullets.setColorAt(bn++, col.setHex(b.kind === 'orb' ? 0xff4fd0 : 0xff4a3a));
        dummy.scale.multiplyScalar(1.4);
        dummy.updateMatrix();
        this.bulletRims.setMatrixAt(rn, dummy.matrix);
        this.bulletRims.setColorAt(rn++, col.setHex(b.kind === 'orb' ? 0x5a0a52 : 0x5a0a0a));
      }
    }
    flush(this.bullets, bn); flush(this.bulletRims, rn); flush(this.discs, dn);

    // prizes and power-ups
    const pc: Record<string, number> = {};
    let ringN = 0;
    for (const pk of world.pickups) {
      const key = pk.kind === 'weapon' ? 'weapon:' + pk.weapon : pk.kind;
      const mesh = this.pickupMeshes[key];
      if (!mesh) continue;
      const i = pc[key] = (pc[key] ?? -1) + 1;
      if (i >= 48) continue;
      const small = pk.kind === 'token' || pk.kind === 'star';
      const blink = pk.life < 2.5 && Math.floor(time * 10) % 2 === 0;
      const pop = Math.min(1, pk.age * 5);
      const drop = pk.kind === 'crate' ? Math.max(0, 1 - pk.age * 1.6) * 14 : 0;
      const s = blink ? 0.001 : (small ? 1.2 : pk.kind === 'weapon' ? 1.55 : 1.4) * pop * (1 + Math.sin(time * 6 + pk.uid) * 0.05);
      dummy.position.set(pk.x, 0.25 + Math.sin(time * 3.2 + pk.uid) * 0.12 + drop, pk.z);
      // flat pick-ups keep their face to the camera and sway; boxes turn all the way round
      if (FLAT_PICKUPS.has(pk.kind)) dummy.rotation.set(-0.42, Math.sin(time * 2.2 + pk.uid) * 0.55, 0);
      else dummy.rotation.set(0, time * 1.8 + pk.uid, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (!small && ringN < 96 && !blink) {
        const rs = 1.3 + Math.sin(time * 5 + pk.uid) * 0.12;
        dummy.position.set(pk.x, 0.05, pk.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(rs, 1, rs);
        dummy.updateMatrix();
        this.pickupRings.setMatrixAt(ringN, dummy.matrix);
        this.pickupRings.setColorAt(ringN++, col.setHex(PICKUP_GLOW[pk.kind] ?? 0xffffff));
      }
    }
    for (const k in this.pickupMeshes) flush(this.pickupMeshes[k], Math.min(48, (pc[k] ?? -1) + 1));
    flush(this.pickupRings, ringN);

    // hazards: yellow means "about to", the hazard's own colour means "now"
    let zi = 0, si = 0, ni = 0;
    for (const h of world.hazards) {
      if (h.kind === 'zap') {
        const mesh = this.zapMeshes[zi++];
        if (!mesh) continue;
        const mat = mesh.material as THREE.MeshBasicMaterial;
        if (h.state === 'idle') mesh.visible = false;
        else if (h.state === 'warn') {
          mesh.visible = true;
          mat.color.setHex(0xffb020);
          mat.opacity = 0.35 + (Math.sin(time * (14 + (HAZARD_TUNE.zapWarn - h.t) * 20)) > 0 ? 0.5 : 0);
        } else {
          mesh.visible = true;
          mat.color.setHex(Math.floor(time * 30) % 2 ? 0x9fdcff : 0x3f9bff);
          mat.opacity = 0.85 + Math.random() * 0.15;
          if (this.frame % 2 === 0) {
            fx.spawn(h.x + (Math.random() - 0.5) * h.hw * 2, 0.1, h.z + (Math.random() - 0.5) * h.hh * 2, (Math.random() - 0.5) * 6, 4 + Math.random() * 6, (Math.random() - 0.5) * 6, 0.2, 0.14, Math.random() < 0.5 ? 0xffffff : 0x7fd0ff, 0, 0);
          }
        }
      } else if (h.kind === 'saw') {
        const grp = this.sawMeshes[si++];
        if (!grp) continue;
        const rise = h.state === 'warn' ? 1 - Math.max(0, h.t) / HAZARD_TUNE.sawWarn : h.state === 'on' ? 1 : 0;
        grp.visible = rise > 0.01;
        grp.position.set(h.x, -h.radius * 1.1 + rise * h.radius * 1.35, h.z);
        (grp.children[0] as THREE.Group).children[0].rotation.y -= dt * 24;
        const ang = Math.atan2(h.bx - h.ax, h.bz - h.az), len = Math.hypot(h.bx - h.ax, h.bz - h.az);
        if (h.state === 'warn') this.line(h.ax, h.az, ang, len, 0.5, Math.sin(time * 22) > 0 ? 0.75 : 0.15, 0xff2a2a);
        else if (h.state === 'on') {
          this.line(h.ax, h.az, ang, len, 0.24, 0.6, 0xff2a2a);
          if (this.frame % 2 === 0) fx.sparks(h.x, 0.15, h.z, 2, 0xffe066, 6);
        }
      } else {
        const nozzle = this.nozzles[ni], warn = this.flameWarns[ni++];
        if (!nozzle) continue;
        nozzle.rotation.y = h.state === 'on' ? h.angle : h.base;
        warn.visible = h.state === 'warn';
        if (h.state === 'warn') (warn.material as THREE.MeshBasicMaterial).opacity = Math.sin(time * 26) > 0 ? 0.3 : 0.1;
        else if (h.state === 'on') {
          const dx = Math.sin(h.angle), dz = Math.cos(h.angle);
          const n = this.quality === 'low' ? 2 : 5;
          for (let k = 0; k < n; k++) {
            const sp = (h.len / 0.5) * (0.8 + Math.random() * 0.3);
            fx.spawn(h.x + dx * 1.2, 0.98, h.z + dz * 1.2, dx * sp + (Math.random() - 0.5) * 2.4, (Math.random() - 0.3) * 1.5, dz * sp + (Math.random() - 0.5) * 2.4,
              0.5, 0.32, k % 3 === 0 ? 0xfff0a0 : k % 3 === 1 ? 0xffb030 : 0xff5a1e, 0, 0.3, 2.4);
          }
        }
      }
    }

    // Studio Drop: a marked circle, then the flight case arrives
    let dc = 0, dr = 0;
    for (const d of world.drops) {
      if (d.dead || dc >= 16) continue;
      const k = Math.max(0, d.t);
      dummy.rotation.set(0, d.x * 3, 0);
      dummy.position.set(d.x, 0.2 + k * k * 22, d.z);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      this.crates.setMatrixAt(dc++, dummy.matrix);
      const blink = Math.sin(time * 26) > 0;
      for (const s of [d.r, d.r * Math.max(0.15, 1 - k / 1.25)]) {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(d.x, 0.06, d.z);
        dummy.scale.set(s, 1, s);
        dummy.updateMatrix();
        this.dropRings.setMatrixAt(dr, dummy.matrix);
        this.dropRings.setColorAt(dr++, col.setHex(blink ? PAL.hazard : 0xff5a1e));
      }
    }
    flush(this.crates, dc); flush(this.dropRings, dr);

    // the Host: at his desk on the stage until the final round, then out over the floor
    const b = world.boss;
    const bm = this.boss;
    const beamMat = this.beam.material as THREE.MeshBasicMaterial;
    this.beam.visible = false;
    let onStage = false;
    if (b && !b.dead) {
      bm.root.visible = true;
      let y = 0.3 + Math.sin(time * 2.2) * 0.12, tiltX = 0, tiltZ = 0, sc = 1;
      if (b.state === 'enter') { const k = Math.min(1, b.t / 2.2); y = 0.6 + Math.sin(k * Math.PI) * 1.6 - k * 0.3; }
      else if (b.state === 'chargeWind') { tiltX = -0.22; this.line(b.x, b.z, Math.atan2(b.aimX, b.aimZ), 40, b.radius * 2, 0.16 + (Math.sin(time * 28) > 0 ? 0.16 : 0)); }
      else if (b.state === 'charge') tiltX = 0.28;
      else if (b.state === 'stun') { tiltZ = Math.sin(time * 7) * 0.12; tiltX = 0.12; }
      else if (b.state === 'dying') { tiltZ = Math.sin(time * 40) * 0.08; sc = 1 + Math.sin(time * 30) * 0.04; y -= b.t * 0.15; }
      if (b.state === 'beamWarn' || b.state === 'beam') {
        const pos = this.beam.geometry.attributes.position as THREE.BufferAttribute;
        pos.setXYZ(0, b.x, 0, b.z);
        for (let i = 0; i <= 16; i++) {
          const an = b.beamAngle + (i / 16 - 0.5) * 2 * b.beamHalf;
          const dx = Math.sin(an), dz = Math.cos(an);
          const len = Math.min(b.beamLen, rayToWall(a, b.x, b.z, dx, dz));
          pos.setXYZ(i + 1, b.x + dx * len, 0, b.z + dz * len);
        }
        pos.needsUpdate = true;
        this.beam.visible = true;
        if (b.state === 'beamWarn') { beamMat.color.setHex(PAL.neonPurple); beamMat.opacity = 0.16 + (Math.sin(time * (16 + b.t * 16)) > 0 ? 0.2 : 0); }
        else {
          beamMat.color.setHex(0xe6c4ff); beamMat.opacity = 0.75 + Math.random() * 0.2;
          for (let k = 0; k < 3; k++) {
            const an = b.beamAngle + (Math.random() - 0.5) * 2 * b.beamHalf, d = 3 + Math.random() * 14;
            fx.spawn(b.x + Math.sin(an) * d, 0.2, b.z + Math.cos(an) * d, 0, 5 + Math.random() * 5, 0, 0.3, 0.2, Math.random() < 0.5 ? 0xffffff : PAL.neonPurple, 0, 0);
          }
        }
      }
      bm.root.position.set(b.x, y, b.z);
      bm.root.rotation.set(tiltX, b.facing, tiltZ, 'YXZ');
      bm.root.scale.setScalar(sc);
      const busy = b.state === 'fan' || b.state === 'spiral' || b.state === 'ring';
      const recoil = busy ? Math.sin(time * 40) * 0.08 : 0;
      bm.armL.rotation.x = -0.1 + recoil; bm.armR.rotation.x = -0.1 - recoil;
      bm.armL.rotation.y = b.state === 'ring' || b.state === 'spiral' || b.state === 'summon' || b.state === 'drop' ? -1.2 : -0.12;
      bm.armR.rotation.y = -bm.armL.rotation.y;
      const em = b.hitFlash > 0 ? (this.frame % 6 < 2 ? 0.2 : 0.04) : b.state === 'stun' ? 0.12 + Math.sin(time * 10) * 0.1 : 0;
      bm.mats[0].emissive.setRGB(em, em, b.state === 'stun' ? em * 1.6 : em);
      if (b.state === 'stun' && this.frame % 4 === 0) fx.spawn(b.x + (Math.random() - 0.5) * 2, 5.2, b.z + (Math.random() - 0.5) * 2, 0, 1, 0, 0.5, 0.2, 0xffe066, 0, 0);
      if (b.stage >= 2 && this.frame % (b.stage === 3 ? 5 : 12) === 0) fx.puff(b.x + (Math.random() - 0.5) * 3, 1.6, b.z + (Math.random() - 0.5) * 2, b.stage === 3 ? 0x3a3340 : 0x8b82a8, 0.4, 0.8, 2.5);
    } else if (!b && world.phase !== 'victory') {
      // watching from the stage (on the intro screen he faces the front and plays his welcome routine)
      const st = a.stage;
      onStage = true;
      bm.root.visible = true;
      bm.root.position.set(st.x, 0.62, st.z + 0.6);
      bm.root.rotation.set(0, this.hosting && this.host ? 0 : Math.sin(time * 0.5) * 0.25, 0);
      bm.root.scale.setScalar(1);
      bm.armL.rotation.set(-0.1, -0.12, 0); bm.armR.rotation.set(-0.1 + Math.sin(time * 3) * 0.05, 0.12, 0);
      bm.mats[0].emissive.setRGB(0, 0, 0);
    } else bm.root.visible = false;
    bm.head.position.y = this.bossHeadY + Math.sin(time * 3.1) * 0.06;
    bm.head.rotation.z = Math.sin(time * 1.7) * 0.07;
    this.hostOnAir = onStage && this.hosting && !!this.host;
    if (this.host) {
      if (this.hostOnAir) this.host.host(dt);
      else this.host.pose(bm.armL.rotation.x, bm.armL.rotation.y, bm.armR.rotation.x, bm.armR.rotation.y, bm.head.position.y - this.bossHeadY, bm.head.rotation.z);
    }

    for (let i = this.lineUsed; i < this.lines.length; i++) this.lines[i].visible = false;

    for (const dg of this.doorGlows) {
      dg.k += ((world.doorBusy(dg.id) ? 1 : 0) - dg.k) * Math.min(1, dt * 8);
      (dg.mesh.material as THREE.MeshBasicMaterial).opacity = dg.k * (0.25 + (Math.sin(time * 16) > 0 ? 0.25 : 0));
      dg.mesh.visible = dg.k > 0.02;
    }

    // victory confetti falling from the lighting rig
    if (this.confetti > 0) {
      this.confetti -= dt;
      for (let i = 0; i < 4; i++) {
        fx.spawn((Math.random() - 0.5) * a.hw * 2, 12 + Math.random() * 3, (Math.random() - 0.5) * a.hh * 2, (Math.random() - 0.5) * 2, -2, (Math.random() - 0.5) * 2,
          2.4, 0.22, CONFETTI[(Math.random() * CONFETTI.length) | 0], 5, 0.5);
      }
    }
    fx.update(dt);

    // camera: fixed angle, a very gentle lean towards the action, plus shake
    if (cn > 0) { cx /= cn; cz /= cn; }
    const k = 1 - Math.exp(-3 * dt);
    this.follow.x += (cx * 0.05 - this.follow.x) * k;
    this.follow.z += (cz * 0.05 - this.follow.z) * k;
    const sh = fx.shake * fx.shake * 0.5;
    this.camera.position.set(
      this.camBase.x + this.follow.x + (Math.random() - 0.5) * sh,
      this.camBase.y + (Math.random() - 0.5) * sh,
      this.camBase.z + this.follow.z + (Math.random() - 0.5) * sh,
    );
    this.camera.lookAt(this.camTarget.x + this.follow.x, 0, this.camTarget.z + this.follow.z);
    this.camera.updateMatrixWorld();

    // labels that follow the contestants
    for (let i = 0; i < 2; i++) {
      const p = world.players[i];
      const on = !!p && p.alive && !p.out;
      this.place(this.tags[i], on ? p.x : 0, 0, on ? p.z + 1.75 : 0, on && this.labels);
      this.place(this.reloads[i], on ? p.x : 0, 3.0, on ? p.z : 0, on && this.labels && p.reloadT > 0);
    }
    // floating text follows its world position
    const cw = this.renderer.domElement.clientWidth, chh = this.renderer.domElement.clientHeight;
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.age += dt;
      if (t.age >= t.life) { t.el.remove(); this.texts.splice(i, 1); continue; }
      const kk = t.age / t.life;
      v3.set(t.x, t.y + kk * 1.6, t.z).project(this.camera);
      const sx = (v3.x * 0.5 + 0.5) * cw, sy = (-v3.y * 0.5 + 0.5) * chh;
      const pop = Math.min(1, t.age * 9);
      t.el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-50%) scale(${(0.6 + pop * 0.4).toFixed(2)})`;
      t.el.style.opacity = kk > 0.7 ? ((1 - kk) / 0.3).toFixed(2) : '1';
    }

    this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
    if (this.glow && this.glowOn && this.quality !== 'low') this.glow.render();
    this.stats.calls = this.renderer.info.render.calls;
    this.stats.triangles = this.renderer.info.render.triangles;
  }
}
