// The Host: one skinned mesh on the skeleton built in Blender (tools/blender/boss_host.py).
// On the intro screen he plays the Blender-made `welcome` routine. In the show the game turns his
// head and arms itself (aim, recoil, taunt), exactly as it did before he had a skeleton: the bones
// it touches stand upright in the model, so their axes are the model's axes.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const SHAPES = ['fist_R', 'open_R', 'point_R'];

export class HostRig {
  /** The skeleton and the mesh; add this to the Host's group. */
  readonly root: THREE.Object3D;
  /** Length of the welcome routine in seconds. */
  readonly length: number;
  private mixer: THREE.AnimationMixer;
  private welcome: THREE.AnimationAction;
  private playing = false;
  private head: THREE.Object3D;
  private headY: number;
  /** The game's "left" arm is the one on the left of the screen: the Host's right arm. */
  private armL: THREE.Object3D;
  private armR: THREE.Object3D;
  private restL: THREE.Quaternion;
  private restR: THREE.Quaternion;
  private shapes: THREE.Object3D[];

  constructor(gltf: GLTF, material: THREE.Material) {
    const scene = gltf.scene;
    this.root = scene;
    // every material of the model becomes a vertex colour, so the Host is one draw call
    const skinned: THREE.SkinnedMesh[] = [];
    scene.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(o as THREE.SkinnedMesh); });
    const parts: THREE.BufferGeometry[] = [];
    for (const mesh of skinned) {
      const c = (mesh.material as THREE.MeshStandardMaterial).color;
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'skinIndex', 'skinWeight'].includes(key)) g.deleteAttribute(key);
      const n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      parts.push(g);
    }
    const first = skinned[0];
    const body = new THREE.SkinnedMesh(mergeGeometries(parts, false)!, material);
    body.name = 'DA_Boss_Host_Merged';
    body.bind(first.skeleton, first.bindMatrix);
    body.castShadow = true;
    body.frustumCulled = false;        // skinned bounds do not follow the pose
    first.parent!.add(body);
    for (const mesh of skinned) mesh.removeFromParent();
    parts.forEach(g => g.dispose());

    const bone = (name: string) => scene.getObjectByName(name)!;
    this.head = bone('head');
    this.headY = this.head.position.y;
    this.armL = bone('arm_R');
    this.armR = bone('arm_L');
    this.restL = this.armL.quaternion.clone();
    this.restR = this.armR.quaternion.clone();
    this.shapes = SHAPES.map(bone);

    const clip = gltf.animations.find(c => c.name === 'welcome')!;
    // keep each turn blending the short way round from one key to the next
    for (const track of clip.tracks) {
      if (!(track instanceof THREE.QuaternionKeyframeTrack)) continue;
      const v = track.values;
      for (let i = 4; i < v.length; i += 4) {
        if (v[i] * v[i - 4] + v[i + 1] * v[i - 3] + v[i + 2] * v[i - 2] + v[i + 3] * v[i - 1] < 0) { v[i] = -v[i]; v[i + 1] = -v[i + 1]; v[i + 2] = -v[i + 2]; v[i + 3] = -v[i + 3]; }
      }
    }
    this.length = clip.duration;
    this.mixer = new THREE.AnimationMixer(scene);
    this.welcome = this.mixer.clipAction(clip);
    this.pose(0, 0, 0, 0, 0, 0);
  }

  /** Seconds into the welcome routine (0 when he is not playing it). */
  get time(): number { return this.playing ? this.welcome.time : 0; }

  /** Play the welcome routine, moving it on by dt. */
  host(dt: number) {
    if (!this.playing) { this.playing = true; this.welcome.reset().play(); }
    this.mixer.update(dt);
  }

  /** Jump to a moment of the routine (for screenshots and tests). */
  seek(t: number) {
    this.host(0);
    this.welcome.time = ((t % this.length) + this.length) % this.length;
    this.mixer.update(0);
  }

  /**
   * The show: the game poses him itself. Each arm turns about its shoulder by (x, y) radians from
   * resting on the desk; the head bobs by headUp and rolls by headRoll.
   */
  pose(lx: number, ly: number, rx: number, ry: number, headUp: number, headRoll: number) {
    if (this.playing) { this.playing = false; this.welcome.stop(); }
    this.armL.quaternion.setFromEuler(e.set(lx, ly, 0)).multiply(this.restL);
    this.armR.quaternion.setFromEuler(e.set(rx, ry, 0)).multiply(this.restR);
    this.head.position.y = this.headY + headUp;
    this.head.rotation.set(0, 0, headRoll);
    this.shapes.forEach((s, i) => s.scale.setScalar(i === 0 ? 1 : 0.001));     // fists for the fight
  }
}

const e = new THREE.Euler();
