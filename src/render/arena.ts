// The studio set, laid out from the channel's arena data to match the approved
// Studio 13 sheet (09): eight-sided glossy floor, the Host's stage and glitter
// curtain at the top, two doors beside the stage and one each side, CRT
// monitors, APPLAUSE / ON AIR signs, seating, TV cameras and flight cases.
//
// Everything solid is Blender-built and placed here from the layout data: door frames and leaves,
// monitors, big screens, sign boxes, flight cases, cameras, seats and the stage riser
// (tools/blender/env_studio13.py), and the shell: walls, kerbs, audience stands, glitter curtain,
// marquee body and lighting truss (tools/blender/env_shell.py). Until those models have loaded,
// code-built blocks stand in. What stays drawn here is what moves or changes: the floor picture,
// bulbs, neon, lamp glow, sign lettering and the screens, which show approved pictures.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { corners } from '../sim/arena';
import type { ChannelDef, DoorDef, Reaction } from '../sim/channel';
import type { World } from '../sim/world';
import { PAL, merge, part } from './models';
import { picture, ready } from './pictures';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const FONT = '"Arial Black", Impact, system-ui, sans-serif';
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const cyl = (rt: number, rb: number, h: number, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg);

export const WALL_H = 3.3;
export const DOOR_H = 2.9;
/** Height of the middle of the studio's name sign above the stage. */
export const MARQUEE_Y = 6.7;

export interface Arena {
  group: THREE.Group;
  update(time: number, dt: number, world: World, frame: number, reaction: Reaction, onBreak: boolean): void;
  setReflections(on: boolean, size: number): void;
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}
function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A box standing on a wall line, pushed outwards so its inner face sits on the line. */
function wallBox(list: THREE.BufferGeometry[], x1: number, z1: number, x2: number, z2: number, h: number, t: number, color: number, y0 = 0, inset = 0) {
  const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz);
  if (L < 0.01) return;
  let nx = -dz / L, nz = dx / L;
  const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
  if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; }
  list.push(part(box(L, h, t), color, { x: mx + nx * (t / 2 + inset), y: y0 + h / 2, z: mz + nz * (t / 2 + inset), ry: Math.atan2(-dz, dx) }));
}

function colourBars(g: CanvasRenderingContext2D, w: number, h: number) {
  const cols = ['#e8e8e8', '#e8e04a', '#3fe0e0', '#3fd84a', '#e04fd8', '#e0403a', '#3a4fe0'];
  cols.forEach((c, i) => { g.fillStyle = c; g.fillRect((i * w) / 7, 0, w / 7 + 1, h * 0.74); });
  const low = ['#3a4fe0', '#16102a', '#e04fd8', '#16102a', '#3fe0e0', '#16102a', '#e8e8e8'];
  low.forEach((c, i) => { g.fillStyle = c; g.fillRect((i * w) / 7, h * 0.74, w / 7 + 1, h * 0.1); });
  g.fillStyle = '#0d0d14'; g.fillRect(0, h * 0.84, w, h * 0.16);
  g.fillStyle = '#fff'; g.fillRect(w * 0.18, h * 0.84, w * 0.16, h * 0.16);
}

function scanlines(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = 'rgba(0,0,0,.2)';
  for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 2);
}

function snow(g: CanvasRenderingContext2D, w: number, h: number) {
  const cell = 8;
  for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
    const v = (Math.random() * 255) | 0;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x, y, cell, cell);
  }
}

/** A lit sign: lettering in a dark box with a coloured border. */
function signTexture(text: string, color: string, glow: string, w = 512, h = 160): THREE.CanvasTexture {
  const [c, g] = canvas(w, h);
  g.fillStyle = '#1a0d10'; g.fillRect(0, 0, w, h);
  g.strokeStyle = color; g.lineWidth = h * 0.07; g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
  g.font = `900 ${h * 0.56}px ${FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = glow; g.shadowBlur = h * 0.2;
  g.fillStyle = color; g.fillText(text, w / 2, h * 0.54);
  g.shadowBlur = 0; g.fillStyle = '#fff'; g.globalAlpha = 0.75; g.fillText(text, w / 2, h * 0.54);
  return texture(c);
}

/** The studio's name for the marquee. `body` also draws the sign itself, for when its Blender model is missing. */
function marqueeTexture(name: string, body: boolean): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 256);
  if (body) {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#3a1470'); grad.addColorStop(1, '#22093f');
    g.fillStyle = grad;
    g.beginPath(); (g as any).roundRect(8, 8, 1008, 240, 120); g.fill();
    g.strokeStyle = hex(PAL.gold); g.lineWidth = 14; g.stroke();
  }
  const parts = name.split(' ');
  const num = parts.length > 1 ? parts.pop()! : '';
  const word = parts.join(' ');
  g.font = `italic 900 150px ${FONT}`;
  g.textBaseline = 'middle';
  const w1 = g.measureText(word + ' ').width, w2 = g.measureText(num).width;
  let x = 512 - (w1 + w2) / 2;
  g.shadowColor = '#c59bff'; g.shadowBlur = 26;
  g.fillStyle = '#efe3ff'; g.textAlign = 'left'; g.fillText(word, x, 134);
  x += w1;
  g.shadowColor = hex(PAL.gold);
  g.fillStyle = hex(PAL.gold); g.fillText(num, x, 134);
  return texture(c);
}

function curtainTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 512);
  const n = 44;
  for (let i = 0; i < n; i++) {
    const gold = i % 4 === 1;
    const x = (i * 1024) / n, w = 1024 / n;
    const grad = g.createLinearGradient(x, 0, x + w, 0);
    if (gold) { grad.addColorStop(0, '#7a5210'); grad.addColorStop(0.5, '#f2b53a'); grad.addColorStop(1, '#6b470c'); }
    else { grad.addColorStop(0, '#2a0b52'); grad.addColorStop(0.5, '#8a35d8'); grad.addColorStop(1, '#250a48'); }
    g.fillStyle = grad;
    g.fillRect(x, 0, w + 1, 512);
  }
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgba(255,${200 + ((i * 37) % 55)},255,${0.15 + ((i * 13) % 10) / 22})`;
    g.fillRect((i * 97.31) % 1024, (i * 53.77) % 512, 2, 3);
  }
  const shade = g.createLinearGradient(0, 0, 0, 512);
  shade.addColorStop(0, 'rgba(0,0,0,.55)'); shade.addColorStop(0.35, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.35)');
  g.fillStyle = shade; g.fillRect(0, 0, 1024, 512);
  return texture(c);
}

