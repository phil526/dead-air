// Geometry of the eight-sided studio floor. Pure maths, shared by the
// simulation, the bot and the renderer.
import type { ArenaDef, DoorDef } from './channel';

const R2 = Math.SQRT2;

/** Sum |x| + |z| allowed on the cut corners. */
export const diag = (a: ArenaDef) => a.hw + a.hh - a.chamfer;

/** The eight corners, clockwise from the left end of the north wall (for scenery). */
export function corners(a: ArenaDef): [number, number][] {
  const c = a.chamfer;
  return [
    [-a.hw + c, -a.hh], [a.hw - c, -a.hh], [a.hw, -a.hh + c], [a.hw, a.hh - c],
    [a.hw - c, a.hh], [-a.hw + c, a.hh], [-a.hw, a.hh - c], [-a.hw, -a.hh + c],
  ];
}

export function inside(a: ArenaDef, x: number, z: number, margin = 0): boolean {
  const ax = Math.abs(x), az = Math.abs(z);
  return ax <= a.hw - margin && az <= a.hh - margin && ax + az <= diag(a) - margin * R2;
}

/** Pushes a circle back inside the floor. Returns true if it was touching a wall. */
export function confine(a: ArenaDef, o: { x: number; z: number }, r: number): boolean {
  let hit = false;
  const mx = a.hw - r, mz = a.hh - r;
  if (o.x > mx) { o.x = mx; hit = true; } else if (o.x < -mx) { o.x = -mx; hit = true; }
  if (o.z > mz) { o.z = mz; hit = true; } else if (o.z < -mz) { o.z = -mz; hit = true; }
  const over = Math.abs(o.x) + Math.abs(o.z) - (diag(a) - r * R2);
  if (over > 0) {
    o.x -= Math.sign(o.x) * over * 0.5;
    o.z -= Math.sign(o.z) * over * 0.5;
    hit = true;
  }
  return hit;
}

/** Distance from a point inside the floor to the wall along a direction. */
export function rayToWall(a: ArenaDef, x: number, z: number, dx: number, dz: number): number {
  let t = 80;
  if (dx > 1e-5) t = Math.min(t, (a.hw - x) / dx); else if (dx < -1e-5) t = Math.min(t, (-a.hw - x) / dx);
  if (dz > 1e-5) t = Math.min(t, (a.hh - z) / dz); else if (dz < -1e-5) t = Math.min(t, (-a.hh - z) / dz);
  const d = diag(a);
  for (let sx = -1; sx <= 1; sx += 2) {
    for (let sz = -1; sz <= 1; sz += 2) {
      const den = sx * dx + sz * dz;
      if (den > 1e-5) t = Math.min(t, (d - (sx * x + sz * z)) / den);
    }
  }
  return Math.max(0, t);
}

/** True inside the short corridor behind a door (where staff queue up to come on). */
export function inDoorway(a: ArenaDef, x: number, z: number, slack = 0): boolean {
  for (const d of a.doors) {
    const rx = x - d.x, rz = z - d.z;
    const depth = -(rx * d.nx + rz * d.nz);
    const lat = -rx * d.nz + rz * d.nx;
    if (depth > -0.6 && depth < 4.2 && Math.abs(lat) < a.doorHalf + slack) return true;
  }
  return false;
}

export const doorOf = (a: ArenaDef, id: string): DoorDef => a.doors.find(d => d.id === id) || a.doors[0];

/** A random point on the floor, at least `margin` from every wall. */
export function randomPoint(a: ArenaDef, rng: () => number, margin: number): { x: number; z: number } {
  for (let i = 0; i < 30; i++) {
    const x = (rng() * 2 - 1) * (a.hw - margin), z = (rng() * 2 - 1) * (a.hh - margin);
    if (inside(a, x, z, margin)) return { x, z };
  }
  return { x: 0, z: 0 };
}
