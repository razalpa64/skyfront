import * as THREE from 'three';
import { heightAt, CITY } from '../../../shared/terrain.js';
import { generateCityLayout } from '../../../shared/wfc.js';

const GRID_SIZE = 7;
const TILE_SIZE = 160;
const CITY_SEED = 0x51f15eed;

function hash2(x, y, salt = 0) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(salt | 0, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function interiorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 64);
  gradient.addColorStop(0, '#172c38'); gradient.addColorStop(0.45, '#42515a'); gradient.addColorStop(1, '#101c25');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#d6b77a'; ctx.globalAlpha = 0.48; ctx.fillRect(8, 12, 48, 24);
  ctx.globalAlpha = 0.32; ctx.fillStyle = '#f2d49a'; ctx.fillRect(12, 15, 18, 17);
  ctx.globalAlpha = 0.7; ctx.fillStyle = '#101820'; ctx.fillRect(0, 0, 5, 64); ctx.fillRect(59, 0, 5, 64); ctx.fillRect(0, 0, 64, 5); ctx.fillRect(0, 59, 64, 5);
  ctx.globalAlpha = 0.45; ctx.fillStyle = '#8a6b4c'; ctx.fillRect(7, 38, 10, 26); ctx.fillRect(47, 38, 10, 26);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// A fixed-district city streamed as a handful of instanced draws. WFC decides
