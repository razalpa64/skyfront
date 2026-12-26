import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt, normalAt, CITY } from '../../../shared/terrain.js';

const CELL_SIZE = 120;
const UP = new THREE.Vector3(0, 1, 0);

function hash2(ix, iz, salt = 0) {
  let n = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263) + Math.imul(salt | 0, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

// Convert every part to the same non-indexed attribute layout before merging.
// A small per-vertex shade variation supplies foliage detail without textures.
function prepare(geometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  const positions = g.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const shade = 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(x * 12.7 + y * 8.3 + z * 10.1));
    colors[i * 3] = shade; colors[i * 3 + 1] = shade; colors[i * 3 + 2] = shade;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function merged(parts) {
  const geometry = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!geometry) throw new Error('Could not merge procedural tree geometry');
  return geometry;
}

function lobe(radius, detail, position, scale, phase = 0) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.11 * Math.sin(x * 9.1 + y * 7.7 + z * 11.3 + phase);
    p.setXYZ(i, x * n, y * (1 + 0.06 * Math.cos(z * 8.2 + phase)), z * n);
  }
  g.scale(scale[0], scale[1], scale[2]);
  g.translate(position[0], position[1], position[2]);
  return prepare(g);
}

function broadleafGeometry() {
  return merged([
    lobe(1, 1, [0, 9.2, 0], [4.1, 4.8, 3.9]),
    lobe(1, 0, [-2.7, 8.4, 0.5], [3.1, 3.5, 3.0], 1.2),
    lobe(1, 0, [2.6, 8.8, -0.4], [3.2, 3.8, 3.1], 2.1),
    lobe(1, 0, [0.4, 11.4, 0.8], [3.0, 3.4, 2.8], 3.4),
    lobe(1, 0, [-0.8, 7.8, -2.3], [2.8, 3.0, 2.7], 4.2),
    lobe(1, 0, [1.1, 7.5, 2.2], [2.6, 3.2, 2.5], 5.3),
  ]);
}

function coniferGeometry() {
  const parts = [];
  for (const [radius, height, y, phase] of [[4.0, 7.0, 6.0, 0], [3.1, 6.2, 10.0, 1.4], [2.0, 5.0, 14.0, 2.8]]) {
    const g = new THREE.ConeGeometry(radius, height, 7, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const n = 1 + 0.08 * Math.sin(x * 13 + z * 11 + phase);
      p.setXYZ(i, x * n, p.getY(i), z * n);
    }
    g.translate(0, y, 0);
    parts.push(prepare(g));
  }
  return merged(parts);
}

function birchGeometry() {
  return merged([
    lobe(1, 0, [0, 9.0, 0], [3.0, 4.4, 2.8]),
    lobe(1, 0, [-1.8, 10.0, 0.4], [2.4, 3.0, 2.3], 1.7),
    lobe(1, 0, [1.7, 10.8, -0.3], [2.2, 3.1, 2.2], 3.1),
    lobe(1, 0, [0.2, 12.2, 0.5], [2.0, 2.7, 2.0], 4.6),
  ]);
}

function branch(start, end, radius) {
  const direction = end.clone().sub(start);
  const length = direction.length();
  const g = new THREE.CylinderGeometry(radius * 0.55, radius, length, 5);
  g.translate(0, length / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()));
  g.translate(start.x, start.y, start.z);
  return prepare(g);
}

function trunkGeometry() {
  const trunk = new THREE.CylinderGeometry(0.28, 0.58, 5.8, 6);
  trunk.translate(0, 2.9, 0);
  return merged([
    prepare(trunk),
    branch(new THREE.Vector3(0, 3.2, 0), new THREE.Vector3(-2.1, 7.0, 0.4), 0.22),
    branch(new THREE.Vector3(0, 3.8, 0), new THREE.Vector3(2.0, 7.4, -0.5), 0.20),
    branch(new THREE.Vector3(0, 4.2, 0), new THREE.Vector3(0.3, 7.8, 1.8), 0.18),
  ]);
}

// Deterministic world-space candidates keep forests stable while streaming.
// Three instanced canopy types and one branched trunk keep draw calls low.
export class Vegetation {
  constructor(scene, settings) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'instanced-forests';
    scene.add(this.group);
    this.settings = settings;
    this.centerKey = '';
    this.maxTrees = 900;