/** Door leaf: grey metal with yellow chevrons (sheet 09). */
function doorTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#3d3b4c'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#24222e'; g.lineWidth = 8; g.strokeRect(4, 4, 248, 248);
  g.strokeStyle = hex(PAL.hazard); g.lineWidth = 24; g.lineJoin = 'miter';
  for (let i = 0; i < 2; i++) {
    g.beginPath(); g.moveTo(60, 150 - i * 66); g.lineTo(128, 96 - i * 66); g.lineTo(196, 150 - i * 66); g.stroke();
  }
  return texture(c);
}

/** The Blender-built set pieces (assets/models/env_studio13.glb), by object name. Without them the code-built blocks stand in. */
export type SetKit = Record<string, THREE.BufferGeometry>;

const placeM = new THREE.Matrix4(), placeQ = new THREE.Quaternion(), placeE = new THREE.Euler();
/** A copy of a set piece moved into place (optionally turned about the upright axis and scaled). */
function placed(geo: THREE.BufferGeometry, o: { x?: number; y?: number; z?: number; ry?: number; sx?: number; sy?: number; sz?: number }): THREE.BufferGeometry {
  const g = geo.clone();
  placeQ.setFromEuler(placeE.set(0, o.ry || 0, 0));
  g.applyMatrix4(placeM.compose(new THREE.Vector3(o.x || 0, o.y || 0, o.z || 0), placeQ, new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)));
  return g;
}

