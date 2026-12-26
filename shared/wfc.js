// Small deterministic wave-function-collapse solver for modular city tiles.
// Tiles expose edge sockets; only matching sockets may touch.

const DIRECTIONS = [
  { key: 'n', dx: 0, dy: -1, opposite: 's' },
  { key: 'e', dx: 1, dy: 0, opposite: 'w' },
  { key: 's', dx: 0, dy: 1, opposite: 'n' },
  { key: 'w', dx: -1, dy: 0, opposite: 'e' },
];

const tile = (id, kind, edges, weight = 1, variant = 0) => ({ id, kind, edges, weight, variant });
const block = { n: 'block', e: 'block', s: 'block', w: 'block' };
const road = { n: 'road', e: 'road', s: 'road', w: 'road' };

export const CITY_TILES = [
  tile('ns-road', 'road', { n: 'road', e: 'block', s: 'road', w: 'block' }, 1.2),
  tile('ew-road', 'road', { n: 'block', e: 'road', s: 'block', w: 'road' }, 1.2),
  tile('crossroad', 'road', road, 0.65),
  tile('ne-corner', 'road', { n: 'road', e: 'road', s: 'block', w: 'block' }, 0.8),
  tile('es-corner', 'road', { n: 'block', e: 'road', s: 'road', w: 'block' }, 0.8),
  tile('sw-corner', 'road', { n: 'block', e: 'block', s: 'road', w: 'road' }, 0.8),
  tile('wn-corner', 'road', { n: 'road', e: 'block', s: 'block', w: 'road' }, 0.8),
  tile('building', 'building', block, 5),
  tile('park', 'park', block, 0.8),
];

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function compatible(currentTiles, candidate, direction) {
  return currentTiles.some((current) => current.edges[direction.key] === candidate.edges[direction.opposite]);
}

function attempt(width, height, seed) {
  const random = rng(seed);
  const all = CITY_TILES.map((_, index) => index);
  const cells = Array.from({ length: width * height }, () => new Set(all));
  const at = (x, y) => y * width + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
  const chooseWeighted = (indices) => {
    const total = indices.reduce((sum, index) => sum + CITY_TILES[index].weight, 0);
    let pick = random() * total;
    for (const index of indices) {
      pick -= CITY_TILES[index].weight;
      if (pick <= 0) return index;
    }
    return indices[indices.length - 1];
  };

  for (let step = 0; step < width * height * 4; step++) {
    let selected = -1, best = Infinity;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i].size <= 1) continue;
      const entropy = cells[i].size + random() * 0.001;
      if (entropy < best) { best = entropy; selected = i; }
    }
    if (selected < 0) return cells.map((set) => CITY_TILES[[...set][0]]);
    const indices = [...cells[selected]];
    cells[selected] = new Set([chooseWeighted(indices)]);
    const queue = [selected];
    const queued = new Set(queue);
    while (queue.length) {
      const current = queue.shift(); queued.delete(current);
      const cx = current % width, cy = Math.floor(current / width);
      const currentTiles = [...cells[current]].map((index) => CITY_TILES[index]);
      for (const direction of DIRECTIONS) {
        const nx = cx + direction.dx, ny = cy + direction.dy;
        if (!inside(nx, ny)) continue;
        const neighbor = at(nx, ny);
        const allowed = new Set();
        for (const candidateIndex of cells[neighbor]) {
          if (compatible(currentTiles, CITY_TILES[candidateIndex], direction)) allowed.add(candidateIndex);
        }
        if (allowed.size === 0) return null;
        let changed = false;
        for (const index of cells[neighbor]) if (!allowed.has(index)) { cells[neighbor].delete(index); changed = true; }
        if (changed) {
          if (!queued.has(neighbor)) { queue.push(neighbor); queued.add(neighbor); }
        }
      }
    }
  }
  return null;
}

export function generateCityLayout(width = 7, height = 7, seed = 0x5f3759df) {
  for (let retry = 0; retry < 16; retry++) {
    const result = attempt(width, height, (seed + retry * 0x9e3779b9) >>> 0);
    if (result) return result;
  }
  // A valid all-block fallback is preferable to a blank city or incompatible
  // sockets if a future tile set becomes unsatisfiable.
  return Array.from({ length: width * height }, () => CITY_TILES[7]);
}