    this.trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.96, vertexColors: true });
    this.crownMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, vertexColors: true });
    this.trunks = new THREE.InstancedMesh(trunkGeometry(), this.trunkMaterial, this.maxTrees);
    this.crownMeshes = [
      new THREE.InstancedMesh(broadleafGeometry(), this.crownMaterial, this.maxTrees),
      new THREE.InstancedMesh(coniferGeometry(), this.crownMaterial, this.maxTrees),
      new THREE.InstancedMesh(birchGeometry(), this.crownMaterial, this.maxTrees),
    ];
    // Keep the original first-crown reference available to diagnostics/tools.
    this.crowns = this.crownMeshes[0];
    for (const mesh of [this.trunks, ...this.crownMeshes]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
    }
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();
    this.setQuality(settings);
  }

  setQuality(settings) {
    this.settings = settings;
    this.limit = Math.min(this.maxTrees, Math.round(620 * settings.vegetation));
    this.range = settings.vegetation >= 1.5 ? 10 : settings.vegetation >= 1 ? 8 : 5;
    this.group.visible = this.limit > 0;
    for (const mesh of [this.trunks, ...this.crownMeshes]) {
      mesh.castShadow = settings.shadows && settings.vegetation >= 1;
      mesh.receiveShadow = settings.shadows;
    }
    this.centerKey = '';
  }

  update(center, settings = this.settings) {
    if (settings !== this.settings) this.setQuality(settings);
    if (!this.group.visible) return;
    const cx = Math.floor(center.x / CELL_SIZE), cz = Math.floor(center.z / CELL_SIZE);
    const key = `${cx},${cz},${this.limit},${this.range}`;
    if (key === this.centerKey) return;
    this.centerKey = key;
    let index = 0;
    const counts = [0, 0, 0];
    const dummy = this.dummy;
    outer: for (let dz = -this.range; dz <= this.range; dz++) {
      for (let dx = -this.range; dx <= this.range; dx++) {
        for (let candidate = 0; candidate < 3; candidate++) {
          const gx = cx + dx, gz = cz + dz;
          const random = hash2(gx, gz, candidate + 11);
          if (random > 0.72) continue;
          const x = (gx + hash2(gx, gz, candidate + 31)) * CELL_SIZE;
          const z = (gz + hash2(gx, gz, candidate + 47)) * CELL_SIZE;
          // Keep the runway and immediate airbase clear, but allow trees on
          // the surrounding flattened plain instead of leaving it barren.
          if (Math.hypot(x, z) < 850) continue;
          if (Math.hypot(x - CITY.x, z - CITY.z) < CITY.radius * 1.15) continue;
          const h = heightAt(x, z);
          if (h < -5 || h > 1450) continue;
          const normal = normalAt(x, z, 14);
          if (normal.y < 0.68) continue;
          const typeRoll = hash2(gx, gz, candidate + 121);
          const type = typeRoll < 0.18 ? 1 : typeRoll < 0.42 ? 2 : 0;
          const typeIndex = counts[type]++;
          const scale = 0.55 + hash2(gx, gz, candidate + 63) * 0.85;
          dummy.position.set(x, h, z);
          dummy.rotation.set(0, hash2(gx, gz, candidate + 79) * Math.PI * 2, 0);
          dummy.scale.set(scale, scale * (0.85 + hash2(gx, gz, candidate + 91) * 0.35), scale);
          dummy.updateMatrix();
          this.trunks.setMatrixAt(index, dummy.matrix);
          this.crownMeshes[type].setMatrixAt(typeIndex, dummy.matrix);
          if (type === 1) this.color.setHSL(0.31 + hash2(gx, gz, candidate + 103) * 0.035, 0.46, 0.20 + hash2(gx, gz, candidate + 117) * 0.10, THREE.SRGBColorSpace);
          else if (type === 2) this.color.setHSL(0.22 + hash2(gx, gz, candidate + 103) * 0.045, 0.38, 0.34 + hash2(gx, gz, candidate + 117) * 0.12, THREE.SRGBColorSpace);
          else this.color.setHSL(0.25 + hash2(gx, gz, candidate + 103) * 0.06, 0.42, 0.26 + hash2(gx, gz, candidate + 117) * 0.13, THREE.SRGBColorSpace);
          this.crownMeshes[type].setColorAt(typeIndex, this.color);
          index++;
          if (index >= this.limit) break outer;
        }
      }
    }
    this.trunks.count = index;
    this.trunks.instanceMatrix.needsUpdate = true;
    this.crownMeshes.forEach((mesh, type) => {
      mesh.count = counts[type];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }

  dispose() {
    this.group.traverse((object) => {
      object.geometry?.dispose?.();
      if (object.material) object.material.dispose?.();
    });
    this.scene.remove(this.group);
  }
}