export function buildArena(ch: ChannelDef, low: boolean, kit: SetKit = {}): Arena {
  const a = ch.arena;
  const group = new THREE.Group();
  const solid: THREE.BufferGeometry[] = [];   // lit set pieces, merged into one mesh
  /** Puts a Blender-built piece into the set; false if the kit does not hold it (the caller then builds a stand-in). */
  const put = (name: string, o: Parameters<typeof placed>[1]) => { if (!kit[name]) return false; solid.push(placed(kit[name], o)); return true; };
  const glow: THREE.BufferGeometry[] = [];    // neon and lamps, unlit
  const cs = corners(a);
  const st = a.stage;

  // ------------------------------------------------------------ floor
  const FW = a.hw + 1.6, FH = a.hh + 1.6;      // the floor picture covers a little more than the floor
  const TW = 2048, TH = Math.round((TW * FH) / FW);
  const [fc, fg] = canvas(TW, TH);
  const s = TW / (FW * 2);
  const X = (x: number) => (x + FW) * s, Z = (z: number) => (z + FH) * s;
  const logo = picture('logo');
  const octagon = (inset: number) => {
    fg.beginPath();
    const k = a.hw + a.hh - a.chamfer - inset * Math.SQRT2;
    const hw = a.hw - inset, hh = a.hh - inset;
    const pts: [number, number][] = [[-(k - hh), -hh], [k - hh, -hh], [hw, -(k - hw)], [hw, k - hw], [k - hh, hh], [-(k - hh), hh], [-hw, k - hw], [-hw, -(k - hw)]];
    pts.forEach(([x, z], i) => (i ? fg.lineTo(X(x), Z(z)) : fg.moveTo(X(x), Z(z))));
    fg.closePath();
  };
  const neon = (color: string, width: number, draw: () => void) => {
    fg.save();
    fg.shadowColor = color; fg.shadowBlur = 0.5 * s;
    fg.strokeStyle = color; fg.lineWidth = width * s; draw();
    fg.shadowBlur = 0; fg.strokeStyle = 'rgba(255,255,255,.8)'; fg.lineWidth = width * 0.3 * s; draw();
    fg.restore();
  };
  const stripes = (x: number, z: number, w: number, h: number, rot = 0) => {
    fg.save();
    fg.translate(X(x), Z(z)); fg.rotate(rot);
    fg.beginPath(); fg.rect((-w / 2) * s, (-h / 2) * s, w * s, h * s); fg.clip();
    fg.fillStyle = hex(PAL.hazard); fg.fillRect((-w / 2) * s, (-h / 2) * s, w * s, h * s);
    fg.strokeStyle = '#15121c'; fg.lineWidth = 0.22 * s;
    for (let k = -w; k < w; k += 0.62) { fg.beginPath(); fg.moveTo(k * s, (-h / 2) * s); fg.lineTo((k + h) * s, (h / 2) * s); fg.stroke(); }
    fg.restore();
  };
  const bolt = (x: number, z: number, size: number, color: string) => {
    fg.save(); fg.translate(X(x), Z(z)); fg.scale(size * s, size * s);
    fg.fillStyle = color;
    fg.beginPath(); fg.moveTo(0.1, -0.5); fg.lineTo(-0.28, 0.06); fg.lineTo(-0.02, 0.06); fg.lineTo(-0.12, 0.5); fg.lineTo(0.28, -0.1); fg.lineTo(0.02, -0.1); fg.closePath(); fg.fill();
    fg.restore();
  };
  const drawFloor = () => {
    fg.clearRect(0, 0, TW, TH);
    // surround: matte studio black
    fg.fillStyle = '#0b0914'; fg.fillRect(0, 0, TW, TH);
    // hazard stripe along the audience edge
    stripes(0, a.hh + 0.5, (a.hw - a.chamfer) * 2 + 0.6, 0.62);
    // the glossy tiles: partly see-through so the mirror underneath shows
    fg.save();
    octagon(0); fg.clip();
    fg.clearRect(0, 0, TW, TH);
    fg.fillStyle = low ? '#15112a' : 'rgba(17,13,34,0.80)';
    fg.fillRect(0, 0, TW, TH);
    const t = a.tile;
    for (let ix = -Math.ceil(FW / t); ix < Math.ceil(FW / t); ix++) {
      for (let iz = -Math.ceil(FH / t); iz < Math.ceil(FH / t); iz++) {
        const v = ((ix * 7 + iz * 13) % 5 + 5) % 5;
        fg.fillStyle = `rgba(${90 + v * 12},${70 + v * 10},${170 + v * 12},${0.03 + v * 0.012})`;
        fg.fillRect(X(ix * t), Z(iz * t), t * s, t * s);
      }
    }
    fg.strokeStyle = 'rgba(96,84,150,0.75)'; fg.lineWidth = 0.05 * s;
    for (let x = -Math.ceil(FW / t) * t; x <= FW; x += t) { fg.beginPath(); fg.moveTo(X(x), 0); fg.lineTo(X(x), TH); fg.stroke(); }
    for (let z = -Math.ceil(FH / t) * t; z <= FH; z += t) { fg.beginPath(); fg.moveTo(0, Z(z)); fg.lineTo(TW, Z(z)); fg.stroke(); }
    // pools of stage light
    const pool = fg.createRadialGradient(X(0), Z(-1), 1 * s, X(0), Z(0), a.hw * 1.05 * s);
    pool.addColorStop(0, 'rgba(160,110,255,0.20)'); pool.addColorStop(0.6, 'rgba(120,60,220,0.07)'); pool.addColorStop(1, 'rgba(0,0,0,0.30)');
    fg.fillStyle = pool; fg.fillRect(0, 0, TW, TH);

    // door mats with chevrons pointing on to the floor
    for (const d of a.doors) {
      fg.save();
      fg.translate(X(d.x + d.nx * 1.15), Z(d.z + d.nz * 1.15));
      fg.rotate(Math.atan2(d.nz, d.nx) - Math.PI / 2);
      fg.fillStyle = 'rgba(20,18,28,0.9)'; fg.fillRect(-a.doorHalf * s, -1.1 * s, a.doorHalf * 2 * s, 2.2 * s);
      fg.strokeStyle = hex(PAL.hazard); fg.lineWidth = 0.2 * s;
      fg.strokeRect(-a.doorHalf * s, -1.1 * s, a.doorHalf * 2 * s, 2.2 * s);
      fg.lineWidth = 0.26 * s;
      for (let i = 0; i < 2; i++) { fg.beginPath(); fg.moveTo(-1.0 * s, (-0.6 + i * 0.75) * s); fg.lineTo(0, (0.0 + i * 0.75) * s); fg.lineTo(1.0 * s, (-0.6 + i * 0.75) * s); fg.stroke(); }
      fg.restore();
    }

    // hazards (sheet 10), in their switched-off state
    for (const h of ch.hazards) {
      if (h.kind === 'zap') {
        const cols = Math.round((h.hw * 2) / t), rows = Math.round((h.hh * 2) / t);
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
          const x0 = h.x - h.hw + i * t, z0 = h.z - h.hh + j * t;
          fg.fillStyle = '#23212f'; fg.fillRect(X(x0), Z(z0), t * s, t * s);
          fg.fillStyle = '#34323f'; fg.fillRect(X(x0 + 0.1), Z(z0 + 0.1), (t - 0.2) * s, (t - 0.2) * s);
          fg.strokeStyle = '#55526a'; fg.lineWidth = 0.05 * s; fg.strokeRect(X(x0 + 0.1), Z(z0 + 0.1), (t - 0.2) * s, (t - 0.2) * s);
          fg.fillStyle = hex(PAL.hazard);
          for (const [cx, cz] of [[0.2, 0.2], [t - 0.2, 0.2], [0.2, t - 0.2], [t - 0.2, t - 0.2]]) { fg.beginPath(); fg.arc(X(x0 + cx), Z(z0 + cz), 0.07 * s, 0, Math.PI * 2); fg.fill(); }
          bolt(x0 + t / 2, z0 + t / 2, 0.8, '#77748c');
        }
      } else if (h.kind === 'saw') {
        const len = Math.hypot(h.bx - h.ax, h.bz - h.az), rot = Math.atan2(h.bz - h.az, h.bx - h.ax);
        const mx = (h.ax + h.bx) / 2, mz = (h.az + h.bz) / 2;
        stripes(mx, mz, len + 1.4, 0.7, rot);
        fg.save(); fg.translate(X(mx), Z(mz)); fg.rotate(rot);
        fg.fillStyle = '#2d2b3a'; fg.fillRect((-len / 2 - 0.6) * s, -0.24 * s, (len + 1.2) * s, 0.48 * s);
        fg.fillStyle = '#07060b'; fg.fillRect((-len / 2 - 0.4) * s, -0.07 * s, (len + 0.8) * s, 0.14 * s);
        fg.fillStyle = '#6b6880';
        for (const e of [-1, 1]) { fg.beginPath(); fg.arc(e * (len / 2 + 0.6) * s, 0, 0.3 * s, 0, Math.PI * 2); fg.fill(); }
        fg.restore();
      } else {
        fg.save(); fg.translate(X(h.x), Z(h.z));
        fg.fillStyle = hex(PAL.hazard); fg.beginPath(); fg.arc(0, 0, 0.95 * s, 0, Math.PI * 2); fg.fill();
        fg.fillStyle = '#15121c';
        for (let i = 0; i < 8; i++) { fg.beginPath(); fg.moveTo(0, 0); fg.arc(0, 0, 0.95 * s, (i / 8) * Math.PI * 2, ((i + 0.5) / 8) * Math.PI * 2); fg.closePath(); fg.fill(); }
        fg.fillStyle = '#1c1a26'; fg.beginPath(); fg.arc(0, 0, 0.7 * s, 0, Math.PI * 2); fg.fill();
        fg.restore();
        neon(hex(PAL.neonPurple), 0.08, () => { fg.beginPath(); fg.arc(X(h.x), Z(h.z), 1.12 * s, 0, Math.PI * 2); fg.stroke(); });
      }
    }

    // centre: the approved logo inside a pink neon ellipse
    fg.fillStyle = 'rgba(8,4,20,0.5)';
    fg.beginPath(); fg.ellipse(X(0), Z(0), 5.3 * s, 2.95 * s, 0, 0, Math.PI * 2); fg.fill();
    neon(hex(PAL.neonPink), 0.11, () => { fg.beginPath(); fg.ellipse(X(0), Z(0), 5.3 * s, 2.95 * s, 0, 0, Math.PI * 2); fg.stroke(); });
    if (ready(logo)) {
      const lw = 7.0, lh = (lw * logo.naturalHeight) / logo.naturalWidth;
      fg.save();
      fg.beginPath(); fg.ellipse(X(0), Z(0), 5.2 * s, 2.85 * s, 0, 0, Math.PI * 2); fg.clip();
      fg.globalCompositeOperation = 'lighter';
      fg.drawImage(logo, X(-lw / 2), Z(-lh / 2 - 0.1), lw * s, lh * s);
      fg.restore();
    }
    // purple neon strip round the edge
    neon(hex(PAL.neonPurple), 0.14, () => { octagon(0.3); fg.stroke(); });
    fg.restore();
  };
  drawFloor();
  const floorTex = texture(fc);
  if (!ready(logo)) logo.addEventListener('load', () => { drawFloor(); floorTex.needsUpdate = true; }, { once: true });

  const floorGeo = new THREE.PlaneGeometry(FW * 2, FH * 2);
  floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(floorGeo, new THREE.MeshPhongMaterial({ map: floorTex, transparent: !low, shininess: 90, specular: 0x554477 }));
  floor.receiveShadow = true;
  floor.renderOrder = 1;
  group.add(floor);

  // the mirror under the tiles
  const shape = new THREE.Shape();
  cs.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
  const mirrorGeo = new THREE.ShapeGeometry(shape);
  mirrorGeo.rotateX(-Math.PI / 2);
  let mirror: Reflector | null = null;
  const under = new THREE.Mesh(mirrorGeo, new THREE.MeshBasicMaterial({ color: 0x06040c }));
  under.position.y = -0.03;
  group.add(under);
  const setReflections = (on: boolean, size: number) => {
    if (mirror) { group.remove(mirror); mirror.getRenderTarget().dispose(); (mirror.material as THREE.Material).dispose(); mirror = null; }
    if (on && !low) {
      mirror = new Reflector(mirrorGeo, { textureWidth: size, textureHeight: Math.round(size * 0.6), color: 0x8a86a0, clipBias: 0.003 });
      mirror.position.y = -0.02;
      group.add(mirror);
    }
    under.visible = !mirror;
  };

  // the dark studio floor round the set
  const outGeo = new THREE.PlaneGeometry(90, 70);
  outGeo.rotateX(-Math.PI / 2);
  const outside = new THREE.Mesh(outGeo, new THREE.MeshPhongMaterial({ color: 0x0b0914, shininess: 20 }));
  outside.position.set(0, -0.05, -6);
  group.add(outside);

  // ------------------------------------------------------------ walls and doors
  const bulbs: { x: number; y: number; z: number; group: number }[] = [];
  const doorLeaves: { door: DoorDef; a: THREE.Mesh; b: THREE.Mesh; open: number; lamp: THREE.Mesh }[] = [];
  const doorTex = doorTexture();
  const leafMat = new THREE.MeshPhongMaterial({ map: doorTex, shininess: 40 });
  const builtMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 28, specular: 0x222233 });
  const edges: [number, number, number, number][] = cs.map((p, i) => [p[0], p[1], cs[(i + 1) % 8][0], cs[(i + 1) % 8][1]]);
  const doorEdge = (d: DoorDef) => edges.findIndex(([x1, z1, x2, z2]) => {
    const L = Math.hypot(x2 - x1, z2 - z1);
    return Math.abs(((x2 - x1) * (d.z - z1) - (z2 - z1) * (d.x - x1)) / L) < 0.2;
  });
  const used = new Set<number>();
  const T = 1.3;                                // wall thickness
  for (const d of a.doors) {
    const ei = doorEdge(d);
    if (ei < 0) continue;
    used.add(ei);
    const [x1, z1, x2, z2] = edges[ei];
    const tx = -d.nz, tz = d.nx;                // along the wall
    const at = (sv: number, out = 0): [number, number] => [d.x + tx * sv - d.nx * out, d.z + tz * sv - d.nz * out];
    const s1 = (x1 - d.x) * tx + (z1 - d.z) * tz, s2 = (x2 - d.x) * tx + (z2 - d.z) * tz;
    const lo = Math.min(s1, s2), hi = Math.max(s1, s2), hf = a.doorHalf;
    const [ax, az] = at(lo), [bx, bz] = at(-hf), [cx, cz] = at(hf), [dx, dz] = at(hi);
    const face = Math.atan2(d.nx, d.nz);
    if (kit.DA_Env_WallPanel && kit.DA_Env_WallLintel) {
      // panelled wall modules, a whole number of them along each stretch
      for (const [sa, sb] of [[lo, -hf], [hf, hi]]) {
        const L = sb - sa, n = Math.max(1, Math.round(L / 1.6));
        for (let i = 0; i < n; i++) { const [px, pz] = at(sa + (L * (i + 0.5)) / n); put('DA_Env_WallPanel', { x: px, z: pz, ry: face, sx: L / (n * 1.6) }); }
      }
      put('DA_Env_WallLintel', { x: d.x, z: d.z, ry: face, sx: hf / 2.2 });
    } else {
      wallBox(solid, ax, az, bx, bz, WALL_H, T, PAL.metal);
      wallBox(solid, cx, cz, dx, dz, WALL_H, T, PAL.metal);
      wallBox(solid, bx, bz, cx, cz, WALL_H - DOOR_H, T, PAL.metal, DOOR_H);
      wallBox(solid, ax, az, dx, dz, 0.25, T + 0.2, PAL.metalLight, WALL_H);          // coping
    }
    // gold frame with bulbs
    const ry = Math.atan2(-tz, tx);
    const framed = put('DA_Env_DoorFrame', { x: d.x, z: d.z, ry: Math.atan2(d.nx, d.nz) });
    for (const e of [-1, 1]) {
      const [px, pz] = at(e * (hf + 0.14), -0.06);
      if (!framed) solid.push(part(box(0.3, DOOR_H + 0.15, 0.28), PAL.gold, { x: px, y: (DOOR_H + 0.15) / 2, z: pz, ry }));
      for (let k = 0; k < 6; k++) bulbs.push({ x: px + d.nx * 0.16, y: 0.3 + k * 0.5, z: pz + d.nz * 0.16, group: k });
    }
    const [lx, lz] = at(0, -0.06);
    if (!framed) solid.push(part(box(hf * 2 + 0.58, 0.3, 0.28), PAL.gold, { x: lx, y: DOOR_H + 0.15, z: lz, ry }));
    for (let k = -4; k <= 4; k++) { const [qx, qz] = at(k * (hf / 4.4), -0.22); bulbs.push({ x: qx, y: DOOR_H + 0.15, z: qz, group: k + 4 }); }
    // the dark passage behind the door
    const [gx, gz] = at(0, 2.6);
    solid.push(part(box(hf * 2 + 0.4, DOOR_H + 0.3, 3.2), PAL.studioBlack, { x: gx, y: (DOOR_H + 0.3) / 2 - 0.02, z: gz, ry }));
    // sliding leaves
    const leafGeo = kit.DA_Env_DoorLeaf ?? new THREE.PlaneGeometry(hf, DOOR_H);
    const mk = (side: number) => {
      const m = new THREE.Mesh(leafGeo, kit.DA_Env_DoorLeaf ? builtMat : leafMat);
      m.rotation.y = Math.atan2(d.nx, d.nz);
      m.userData.side = side;
      group.add(m);
      return m;
    };
    // the purple lamp above the door (flashes when staff are coming)
    const lamp = new THREE.Mesh(box(1.5, 0.34, 0.2), new THREE.MeshBasicMaterial({ color: PAL.neonPurple, toneMapped: false }));
    const [mx, mz] = at(0, -0.12);
    lamp.position.set(mx, WALL_H - 0.12, mz);
    lamp.rotation.y = ry;
    group.add(lamp);
    doorLeaves.push({ door: d, a: mk(-1), b: mk(1), open: 0, lamp });
    // neon skirting
    wallBox(glow, ax, az, bx, bz, 0.1, 0.08, PAL.neonPurple, 0.04, -0.1);
    wallBox(glow, cx, cz, dx, dz, 0.1, 0.08, PAL.neonPurple, 0.04, -0.1);
  }
  // the north wall either side of the stage: banks of flight cases and monitors
  const gap = st.r + 0.5;
  const screens: { x: number; y: number; z: number; w: number; h: number; ry: number; feed: boolean }[] = [];
  for (const e of [-1, 1]) {
    const x1 = e * (a.hw - a.chamfer), x2 = e * gap;
    const n = 3, w = Math.abs(x1 - x2) / n;
    const banked = !!(kit.DA_Env_FlightCase && kit.DA_Env_BackPanel);
    if (banked) {
      const m = Math.max(1, Math.round(Math.abs(x1 - x2) / 1.6)), pw = Math.abs(x1 - x2) / m;
      for (let i = 0; i < m; i++) put('DA_Env_BackPanel', { x: Math.min(x1, x2) + pw * (i + 0.5), z: -a.hh - 1.6, sx: pw / 1.6 });
    } else {
      wallBox(solid, x1, -a.hh, x2, -a.hh, 1.05, 1.6, PAL.metalDark);               // flight cases
      wallBox(solid, x1, -a.hh, x2, -a.hh, 0.1, 1.7, PAL.metalLight, 1.05);
      wallBox(solid, x1, -a.hh, x2, -a.hh, WALL_H, 0.5, PAL.deepPurple, 0, 1.6);    // back wall
    }
    wallBox(glow, x1, -a.hh, x2, -a.hh, 0.1, 0.08, PAL.neonPurple, 0.04, -0.1);
    for (let i = 0; i < n; i++) {
      const x = Math.min(x1, x2) + w * (i + 0.5);
      if (banked) put('DA_Env_FlightCase', { x, z: -a.hh - 0.8, sx: w - 0.04, sy: 1.15, sz: 1.6 });   // a case under each monitor
      if (!put('DA_Env_CRT', { x, y: 1.185, z: -a.hh - 0.75, sx: (w - 0.14) / 1.56 }))
        solid.push(part(box(w - 0.14, 1.25, 1.1), 0x3a2a22, { x, y: 1.15 + 0.66, z: -a.hh - 0.75 }));  // stand-in cabinet
      screens.push({ x, y: 1.15 + 0.68, z: -a.hh - 0.18, w: w - 0.5, h: 0.95, ry: 0, feed: i === (e < 0 ? 2 : 0) });
    }
  }
  // kerbs along the audience side
  /** The unit normal of an edge of the floor, pointing away from the studio. */
  const outward = (i: number): [number, number] => {
    const [x1, z1, x2, z2] = edges[i], L = Math.hypot(x2 - x1, z2 - z1);
    const nx = -(z2 - z1) / L, nz = (x2 - x1) / L;
    return nx * (x1 + x2) + nz * (z1 + z2) < 0 ? [-nx, -nz] : [nx, nz];
  };
  const kerbed = (i: number) => !used.has(i) && i !== 0;
  edges.forEach(([x1, z1, x2, z2], i) => {
    if (!kerbed(i)) return;
    const [nx, nz] = outward(i);
    if (!put('DA_Env_Kerb', { x: (x1 + x2) / 2, z: (z1 + z2) / 2, ry: Math.atan2(-nx, -nz), sx: Math.hypot(x2 - x1, z2 - z1) }))
      wallBox(solid, x1, z1, x2, z2, 0.24, 0.6, PAL.metalDark);
    wallBox(glow, x1, z1, x2, z2, 0.1, 0.1, PAL.neonPurple, 0.24, 0.1);
  });
  // blocks standing on two edges of the floor leave a wedge open between them at the corner: close it
  cs.forEach(([x, z], i) => {
    const e1 = (i + 7) % 8, e2 = i;
    const [n1x, n1z] = outward(e1), [n2x, n2z] = outward(e2);
    const ry = Math.atan2(-(n1x + n2x), -(n1z + n2z));
    if (used.has(e1) || used.has(e2)) put('DA_Env_WallCorner', { x, z, ry });
    else if (kerbed(e1) && kerbed(e2)) put('DA_Env_KerbCorner', { x, z, ry });
  });

  // ------------------------------------------------------------ stage, curtain, marquee
  if (!put('DA_Env_StageRiser', { x: st.x, z: st.z, sx: (st.r + 0.15) / 4.55, sz: (st.r + 0.15) / 4.55 })) {
    solid.push(part(cyl(st.r, st.r + 0.15, 0.55, 40), 0x1d1530, { x: st.x, y: 0.275, z: st.z }));
    solid.push(part(cyl(st.r - 0.5, st.r - 0.5, 0.06, 40), 0x2b1d4a, { x: st.x, y: 0.58, z: st.z }));
  }
  const ringGeo = new THREE.TorusGeometry(st.r + 0.2, 0.07, 6, 48);
  ringGeo.rotateX(Math.PI / 2);
  glow.push(part(ringGeo, PAL.neonPurple, { x: st.x, y: 0.1, z: st.z }));
  const ring2 = new THREE.TorusGeometry(st.r - 0.05, 0.05, 6, 48);
  ring2.rotateX(Math.PI / 2);
  glow.push(part(ring2, PAL.neonPink, { x: st.x, y: 0.58, z: st.z }));
  for (let i = 0; i < 20; i++) {
    const an = Math.PI * (0.04 + (0.92 * i) / 19);
    bulbs.push({ x: st.x + Math.cos(an) * (st.r + 0.02), y: 0.32, z: st.z + Math.sin(an) * (st.r + 0.02), group: i });
  }
  const curtainZ = st.z - st.r - 0.5;
  let curtain: THREE.Mesh;
  if (kit.DA_Env_Curtain) {
    // the Blender strands, drawn unlit like every lamp-lit thing here; the stage light falls off towards the top and the foot
    const cg = kit.DA_Env_Curtain.clone(), pos = cg.getAttribute('position'), colr = cg.getAttribute('color');
    for (let i = 0; i < pos.count; i++) {
      const v = pos.getY(i) / 7.5;
      const k = v > 0.65 ? 1 - ((v - 0.65) / 0.35) * 0.55 : 0.65 + (v / 0.65) * 0.35;
      colr.setXYZ(i, colr.getX(i) * k, colr.getY(i) * k, colr.getZ(i) * k);
    }
    curtain = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: 0xbbbbbb }));
    curtain.position.set(st.x, 0, curtainZ);
  } else {
    curtain = new THREE.Mesh(new THREE.PlaneGeometry(26, 7.5), new THREE.MeshBasicMaterial({ map: curtainTexture(), toneMapped: false, color: 0xbbbbbb }));
    curtain.position.set(st.x, 3.75, curtainZ);
  }
  group.add(curtain);
  const signBuilt = put('DA_Env_Marquee', { x: st.x, y: MARQUEE_Y, z: curtainZ + 0.44 });
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), new THREE.MeshBasicMaterial({ map: marqueeTexture(ch.name, !signBuilt), transparent: true, toneMapped: false }));
  marquee.position.set(st.x, MARQUEE_Y, curtainZ + 0.5);
  group.add(marquee);
  // the lighting truss across the top of the set, with a row of stage lamps (sheet 09)
  if (kit.DA_Env_Truss && kit.DA_Env_Spotlight) {
    const ty = MARQUEE_Y + 2.6, tz = curtainZ + 0.64, lampColours = [PAL.neonPurple, PAL.gold, PAL.neonPink];
    for (let i = 0; i < 10; i++) put('DA_Env_Truss', { x: st.x - 13 + 2.6 * (i + 0.5), y: ty, z: tz });
    for (let i = 0; i < 9; i++) {
      const x = st.x - 10.4 + 2.6 * i;
      if (Math.abs(x - st.x) < 0.1) continue;                    // the marquee hangs in the middle
      put('DA_Env_Spotlight', { x, y: ty - 0.24, z: tz });
      glow.push(part(new THREE.SphereGeometry(0.15, 8, 6), lampColours[i % 3], { x, y: ty - 0.24 - 0.67, z: tz + 0.31 }));
    }
  }
  for (let i = 0; i < 30; i++) {
    const u = i / 30, per = 2 * (9 + 1.4 * Math.PI);
    // bulbs round a rounded rectangle
    let d = u * per, bx = 0, by = 0;
    const hwm = 4.5, r = 1.4;
    if (d < hwm * 2) { bx = -hwm + d; by = r; }
    else if ((d -= hwm * 2) < Math.PI * r) { bx = hwm + Math.sin(d / r) * r; by = Math.cos(d / r) * r; }
    else if ((d -= Math.PI * r) < hwm * 2) { bx = hwm - d; by = -r; }
    else { d -= hwm * 2; bx = -hwm - Math.sin(d / r) * r; by = -Math.cos(d / r) * r; }
    bulbs.push({ x: st.x + bx, y: MARQUEE_Y + by, z: curtainZ + 0.62, group: i });
  }

  // big CRT screens up in the back corners, showing the Host (sheet 13)
  for (const e of [-1, 1]) {
    const x = e * 18.6, z = -a.hh - 0.6, ry = -e * 0.5;
    const fx = Math.sin(ry), fz = Math.cos(ry);
    if (!put('DA_Env_BigScreen', { x, y: 5.6, z, ry })) {
      solid.push(part(box(6.4, 4.8, 1.2), 0x2c2c38, { x: x - fx * 0.66, y: 5.6, z: z - fz * 0.66, ry }));
      solid.push(part(box(0.6, 3.4, 0.6), PAL.metalDark, { x: x - fx * 0.7, y: 1.7, z: z - fz * 0.7 }));
    }
    screens.push({ x, y: 5.6, z, w: 5.7, h: 4.2, ry, feed: true });
  }

  // ------------------------------------------------------------ signs
  const signs: { mesh: THREE.Mesh; kind: 'applause' | 'onair' }[] = [];
  const doorFor = (id: string) => a.doors.find(d => d.id === id) || a.doors[0];
  const mkSign = (d: DoorDef, text: string, color: string, glowC: string, kind: 'applause' | 'onair') => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.44), new THREE.MeshBasicMaterial({ map: signTexture(text, color, glowC), toneMapped: false }));
    mesh.position.set(d.x - d.nx * 0.9, WALL_H + 1.25, d.z - d.nz * 0.9);
    mesh.rotation.y = Math.atan2(d.nx, d.nz);
    if (!put('DA_Env_SignBox', { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z, ry: mesh.rotation.y }))
      solid.push(part(box(4.9, 1.7, 0.3), PAL.metalDark, { x: d.x - d.nx * 1.08, y: WALL_H + 1.25, z: d.z - d.nz * 1.08, ry: mesh.rotation.y }));
    group.add(mesh);
    signs.push({ mesh, kind });
  };
  mkSign(doorFor('NW'), 'APPLAUSE', '#ffa23a', '#ff7a00', 'applause');
  mkSign(doorFor('NE'), 'ON AIR', '#ff4a4a', '#ff0000', 'onair');

  // ------------------------------------------------------------ seating
  const seatGeo = kit.DA_Env_Seat ?? merge([
    part(box(0.78, 0.2, 0.6), PAL.seat, { y: 0.1 }),
    part(box(0.78, 0.7, 0.16), PAL.seat, { y: 0.45, z: -0.28 }),
    part(box(0.82, 0.08, 0.2), PAL.seatDark, { y: 0.82, z: -0.28 }),
  ]);
  const seats: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  const seatBlock = (ox: number, oz: number, tx: number, tz: number, outx: number, outz: number, cols: number, rows: number, y0: number, stand: string) => {
    const face = Math.atan2(-outx, -outz);
    const built = put(stand, { x: ox, z: oz, ry: face });        // the tiers, stairs and railings in one Blender piece
    for (let r = 0; r < rows; r++) {
      const y = y0 + r * 0.55;
      const cx = ox + outx * (r * 1.1), cz = oz + outz * (r * 1.1);
      if (!built) solid.push(part(box(cols * 0.92 + 0.4, y, 1.12), PAL.deepPurple, { x: cx, y: y / 2, z: cz, ry: Math.atan2(-tz, tx) }));
      for (let c = 0; c < cols; c++) {
        const sv = (c - (cols - 1) / 2) * 0.92;
        dummy.position.set(cx + tx * sv, y, cz + tz * sv);
        dummy.rotation.set(0, face, 0);
        dummy.updateMatrix();
        seats.push(dummy.matrix.clone());
      }
    }
  };
  for (const d of a.doors) {
    const tx = -d.nz, tz = d.nx;
    const side = Math.abs(d.nx) > 0.9;
    // the two stands are built for exactly these rows and columns (tools/blender/env_shell.py)
    seatBlock(d.x - d.nx * 2.9, d.z - d.nz * 2.9 + (side ? -0.4 : 0), tx, tz, -d.nx, -d.nz, side ? 10 : 8, side ? 6 : 4, WALL_H + 0.2, side ? 'DA_Env_StandSide' : 'DA_Env_StandCorner');
  }
  const seatMesh = new THREE.InstancedMesh(seatGeo, new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 30 }), seats.length);
  seats.forEach((m, i) => seatMesh.setMatrixAt(i, m));
  seatMesh.frustumCulled = false;
  group.add(seatMesh);

  // ------------------------------------------------------------ TV cameras and flight cases
  for (const e of [-1, 1]) {
    const x = e * (a.hw - 1.3), z = a.hh - 0.2;
    const ry = Math.atan2(-x, -z);
    if (!put('DA_Env_Camera', { x, z, ry })) {
      solid.push(part(cyl(0.9, 1.0, 0.25, 12), PAL.metalDark, { x, y: 0.2, z }));                     // dolly
      for (let k = 0; k < 3; k++) solid.push(part(cyl(0.06, 0.06, 1.7, 6), PAL.metalLight, { x: x + Math.cos(k * 2.09) * 0.4, y: 1.0, z: z + Math.sin(k * 2.09) * 0.4, rz: Math.cos(k * 2.09) * 0.3, rx: -Math.sin(k * 2.09) * 0.3 }));
      solid.push(part(cyl(0.12, 0.12, 0.5, 8), PAL.metalDark, { x, y: 1.95, z }));
      solid.push(part(box(1.0, 0.8, 1.7), PAL.metal, { x, y: 2.6, z, ry }));                          // camera body
      solid.push(part(box(0.6, 0.5, 0.7), PAL.metalDark, { x: x + Math.sin(ry) * 1.1, y: 2.6, z: z + Math.cos(ry) * 1.1, ry }));  // lens hood
      solid.push(part(box(0.7, 0.5, 0.12), PAL.metalDark, { x: x - Math.sin(ry) * 0.9, y: 2.75, z: z - Math.cos(ry) * 0.9, ry }));
    }
    screens.push({ x: x - Math.sin(ry) * 0.98, y: 2.75, z: z - Math.cos(ry) * 0.98, w: 0.56, h: 0.38, ry: ry + Math.PI, feed: false });
    glow.push(part(new THREE.SphereGeometry(0.07, 8, 6), 0xff3030, { x: x + Math.sin(ry) * 0.3, y: 3.08, z: z + Math.cos(ry) * 0.3 }));
    // flight cases
    const cases: [number, number, number, number, number][] = [[2.6, 0.4, 1.5, 1.0, 0.3], [3.4, -1.4, 1.2, 0.9, -0.2], [2.9, -1.3, 1.0, 0.6, 0.5]];
    cases.forEach(([ox, oz, w, h, r], i) => {
      const cx = x + e * ox, cz = z + oz, y0 = i === 2 ? 0.9 : 0;
      if (put('DA_Env_FlightCase', { x: cx, y: y0, z: cz, ry: r * e, sx: w, sy: h, sz: w * 0.8 })) return;
      solid.push(part(box(w, h, w * 0.8), 0x22202c, { x: cx, y: y0 + h / 2, z: cz, ry: r * e }));
      solid.push(part(box(w + 0.06, 0.08, w * 0.8 + 0.06), PAL.metalLight, { x: cx, y: y0 + h, z: cz, ry: r * e }));
      solid.push(part(box(w + 0.06, 0.08, w * 0.8 + 0.06), PAL.metalLight, { x: cx, y: y0 + 0.04, z: cz, ry: r * e }));
    });
  }

  // ------------------------------------------------------------ merge the set
  const setMesh = new THREE.Mesh(merge(solid), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 28, specular: 0x222233 }));
  setMesh.castShadow = false; setMesh.receiveShadow = true;
  group.add(setMesh);
  const glowMesh = new THREE.Mesh(merge(glow), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  group.add(glowMesh);

  // bulbs: one instanced mesh, chasing
  const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length);
  const col = new THREE.Color();
  bulbs.forEach((b, i) => { dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); bulbMesh.setMatrixAt(i, dummy.matrix); bulbMesh.setColorAt(i, col.setHex(PAL.gold)); });
  bulbMesh.frustumCulled = false;
  group.add(bulbMesh);

  // ------------------------------------------------------------ screens
  const [feedC, feedG] = canvas(320, 240);
  const feedTex = texture(feedC);
  const [barC, barG] = canvas(160, 120);
  colourBars(barG, 160, 120); scanlines(barG, 160, 120);
  const barTex = texture(barC);
  const feedMat = new THREE.MeshBasicMaterial({ map: feedTex, toneMapped: false });
  const barMat = new THREE.MeshBasicMaterial({ map: barTex, toneMapped: false });
  for (const sc of screens) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sc.w, sc.h), sc.feed ? feedMat : barMat);
    m.position.set(sc.x, sc.y, sc.z);
    m.rotation.y = sc.ry;
    group.add(m);
  }

  // ------------------------------------------------------------ stage lighting beams
  const beams: THREE.Mesh[] = [];
  if (!low) {
    const spots: [number, number, number][] = [[-9, -4, PAL.neonPurple], [9, -4, PAL.neonPurple], [-4, 3, PAL.gold], [4, 3, PAL.gold], [0, -13, PAL.gold], [-13, 2, PAL.neonPink], [13, 2, PAL.neonPink]];
    for (const [x, z, c] of spots) {
      const g = new THREE.ConeGeometry(3.2, 16, 20, 1, true);
      g.translate(0, -8, 0);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.position.set(x * 0.6, 16, z * 0.6 - 3);
      m.userData.tx = x; m.userData.tz = z;
      m.renderOrder = 3;
      group.add(m);
      beams.push(m);
    }
  }

  // ------------------------------------------------------------ the audience in the dark
  const crowdN = low ? 40 : 90;
  // two Blender silhouettes, one with its arms in the air; a third of the crowd is cheering
  const crowdA = kit.DA_Env_AudienceA ?? merge([part(new THREE.SphereGeometry(0.42, 10, 8), 0x1c1030, { y: 1.5 }), part(new THREE.CapsuleGeometry(0.46, 0.7, 3, 8), 0x150b26, { y: 0.7 })]);
  const crowdMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 10 });
  const crowdPos: { x: number; z: number; ph: number; mesh: number; slot: number }[] = [];
  const crowdCount = [0, 0];
  for (let i = 0; i < crowdN; i++) {
    const row = i % 3, mesh = (i * 7) % 3 === 0 ? 1 : 0;
    crowdPos.push({ x: ((i / crowdN) * 2 - 1) * (a.hw + 3) + ((i * 37) % 10) * 0.05, z: a.hh + 2.2 + row * 1.25, ph: i * 1.7, mesh, slot: crowdCount[mesh]++ });
  }
  const crowd = [new THREE.InstancedMesh(crowdA, crowdMat, crowdCount[0]), new THREE.InstancedMesh(kit.DA_Env_AudienceB ?? crowdA, crowdMat, crowdCount[1])];
  for (const c of crowd) { c.frustumCulled = false; group.add(c); }

  // ------------------------------------------------------------ per-frame
  let lastPic = '', staticT = 0, feedT = 1;
  const drawFeed = (pic: string, caption: string, time: number) => {
    const im = picture(pic);
    if (staticT > 0 || !ready(im)) snow(feedG, 320, 240);
    else {
      feedG.drawImage(im, 0, 0, 320, 240);
      if (caption) {
        feedG.fillStyle = 'rgba(20,8,40,.88)'; feedG.fillRect(0, 196, 320, 44);
        feedG.fillStyle = hex(PAL.gold); feedG.fillRect(0, 194, 320, 3);
        feedG.font = `italic 900 24px ${FONT}`; feedG.textAlign = 'center'; feedG.textBaseline = 'middle';
        feedG.fillStyle = '#fff'; feedG.fillText(caption, 160, 219, 304);
      }
      // a rolling bar, like a camera pointed at a television
      const y = (time * 60) % 300 - 30;
      feedG.fillStyle = 'rgba(255,255,255,.07)'; feedG.fillRect(0, y, 320, 26);
    }
    scanlines(feedG, 320, 240);
    feedTex.needsUpdate = true;
  };

  const update = (time: number, dt: number, world: World, frame: number, reaction: Reaction, onBreak: boolean) => {
    // chase lights
    const speed = world.phase === 'boss' || world.phase === 'bossIntro' ? 9 : 5;
    for (let i = 0; i < bulbs.length; i++) {
      const on = (Math.floor(time * speed) + bulbs[i].group) % 3 !== 0;
      bulbMesh.setColorAt(i, col.setHex(on ? 0xffd97a : 0x6b4a16));
    }
    if (bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true;

    // doors slide open when staff are about to come through
    for (const dl of doorLeaves) {
      const d = dl.door, busy = world.doorBusy(d.id);
      dl.open += ((busy ? 1 : 0) - dl.open) * Math.min(1, dt * 7);
      const tx = -d.nz, tz = d.nx, hf = a.doorHalf;
      for (const m of [dl.a, dl.b]) {
        const side = m.userData.side as number;
        const sv = side * (hf / 2 + dl.open * hf * 0.96);
        m.position.set(d.x + tx * sv - d.nx * 0.35, DOOR_H / 2, d.z + tz * sv - d.nz * 0.35);
      }
      (dl.lamp.material as THREE.MeshBasicMaterial).color.setHex(busy && Math.sin(time * 18) > 0 ? 0xff5a3a : PAL.neonPurple);
    }

    // the Host on the monitors
    const pr = ch.presenter;
    const pic = onBreak ? pr.breakArt : pr.reactions[reaction].art;
    const caption = onBreak ? '' : pr.reactions[reaction].caption;
    if (pic !== lastPic) { lastPic = pic; staticT = 0.18; feedT = 1; }
    staticT -= dt;
    feedT += dt;
    if (feedT > (staticT > 0 ? 0.04 : 0.1)) { feedT = 0; drawFeed(pic, caption, time); }

    // signs
    const loud = world.ratings > 60 || world.combo >= 10;
    for (const sg of signs) {
      const mat = sg.mesh.material as THREE.MeshBasicMaterial;
      const on = sg.kind === 'onair' ? world.phase !== 'break' && world.phase !== 'clear' : loud && Math.sin(time * 7) > -0.3;
      mat.color.setScalar(on ? 1 : 0.22);
    }

    // beams sway
    for (let i = 0; i < beams.length; i++) {
      const b = beams[i];
      const tx = b.userData.tx + Math.sin(time * 0.6 + i * 2.1) * 2.5, tz = b.userData.tz + Math.cos(time * 0.5 + i * 1.3) * 1.8;
      b.rotation.z = Math.atan2(tx - b.position.x, 16) * -1;
      b.rotation.x = Math.atan2(tz - b.position.z, 16);
    }

    // the crowd bobs with the ratings
    if (frame % 2 === 0) {
      const amp = 0.05 + (world.ratings / 100) * 0.3;
      for (let i = 0; i < crowdN; i++) {
        const c = crowdPos[i];
        dummy.position.set(c.x, -0.3 + Math.abs(Math.sin(time * (3 + (i % 5) * 0.4) + c.ph)) * amp, c.z);
        dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
        dummy.updateMatrix();
        crowd[c.mesh].setMatrixAt(c.slot, dummy.matrix);
      }
      for (const c of crowd) c.instanceMatrix.needsUpdate = true;
    }
  };

  return { group, update, setReflections };
}
