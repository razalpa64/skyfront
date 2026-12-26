// shared/mathx.js
// Engine-agnostic vector (Vec3) and quaternion math.
// Used by BOTH the server (authoritative sim) and the client (prediction)
// so the same (state, input, dt) -> nextState holds on both sides.

export function v(x = 0, y = 0, z = 0) { return { x, y, z }; }
export function vclone(a) { return { x: a.x, y: a.y, z: a.z }; }
export function vadd(a, b) { return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }; }
export function vsub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
export function vscale(a, s) { return { x: a.x * s, y: a.y * s, z: a.z * s }; }
export function vdot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
export function vcross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}
export function vlen(a) { return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z); }
export function vnorm(a) {
  const l = vlen(a);
  return l > 1e-9 ? { x: a.x / l, y: a.y / l, z: a.z / l } : { x: 0, y: 0, z: 0 };
}
export function vlerp(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

// Quaternion as {x,y,z,w}, unit.
export function qIdentity() { return { x: 0, y: 0, z: 0, w: 1 }; }
export function qNorm(q) {
  const l = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w) || 1;
  return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l };
}
export function qMul(a, b) {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}
export function qFromAxisAngle(axis, angle) {
  const h = angle / 2;
  const s = Math.sin(h);
  return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(h) };
}
// Rotate vector v by unit quaternion q (q * v * q^-1).
export function qRotate(q, vec) {
  const { x, y, z, w } = q;
  const vx = vec.x, vy = vec.y, vz = vec.z;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return {
    x: vx + w * tx + (y * tz - z * ty),
    y: vy + w * ty + (z * tx - x * tz),
    z: vz + w * tz + (x * ty - y * tx),
  };
}
export function qSlerp(a, b, t) {
  let cos = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  let bb = b;
  if (cos < 0) { bb = { x: -b.x, y: -b.y, z: -b.z, w: -b.w }; cos = -cos; }
  if (cos > 0.9995) {
    return qNorm({
      x: a.x + (bb.x - a.x) * t,
      y: a.y + (bb.y - a.y) * t,
      z: a.z + (bb.z - a.z) * t,
      w: a.w + (bb.w - a.w) * t,
    });
  }
  const theta0 = Math.acos(cos);
  const theta = theta0 * t;
  const sin = Math.sin(theta0);
  const s0 = Math.cos(theta) - cos * Math.sin(theta) / sin;
  const s1 = Math.sin(theta) / sin;
  return {
    x: a.x * s0 + bb.x * s1,
    y: a.y * s0 + bb.y * s1,
    z: a.z * s0 + bb.z * s1,
    w: a.w * s0 + bb.w * s1,
  };
}

// Body axes from orientation. Convention: forward=+Z, up=+Y, right=+X.
export function basisFromQuat(q) {
  return {
    f: qRotate(q, { x: 0, y: 0, z: 1 }),
    u: qRotate(q, { x: 0, y: 1, z: 0 }),
    r: qRotate(q, { x: 1, y: 0, z: 0 }),
  };
}

export function clamp(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