// the road/block layout; all geometry and window imagery is original/procedural.
export class City {
  constructor(scene, settings) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'wfc-city-district';
    scene.add(this.group);
    this.settings = settings;
    this.qualityKey = '';
    this.geometries = {
      box: new THREE.BoxGeometry(1, 1, 1),
      plane: new THREE.PlaneGeometry(1, 1),
    };
    this.materials = {
      road: new THREE.MeshStandardMaterial({ color: 0x252c31, roughness: 0.92, metalness: 0.04 }),
      sidewalk: new THREE.MeshStandardMaterial({ color: 0x77807e, roughness: 0.9 }),
      park: new THREE.MeshStandardMaterial({ color: 0x263f25, roughness: 0.98 }),
      body: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.08 }),
      roof: new THREE.MeshStandardMaterial({ color: 0x343d42, roughness: 0.82, metalness: 0.12 }),
      light: new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffb43c, emissiveIntensity: 1.8 }),
    };
    this.interior = interiorTexture();
    this.materials.windows = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: this.interior, emissiveMap: this.interior,
      emissive: 0x8aa6ae, emissiveIntensity: 0.32, roughness: 0.2, metalness: 0.35,
      side: THREE.DoubleSide,
    });
    this.setQuality(settings);
  }

  setQuality(settings) {
    this.settings = settings;
    this.group.visible = settings.city;
    const key = `${settings.city}:${settings.preset}:${settings.shadows}`;
    if (key !== this.qualityKey) {
      this.qualityKey = key;
      this.rebuild();
    }
    const detailedWindows = settings.preset !== 'low';
    this.materials.windows.map = detailedWindows ? this.interior : null;
    this.materials.windows.emissiveMap = detailedWindows ? this.interior : null;
    this.materials.windows.needsUpdate = true;
  }

  update(center, settings = this.settings) {
    if (settings !== this.settings) this.setQuality(settings);
    if (!settings.city) { this.group.visible = false; return; }
    const distance = Math.hypot(center.x - CITY.x, center.z - CITY.z);
    this.group.visible = distance < 15000;
  }

  _push(list, position, scale, rotationY = 0) {
    const dummy = new THREE.Object3D();
    dummy.position.set(...position);
    dummy.scale.set(...scale);
    dummy.rotation.y = rotationY;
    dummy.updateMatrix();
    list.push(dummy.matrix.clone());
  }

  _windows(list, x, z, width, depth, height, ground) {
    const rows = Math.max(1, Math.floor((height - 7) / 6));
    const columnsX = Math.max(1, Math.floor(width / 10));
    const columnsZ = Math.max(1, Math.floor(depth / 10));
    for (let side = 0; side < 4; side++) {
      const horizontal = side < 2;
      const columns = horizontal ? columnsX : columnsZ;
      const span = horizontal ? width : depth;
      for (let row = 0; row < rows; row++) {
        const y = ground + 5 + row * 6;
        if (y > ground + height - 3) continue;
        for (let column = 0; column < columns; column++) {
          const offset = (column - (columns - 1) / 2) * (span / columns);
          let px = x, pz = z, rotation = 0;
          if (side === 0) { px += offset; pz = z + depth / 2 + 0.07; }
          if (side === 1) { px += offset; pz = z - depth / 2 - 0.07; rotation = Math.PI; }
          if (side === 2) { px = x + width / 2 + 0.07; pz += offset; rotation = Math.PI / 2; }
          if (side === 3) { px = x - width / 2 - 0.07; pz += offset; rotation = -Math.PI / 2; }
          this._push(list, [px, y, pz], [4.1, 2.7, 1], rotation);
        }
      }
    }
  }

  _instances(geometry, material, matrices, castShadow = false) {
    if (!matrices.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  rebuild() {
    for (const child of [...this.group.children]) {
      child.dispose?.();
      this.group.remove(child);
    }
    if (!this.settings.city) return;
    const layout = generateCityLayout(GRID_SIZE, GRID_SIZE, CITY_SEED);
    const roads = [], sidewalks = [], parks = [], bodies = [], roofs = [], windows = [], lights = [];
    const colors = [];
    const originX = CITY.x - (GRID_SIZE - 1) * TILE_SIZE / 2;
    const originZ = CITY.z - (GRID_SIZE - 1) * TILE_SIZE / 2;
    for (let gy = 0; gy < GRID_SIZE; gy++) {
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        const tile = layout[gy * GRID_SIZE + gx];
        const x = originX + gx * TILE_SIZE, z = originZ + gy * TILE_SIZE;
        const ground = heightAt(x, z);
        const random = hash2(gx, gy, 17);
        if (tile.kind === 'road') {
          this._push(sidewalks, [x, ground + 0.12, z], [TILE_SIZE * 0.96, 0.24, TILE_SIZE * 0.96]);
          if (tile.edges.n === 'road' || tile.edges.s === 'road') this._push(roads, [x, ground + 0.34, z], [42, 0.55, TILE_SIZE]);
          if (tile.edges.e === 'road' || tile.edges.w === 'road') this._push(roads, [x, ground + 0.35, z], [TILE_SIZE, 0.55, 42]);
          if (tile.edges.n === 'road' && tile.edges.s === 'road' && tile.edges.e === 'road' && tile.edges.w === 'road') {
            this._push(lights, [x + 28, ground + 4, z + 28], [1.2, 8, 1.2]);
          }
        } else if (tile.kind === 'park') {
          this._push(parks, [x, ground + 0.18, z], [TILE_SIZE * 0.94, 0.3, TILE_SIZE * 0.94]);
        } else {
          const width = TILE_SIZE * (0.42 + random * 0.22);
          const depth = TILE_SIZE * (0.40 + hash2(gx, gy, 29) * 0.25);
          const height = 18 + hash2(gx, gy, 43) * 76 + (random > 0.86 ? 45 : 0);
          const bx = x + (hash2(gx, gy, 57) - 0.5) * 18;
          const bz = z + (hash2(gx, gy, 71) - 0.5) * 18;
          this._push(sidewalks, [x, ground + 0.12, z], [TILE_SIZE * 0.94, 0.24, TILE_SIZE * 0.94]);
          this._push(bodies, [bx, ground + height / 2, bz], [width, height, depth]);
          this._push(roofs, [bx, ground + height + 1, bz], [width + 2, 2, depth + 2]);
          this._windows(windows, bx, bz, width, depth, height, ground);
          colors.push(new THREE.Color().setHSL(0.54 + random * 0.08, 0.10 + random * 0.12, 0.38 + random * 0.20));
        }
      }
    }
    const shadows = this.settings.shadows && this.settings.preset !== 'medium';
    this._instances(this.geometries.box, this.materials.sidewalk, sidewalks);
    this._instances(this.geometries.box, this.materials.road, roads);
    this._instances(this.geometries.box, this.materials.park, parks);
    const bodyMesh = this._instances(this.geometries.box, this.materials.body, bodies, shadows);
    if (bodyMesh) {
      // Instance colors provide varied masonry without additional draw calls.
      bodies.forEach((_, index) => bodyMesh.setColorAt(index, colors[index] || new THREE.Color(0x899397)));
      if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
    }
    this._instances(this.geometries.box, this.materials.roof, roofs, shadows);
    this._instances(this.geometries.plane, this.materials.windows, windows);
    this._instances(this.geometries.box, this.materials.light, lights);
  }

  dispose() {
    for (const child of [...this.group.children]) child.dispose?.();
    for (const geometry of Object.values(this.geometries)) geometry.dispose();
    for (const material of Object.values(this.materials)) material.dispose();
    this.interior.dispose();
    this.scene.remove(this.group);
  }
}
