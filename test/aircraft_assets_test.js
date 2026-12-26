import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { AIRCRAFT_ASSETS, prepareAircraftAsset } from '../client/src/aircraft/AircraftAssets.js';

// The browser journey exercises the real GLBs. This smaller deterministic
// fixture also protects the normalized/interleaved copy path without WebGL.
const normalizedPositions = [
  // One airframe triangle outside the F-16 gear cutoff. The mesh scale of
  // 100 below restores these normalized coordinates to world units.
  [0, 0.02, 0], [0.04, 0.02, 0], [0, 0.02, 0.06],
  // One deployed-gear triangle inside the narrow cutoff region.
  [0.024, 0, 0], [0.026, 0, 0], [0.025, 0, 0.004],
];
const interleaved = new Int16Array(normalizedPositions.length * 6);
normalizedPositions.forEach(([x, y, z], i) => {
  interleaved[i * 6] = Math.round(x * 32767);
  interleaved[i * 6 + 1] = Math.round(y * 32767);
  interleaved[i * 6 + 2] = Math.round(z * 32767);
  interleaved[i * 6 + 3] = 0;
  interleaved[i * 6 + 4] = 32767;
  interleaved[i * 6 + 5] = 0;
});
const buffer = new THREE.InterleavedBuffer(interleaved, 6);
const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0, true));
geometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(buffer, 3, 3, true));
geometry.setIndex([0, 1, 2, 3, 4, 5]);
const source = new THREE.Group();
const sourceMesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
sourceMesh.scale.setScalar(100);
source.add(sourceMesh);

const prepared = prepareAircraftAsset(source, 'FALCON');
assert(prepared, 'a valid source must produce a prepared aircraft');
assert.equal(prepared.rotation.y, AIRCRAFT_ASSETS.FALCON.rotationY);
let mesh;
prepared.traverse((object) => { if (object.isMesh) mesh = object; });
assert(mesh, 'prepared asset must contain a mesh');
assert(mesh.geometry.attributes.position.array instanceof Float32Array,
  'normalized interleaved positions must be copied into floating-point storage');
assert.equal(mesh.geometry.attributes.position.normalized, false);
assert.equal(mesh.geometry.attributes.position.count, 3,
  'the gear triangle must be removed without discarding the airframe triangle');
const p = mesh.geometry.attributes.position;
assert(new Set([p.getX(0), p.getY(0), p.getZ(0), p.getX(1), p.getY(1), p.getZ(1), p.getX(2), p.getY(2), p.getZ(2)]).size > 3,
  'attribute copying must not collapse distinct vertices');
prepared.updateMatrixWorld(true);
const size = new THREE.Box3().setFromObject(prepared).getSize(new THREE.Vector3());
assert(Math.abs(Math.max(size.x, size.y, size.z) - AIRCRAFT_ASSETS.FALCON.length) < 0.001,
  'prepared aircraft must be normalized to its configured length');
assert.equal(geometry.attributes.position.count, 6, 'preparation must not mutate the cached source');

for (const [klass, config] of Object.entries(AIRCRAFT_ASSETS)) {
  assert(existsSync(new URL(`../client/assets/aircraft/${config.file}`, import.meta.url)), `${klass} GLB must be included`);
  const credits = readFileSync(new URL('../client/assets/aircraft/CREDITS.md', import.meta.url), 'utf8');
  assert(credits.includes(config.file), `${klass} must have attribution`);
  assert(credits.includes('CC BY 4.0'), 'aircraft attribution must include the license');
}

console.log('✓ normalized interleaved attributes, gear removal, normalization, and asset attribution');
