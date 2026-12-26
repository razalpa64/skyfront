// Deterministic procedural heightfield shared by the client renderer and the
// authoritative server. The cached field is generated once per JavaScript
// realm; droplet erosion is seeded so every pilot sees the same world.

export const TERRAIN_EXTENT = 22000;
export const CITY = Object.freeze({ x: 0, z: 5200, radius: 1500, elevation: 32 });

const GRID_SIZE = 257;
const CELL_SIZE = (TERRAIN_EXTENT * 2) / (GRID_SIZE - 1);
const EROSION_DROPS = 14000;
const EROSION_STEPS = 28;
let cachedField = null;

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
  for (let o = 0; o < 6; o++) {
    f += amp * vnoise(x * freq, z * freq);
    freq *= 2.03; amp *= 0.5;
  }
  return f;
}
function randomGenerator(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Domain-warped ridged noise gives broad ranges and organic valleys. Erosion
// below redistributes this material instead of merely painting dark lines on it.
function rawHeight(x, z) {
  const S = 0.000045;
  const warpX = (fbm(x * S * 0.31 + 17, z * S * 0.31 + 31) - 0.5) * 2300;
  const warpZ = (fbm(x * S * 0.31 + 71, z * S * 0.31 + 83) - 0.5) * 2300;
  const wx = x + warpX, wz = z + warpZ;
  const base = fbm(wx * S + 100, wz * S + 100);
  const ridge = 1 - Math.abs(fbm(wx * S * 0.62 + 50, wz * S * 0.62 + 50) * 2 - 1);
  let h = Math.pow(base, 1.75) * 12000 * (0.42 + 0.58 * ridge);

  // A second, lower mountain belt prevents a single repetitive ridge pattern.
  const belt = Math.pow(fbm(x * S * 0.24 + 210, z * S * 0.24 + 170), 2.4) * 2200;
  h += belt * (0.35 + 0.65 * ridge);

  const canyonCenter = Math.sin(x * 0.00009) * 5200 + Math.cos(x * 0.00021) * 1800;
  const d = Math.abs(z - canyonCenter);
  const carve = smooth(d / 1500);
  h = h * carve - (1 - carve) * 420;
  h += (fbm(x * 0.00035, z * 0.00035) - 0.5) * 52;
  return h;
}

function constrainedHeight(x, z, h) {
  // Keep the airbase and the city district buildable while blending naturally
  // into the surrounding eroded landscape.
  const r = Math.sqrt(x * x + z * z);
  const plain = smooth((r - 2600) / 5200);
  h *= plain;
  const cityDistance = Math.hypot(x - CITY.x, z - CITY.z);
  const cityBlend = 1 - smooth((cityDistance - CITY.radius * 0.55) / (CITY.radius * 0.65));
  h = h * (1 - cityBlend) + CITY.elevation * cityBlend;
  return h;
}

function sampleField(field, x, z) {
  const gx = (x + TERRAIN_EXTENT) / CELL_SIZE;
  const gz = (z + TERRAIN_EXTENT) / CELL_SIZE;
  if (gx < 0 || gz < 0 || gx > GRID_SIZE - 1 || gz > GRID_SIZE - 1) return rawHeight(x, z);
  const x0 = Math.min(GRID_SIZE - 2, Math.max(0, Math.floor(gx)));
  const z0 = Math.min(GRID_SIZE - 2, Math.max(0, Math.floor(gz)));
  const tx = Math.max(0, Math.min(1, gx - x0));
  const tz = Math.max(0, Math.min(1, gz - z0));
  const i = z0 * GRID_SIZE + x0;
  const a = field[i], b = field[i + 1], c = field[i + GRID_SIZE], d = field[i + GRID_SIZE + 1];
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}

function addFieldHeight(field, x, z, amount) {
  const x0 = Math.max(0, Math.min(GRID_SIZE - 2, Math.floor(x)));
  const z0 = Math.max(0, Math.min(GRID_SIZE - 2, Math.floor(z)));
  const tx = Math.max(0, Math.min(1, x - x0));
  const tz = Math.max(0, Math.min(1, z - z0));
  const i = z0 * GRID_SIZE + x0;
  field[i] += amount * (1 - tx) * (1 - tz);
  field[i + 1] += amount * tx * (1 - tz);
  field[i + GRID_SIZE] += amount * (1 - tx) * tz;
  field[i + GRID_SIZE + 1] += amount * tx * tz;
}

// Droplet-based hydraulic erosion: water picks up sediment on downhill steps
// and deposits it when capacity falls. Mass is redistributed, not painted on.
function erodeField(field) {
  const random = randomGenerator(0x5f3759df);
  const sample = (x, z) => {
    const x0 = Math.max(0, Math.min(GRID_SIZE - 2, Math.floor(x)));
    const z0 = Math.max(0, Math.min(GRID_SIZE - 2, Math.floor(z)));
    const tx = Math.max(0, Math.min(1, x - x0));
    const tz = Math.max(0, Math.min(1, z - z0));
    const i = z0 * GRID_SIZE + x0;
    const a = field[i], b = field[i + 1], c = field[i + GRID_SIZE], d = field[i + GRID_SIZE + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  };
  for (let drop = 0; drop < EROSION_DROPS; drop++) {
    let x = 1 + random() * (GRID_SIZE - 3);
    let z = 1 + random() * (GRID_SIZE - 3);
    let speed = 1, water = 1, sediment = 0;
    for (let life = 0; life < EROSION_STEPS; life++) {
      const gx = (sample(x + 1, z) - sample(x - 1, z)) * 0.5;
      const gz = (sample(x, z + 1) - sample(x, z - 1)) * 0.5;
      let dx = -gx, dz = -gz;
      const length = Math.hypot(dx, dz);
      if (length < 1e-7) break;
      dx /= length; dz /= length;
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= GRID_SIZE - 1 || nz >= GRID_SIZE - 1) break;
      const oldHeight = sample(x, z), newHeight = sample(nx, nz);
      const delta = newHeight - oldHeight;
      const capacity = Math.max(-delta, 0.01) * speed * water * 0.16;
      if (sediment > capacity || delta > 0) {
        const amount = delta > 0 ? Math.min(delta, sediment) : (sediment - capacity) * 0.28;
        if (amount > 0) {
          addFieldHeight(field, x, z, amount);
          sediment -= amount;
        }
      } else {
        const amount = Math.min((capacity - sediment) * 0.32, Math.max(0, -delta) * 0.45);
        if (amount > 0) {
          addFieldHeight(field, x, z, -amount);
          sediment += amount;
        }
      }
      speed = Math.sqrt(Math.max(0, speed * speed + delta * 3.5));
      water *= 0.982;
      x = nx; z = nz;
    }
  }
}

function getField() {
  if (cachedField) return cachedField;
  const field = new Float32Array(GRID_SIZE * GRID_SIZE);
  for (let z = 0; z < GRID_SIZE; z++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      field[z * GRID_SIZE + x] = rawHeight(-TERRAIN_EXTENT + x * CELL_SIZE, -TERRAIN_EXTENT + z * CELL_SIZE);
    }
  }
  erodeField(field);
  cachedField = field;
  return field;
}

export function heightAt(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;
  return constrainedHeight(x, z, sampleField(getField(), x, z));
}

// Surface normal via central differences (client shading + slope splatting).
export function normalAt(x, z, eps = 4) {
  const hL = heightAt(x - eps, z), hR = heightAt(x + eps, z);
  const hD = heightAt(x, z - eps), hU = heightAt(x, z + eps);
  const nx = hL - hR, nz = hD - hU, ny = 2 * eps;
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  return { x: nx / l, y: ny / l, z: nz / l };
}
