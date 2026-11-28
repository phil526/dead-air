// Particles, shockwave rings and camera shake. All pooled and instanced.
import * as THREE from 'three';

const MAX = 1100;
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const s = new THREE.Vector3();
const e = new THREE.Euler();
const c = new THREE.Color();

interface Particle {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  life: number; max: number; size: number; grav: number; drag: number;
  r: number; g: number; b: number; spin: number; rot: number; grow: number;
}

export const CONFETTI = [0xff7fb5, 0x6fd3ff, 0xffe066, 0x8ff0a4, 0xc9a6ff, 0xffffff, 0xffa66b];

export class Fx {
  readonly group = new THREE.Group();
  shake = 0;
  private parts: Particle[] = [];
  private mesh: THREE.InstancedMesh;
  private rings: { mesh: THREE.Mesh; t: number; dur: number; r: number }[] = [];
  private flashes: { mesh: THREE.Mesh; t: number; dur: number; r: number }[] = [];
  scale = 1; // particle budget multiplier (lower on Low quality)

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ toneMapped: false }),
      MAX,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, c.set(1, 1, 1));
    this.group.add(this.mesh);
    for (let i = 0; i < 10; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.82, 1, 40),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      this.group.add(ring);
      this.rings.push({ mesh: ring, t: 0, dur: 0, r: 1 });
      const flash = new THREE.Mesh(
        new THREE.SphereGeometry(1, 14, 10),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
      );
      flash.visible = false;
      this.group.add(flash);
      this.flashes.push({ mesh: flash, t: 0, dur: 0, r: 1 });
    }
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: number, grav = 18, drag = 1.5, grow = 0) {
    if (this.parts.length >= MAX) return;
    c.setHex(color, THREE.SRGBColorSpace);
    this.parts.push({ x, y, z, vx, vy, vz, life, max: life, size, grav, drag, r: c.r, g: c.g, b: c.b, spin: (Math.random() - 0.5) * 14, rot: Math.random() * 6, grow });
  }

  /** A burst of toy stuffing and confetti. */
  burst(x: number, z: number, n: number, colors: number[], speed = 7, y = 0.8, size = 0.2) {
    n = Math.ceil(n * this.scale);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = speed * (0.3 + Math.random() * 0.8);
      this.spawn(x, y, z, Math.cos(a) * sp, 3 + Math.random() * 7, Math.sin(a) * sp, 0.5 + Math.random() * 0.6, size * (0.6 + Math.random() * 0.8), colors[(Math.random() * colors.length) | 0]);
    }
  }

  sparks(x: number, y: number, z: number, n: number, color: number, speed = 9) {
    n = Math.ceil(n * this.scale);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = speed * (0.4 + Math.random() * 0.7);
      this.spawn(x, y, z, Math.cos(a) * sp, 1 + Math.random() * 4, Math.sin(a) * sp, 0.15 + Math.random() * 0.2, 0.1 + Math.random() * 0.08, color, 6, 3);
    }
  }

  puff(x: number, y: number, z: number, color: number, size = 0.3, life = 0.4, vy = 1.5) {
    this.spawn(x, y, z, (Math.random() - 0.5) * 1.5, vy, (Math.random() - 0.5) * 1.5, life, size, color, 0, 2, 1.5);
  }

  ring(x: number, z: number, r: number, color: number, dur = 0.4) {
    const slot = this.rings.find(k => !k.mesh.visible) || this.rings[0];
    slot.mesh.visible = true;
    slot.mesh.position.set(x, 0.12, z);
    (slot.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    slot.t = 0; slot.dur = dur; slot.r = r;
  }

  flash(x: number, y: number, z: number, r: number, color: number, dur = 0.18) {
    const slot = this.flashes.find(k => !k.mesh.visible) || this.flashes[0];
    slot.mesh.visible = true;
    slot.mesh.position.set(x, y, z);
    (slot.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    slot.t = 0; slot.dur = dur; slot.r = r;
  }

  explosion(x: number, z: number, r: number, hostile: boolean) {
    const col = hostile ? 0xff5a3c : 0xffd27a;
    this.ring(x, z, r, hostile ? 0xff3b2f : 0xffffff, 0.35);
    this.flash(x, 0.8, z, Math.min(r, 6) * 0.55, col, 0.2);
    const n = Math.ceil(Math.min(40, 10 + r * 5) * this.scale);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = Math.min(r, 7) * (1 + Math.random() * 2.2);
      this.spawn(x, 0.6, z, Math.cos(a) * sp, 2 + Math.random() * 7, Math.sin(a) * sp, 0.35 + Math.random() * 0.4, 0.16 + Math.random() * 0.22, i % 3 === 0 ? 0xffffff : i % 3 === 1 ? col : 0xff9a4d, 10, 2.5);
    }
    for (let i = 0; i < 5 * this.scale; i++) {
      this.puff(x + (Math.random() - 0.5) * r, 0.6, z + (Math.random() - 0.5) * r, 0x8b82a8, 0.5, 0.7, 2.5);
    }
    this.shake = Math.min(1.2, this.shake + Math.min(0.9, r * 0.11));
  }

  update(dt: number) {
    const parts = this.parts;
    let n = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= p.grav * dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.06 && p.grav > 0) { p.y = 0.06; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; p.spin *= 0.5; }
      p.rot += p.spin * dt;
      const k = p.life / p.max;
      const size = p.size * (p.grow > 0 ? (1 + (1 - k) * p.grow) * Math.min(1, k * 3) : Math.min(1, k * 2.5));
      e.set(p.rot, p.rot * 0.7, 0);
      q.setFromEuler(e);
      v.set(p.x, p.y, p.z);
      s.set(size, size, size);
      m4.compose(v, q, s);
      this.mesh.setMatrixAt(n, m4);
      c.setRGB(p.r, p.g, p.b);
      this.mesh.setColorAt(n, c);
      parts[n++] = p;
    }
    parts.length = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;

    for (const r of this.rings) {
      if (!r.mesh.visible) continue;
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) { r.mesh.visible = false; continue; }
      const ease = 1 - (1 - k) * (1 - k);
      r.mesh.scale.setScalar(Math.max(0.01, r.r * ease));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
    }
    for (const f of this.flashes) {
      if (!f.mesh.visible) continue;
      f.t += dt;
      const k = f.t / f.dur;
      if (k >= 1) { f.mesh.visible = false; continue; }
      f.mesh.scale.setScalar(f.r * (0.4 + k * 0.8));
      (f.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85;
    }
    this.shake = Math.max(0, this.shake - dt * 2.6);
  }
}
