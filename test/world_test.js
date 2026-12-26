import assert from 'node:assert/strict';
import { heightAt, normalAt, CITY } from '../shared/terrain.js';
import { generateCityLayout, CITY_TILES } from '../shared/wfc.js';
import { getGraphicsSettings } from '../client/src/render/GraphicsSettings.js';

assert.equal(heightAt(0, 0), 0, 'airbase must remain flat');
assert.equal(heightAt(CITY.x, CITY.z), CITY.elevation, 'city foundation must be flat');
assert.equal(heightAt(5000, 5000), heightAt(5000, 5000), 'terrain sampling must be deterministic');
let minimum = Infinity, maximum = -Infinity;
for (let z = -22000; z <= 22000; z += 1000) {
  for (let x = -22000; x <= 22000; x += 1000) {
    const h = heightAt(x, z);
    assert(Number.isFinite(h), 'terrain heights must remain finite');
    minimum = Math.min(minimum, h); maximum = Math.max(maximum, h);
  }
}
assert(minimum < -100 && maximum > 500, 'terrain must include valleys and substantial mountains');
const normal = normalAt(5000, 5000);
assert(Math.abs(Math.hypot(normal.x, normal.y, normal.z) - 1) < 1e-6, 'terrain normals must be normalized');

const directions = [
  { key: 'n', opposite: 's', dx: 0, dy: -1 },
  { key: 'e', opposite: 'w', dx: 1, dy: 0 },
  { key: 's', opposite: 'n', dx: 0, dy: 1 },
  { key: 'w', opposite: 'e', dx: -1, dy: 0 },
];
for (let seed = 0; seed < 8; seed++) {
  const size = 7;
  const layout = generateCityLayout(size, size, seed);
  assert.equal(layout.length, size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const tile = layout[y * size + x];
    assert(CITY_TILES.includes(tile), 'WFC must only emit known tiles');
    for (const direction of directions) {
      const nx = x + direction.dx, ny = y + direction.dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const neighbor = layout[ny * size + nx];
      assert.equal(tile.edges[direction.key], neighbor.edges[direction.opposite], 'adjacent WFC sockets must match');
    }
  }
}
assert.equal(getGraphicsSettings('low').vegetation, 0);
assert.equal(getGraphicsSettings('ultra').godRays, true);
const custom = getGraphicsSettings('custom', { vegetation: 99, city: false, godRays: false, vortices: false });
assert.equal(custom.vegetation, 2);
assert.equal(custom.city, false);
assert.equal(custom.godRays, false);
assert.equal(custom.vortices, false);

console.log('✓ eroded deterministic terrain, normalized normals, WFC sockets, and expanded graphics tiers');
