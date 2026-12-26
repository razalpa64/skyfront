// shared/terrain.js
// Deterministic procedural heightfield. Imported by BOTH the client (mesh)
// and the server (ground-collision). Same function => same world everywhere.

function hash2(ix, iz) {
  let n = (ix | 0) * 374761393 + (iz | 0) * 668265263;
  n = (n ^ (n >> 13)) >>> 0;
  n = (n * 1274126177) >>> 0;
  n = (n ^ (n >> 16)) >>> 0;
  return (n >>> 0) / 4294967295;
}
function smooth(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  const u = smooth(fx), v = smooth(fz);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}
function fbm(x, z) {
  let f = 0, amp = 0.5, freq = 1;
  for (let o = 0; o < 5; o++) {
    f += amp * vnoise(x * freq, z * freq);
    freq *= 2; amp *= 0.5;
  }
  return f; // ~[0,1)
}

const S = 0.000045;
export function heightAt(x, z) {
  // Large-scale landform.
  const base = fbm(x * S + 100, z * S + 100);
  let mountains = Math.pow(base, 2.3) * 2700;
  // Ridged detail for sharper peaks.
  const ridge = 1 - Math.abs(fbm(x * S * 0.6 + 50, z * S * 0.6 + 50) * 2 - 1);
  let h = mountains * (0.45 + 0.55 * ridge);

  // A sinuous canyon carved through the terrain.
  const canyonCenter = Math.sin(x * 0.00009) * 5200 + Math.cos(x * 0.00021) * 1800;
  const d = Math.abs(z - canyonCenter);
  const carve = smooth(d / 1500);
  h = h * carve - (1 - carve) * 420;

  // Flatten a central plain for the airbase / arena.
  const r = Math.sqrt(x * x + z * z);
  const plain = smooth((r - 2600) / 5200);
  h = h * plain;

  // Fine detail, faded out over the flat airbase plain as well.
  h += (fbm(x * 0.00035, z * 0.00035) - 0.5) * 45 * plain;
  return h;
}

// Surface normal via central differences (client shading + slope splatting).
export function normalAt(x, z, eps = 4) {
  const hL = heightAt(x - eps, z), hR = heightAt(x + eps, z);
  const hD = heightAt(x, z - eps), hU = heightAt(x, z + eps);
  const nx = hL - hR, nz = hD - hU, ny = 2 * eps;
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  return { x: nx / l, y: ny / l, z: nz / l };
}
