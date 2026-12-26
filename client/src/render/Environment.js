import * as THREE from 'three';
import { heightAt } from '../../../shared/terrain.js';
import { getGraphicsSettings } from './GraphicsSettings.js';
import { createTerrainMaterial, updateTerrainMaterial } from './TerrainMaterial.js';
import { Atmosphere } from './Atmosphere.js';
import { Vegetation } from './Vegetation.js';
import { City } from './City.js';

const CHUNK_SIZE = 1800;

function terrainColor(h, x, z, target) {
  const variation = 0.92 + 0.08 * Math.sin(x * 0.017 + z * 0.013);
  if (h < -18) target.setRGB(0.20 * variation, 0.27 * variation, 0.25 * variation);
  else if (h < 90) target.setRGB(0.38 * variation, 0.46 * variation, 0.27 * variation);
  else if (h < 650) target.setRGB(0.29 * variation, 0.37 * variation, 0.27 * variation);
  else if (h < 1250) target.setRGB(0.43 * variation, 0.40 * variation, 0.36 * variation);
  else target.setRGB(0.78 * variation, 0.82 * variation, 0.84 * variation);
  return target;
}

export class Environment {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.chunks = new Map();
    this.centerKey = '';
    this.pendingChunks = new Set();
    this.settings = getGraphicsSettings('high');
    this.quality = 'high';
    this.terrainMaterial = createTerrainMaterial();
    this.airbaseMeshes = [];
    this._createSky();
    this._createWater();
    this._createHorizon();
    this._createAirbase();
    this._createClouds();
    this.vegetation = new Vegetation(scene, this.settings);
    this.city = new City(scene, this.settings);
    this.setQuality(this.settings);
  }

  _createSky() {
    this.atmosphere = new Atmosphere(this.scene, this.renderer, this.settings);
  }

  _createWater() {
    const segments = this.settings.waterSegments;
    this.waterSegments = segments;
    const geo = new THREE.PlaneGeometry(60000, 60000, segments, segments);
    geo.rotateX(-Math.PI / 2);
    this.waterMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSun: { value: new THREE.Vector3(-0.4, 0.22, -0.65).normalize() },
        uFogColor: { value: new THREE.Color(0x9bb6c1) },
        uFogDensity: { value: this.settings.fogDensity },
      },
      vertexShader: `uniform float uTime; varying vec3 vWorld; varying float vWave;
        void main(){ vec3 p=position; float w=sin(p.x*0.018+uTime*1.4)*1.1+cos(p.z*0.023+uTime)*0.75; p.y+=w; vWave=w; vec4 world=modelMatrix*vec4(p,1.0); vWorld=world.xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
      fragmentShader: `uniform vec3 uSun; uniform vec3 uFogColor; uniform float uFogDensity; varying vec3 vWorld; varying float vWave;
        void main(){
          vec3 n=normalize(vec3(-0.08*cos(vWorld.x*0.018),1.0,-0.06*sin(vWorld.z*0.023)));
          vec3 viewDir=normalize(cameraPosition-vWorld);
          float spec=pow(max(dot(reflect(-normalize(uSun),n),viewDir),0.0),90.0);
          float fresnel=pow(1.0-max(dot(n,viewDir),0.0),3.0);
          vec3 col=mix(vec3(0.08,0.22,0.28),vec3(0.20,0.40,0.46),0.5+vWave*0.12);
          col=mix(col,vec3(0.32,0.48,0.58),fresnel*0.48);
          col+=vec3(0.8,0.72,0.48)*spec*0.7;
          float fogDistance=distance(cameraPosition,vWorld);
          float fogFactor=1.0-exp(-uFogDensity*uFogDensity*fogDistance*fogDistance);
          col=mix(col,uFogColor,fogFactor);
          gl_FragColor=vec4(col,0.74);
        }`,
      transparent: true, depthWrite: false,
    });
    this.water = new THREE.Mesh(geo, this.waterMaterial);
    this.water.position.y = -32;
    this.group.add(this.water);
  }

  _createHorizon() {
    // A shared-grid square ring surrounds the detailed chunk square. Unlike
    // a coarse plane underneath the chunks, it cannot poke through valleys
    // or z-fight with the detailed terrain at the streamed boundary.
    this.horizon = new THREE.Mesh(new THREE.BufferGeometry(), this.terrainMaterial);
    this.horizon.receiveShadow = false;
    this.horizon.frustumCulled = false;
    this.horizonKey = '';
    this.group.add(this.horizon);
    this._rebuildHorizon(0, 0);
  }

  _rebuildHorizon(cx, cz) {
    const radius = this.settings.terrainRadius;
    const inner = (radius + 0.5) * CHUNK_SIZE;
    const outer = 50000;
    const centerX = (cx + 0.5) * CHUNK_SIZE;
    const centerZ = (cz + 0.5) * CHUNK_SIZE;
    const middleResolution = this.settings.preset === 'low' ? 16 : this.settings.preset === 'medium' ? 32 : 48;
    const crossResolution = 8;
    const positions = [], colors = [], indices = [];
    const color = new THREE.Color();

    // Use one global grid for the whole ring. The inner boundaries are grid
    // coordinates, so every neighboring cell shares the same vertices; this
    // avoids T-junctions between separate horizon strips.
    const axis = (min, innerMin, innerMax, max) => {
      const values = [];
      const addRange = (a, b, segments) => {
        for (let i = 0; i < segments; i++) values.push(a + (b - a) * i / segments);
      };
      addRange(min, innerMin, crossResolution);
      addRange(innerMin, innerMax, middleResolution);
      addRange(innerMax, max, crossResolution);
      values.push(max);
      return values;
    };
    const xs = axis(centerX - outer, centerX - inner, centerX + inner, centerX + outer);
    const zs = axis(centerZ - outer, centerZ - inner, centerZ + inner, centerZ + outer);
    for (const z of zs) for (const x of xs) {
      const h = heightAt(x, z);
      positions.push(x, h - 1, z);
      terrainColor(h, x, z, color);
      colors.push(color.r, color.g, color.b);
    }
    const stride = xs.length;
    for (let iz = 0; iz < zs.length - 1; iz++) {
      for (let ix = 0; ix < xs.length - 1; ix++) {
        const xMid = (xs[ix] + xs[ix + 1]) * 0.5;
        const zMid = (zs[iz] + zs[iz + 1]) * 0.5;
        const inHole = xMid > centerX - inner && xMid < centerX + inner
          && zMid > centerZ - inner && zMid < centerZ + inner;
        if (inHole) continue;
        const a = iz * stride + ix, b = a + 1, c = a + stride, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    this.horizon.geometry.dispose();
    this.horizon.geometry = geometry;
    this.horizonKey = `${cx},${cz},${radius},${this.settings.preset}`;
  }

  _track(mesh, cast = false) {
    mesh.receiveShadow = this.settings.shadows;
    mesh.castShadow = cast && this.settings.shadows;
    this.airbaseMeshes.push(mesh);
    return mesh;
  }

  _createAirbase() {
    const base = new THREE.Group();
    const asphalt = new THREE.MeshStandardMaterial({ color: 0x27333a, roughness: 0.9, metalness: 0.05 });
    const concrete = new THREE.MeshStandardMaterial({ color: 0x69767a, roughness: 0.85 });
    const marking = new THREE.MeshStandardMaterial({ color: 0xd6d9c8, roughness: 0.7, emissive: 0x222222, emissiveIntensity: 0.2 });
    const runway = this._track(new THREE.Mesh(new THREE.BoxGeometry(72, 1.2, 920), asphalt));
    runway.position.set(0, 0.6, 0); base.add(runway);

    // Instancing keeps the repeated runway markings and lights to two draws.
    const lineCount = 21;
    const lines = new THREE.InstancedMesh(new THREE.BoxGeometry(3, 0.08, 20), marking, lineCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < lineCount; i++) {
      dummy.position.set(0, 1.25, -400 + i * 40); dummy.updateMatrix(); lines.setMatrixAt(i, dummy.matrix);
    }
    lines.instanceMatrix.needsUpdate = true;
    base.add(this._track(lines));

    const lightPositions = [];
    for (const x of [-28, 28]) for (let z = -420; z <= 420; z += 84) lightPositions.push([x, z]);
    const lightMaterial = new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffb43c, emissiveIntensity: 2 });
    const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 0.5, 1.2), lightMaterial, lightPositions.length);
    lightPositions.forEach(([x, z], i) => {
      dummy.position.set(x, 1.5, z); dummy.updateMatrix(); lights.setMatrixAt(i, dummy.matrix);
    });
    lights.instanceMatrix.needsUpdate = true;
    base.add(this._track(lights));

    for (const [x, z, w, h, d] of [[135, -170, 90, 24, 65], [135, -70, 90, 24, 65], [-135, 180, 70, 18, 50]]) {
      const hangar = this._track(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concrete), true);
      hangar.position.set(x, h / 2, z); base.add(hangar);
      const roof = this._track(new THREE.Mesh(new THREE.BoxGeometry(w + 4, 2, d + 4), asphalt), true);
      roof.position.set(x, h + 1, z); base.add(roof);
    }
    const tower = this._track(new THREE.Mesh(new THREE.BoxGeometry(22, 42, 22), concrete), true);
    tower.position.set(-125, 21, -160); base.add(tower);
    const cab = this._track(new THREE.Mesh(new THREE.BoxGeometry(34, 10, 28), new THREE.MeshStandardMaterial({ color: 0x254b5c, metalness: 0.55, roughness: 0.2, emissive: 0x102b38, emissiveIntensity: 0.5 })), true);
    cab.position.set(-125, 46, -160); base.add(cab);

    // A small windsock gives the airbase a readable sense of wind.
    const pole = this._track(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 18, 8), concrete), true);
    pole.position.set(82, 9, 300); base.add(pole);
    this.windsock = new THREE.Mesh(new THREE.ConeGeometry(2.2, 10, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xff8b42, roughness: 0.8, side: THREE.DoubleSide }));
    this.windsock.position.set(82, 17, 305); this.windsock.rotation.z = Math.PI / 2;
    base.add(this.windsock);

    base.position.y = 0.1;
    this.group.add(base);
    this.airbase = base;
  }

  _createClouds() {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    gradient.addColorStop(0, 'rgba(255,255,255,.65)'); gradient.addColorStop(0.45, 'rgba(235,244,247,.32)'); gradient.addColorStop(1, 'rgba(220,235,240,0)');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(canvas);
    this.cloudMaterial = new THREE.SpriteMaterial({ map: texture, transparent: true, opacity: 0.34, depthWrite: false, fog: true });
    this.clouds = new THREE.Group();
    this.cloudSprites = [];
    for (let i = 0; i < 64; i++) {
      const sprite = new THREE.Sprite(this.cloudMaterial);
      const a = i * 2.39996, r = 1800 + (i % 9) * 1250;
      sprite.position.set(Math.cos(a) * r, 1750 + (i % 7) * 170, Math.sin(a) * r);
      const scale = 420 + (i % 5) * 130;
      sprite.scale.set(scale * 1.8, scale * 0.55, 1);
      this.cloudSprites.push(sprite); this.clouds.add(sprite);
    }
    this.group.add(this.clouds);
  }

  _chunkResolution(cx, cz) {
    const distance = Math.hypot(cx - this.centerCx, cz - this.centerCz);
    const base = this.settings.terrainSegments;
    if (distance <= 1) return base;
    if (distance <= 2) return Math.max(6, Math.round(base * 0.65));
    return Math.max(4, Math.round(base * 0.4));
  }

  _makeChunk(cx, cz) {
    const positions = [], colors = [], indices = [];
    const color = new THREE.Color();
    const n = this._chunkResolution(cx, cz);
    const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
    for (let iz = 0; iz <= n; iz++) {
      for (let ix = 0; ix <= n; ix++) {
        const x = x0 + ix / n * CHUNK_SIZE;
        const z = z0 + iz / n * CHUNK_SIZE;
        const h = heightAt(x, z);
        positions.push(x, h, z);
        terrainColor(h, x, z, color);
        colors.push(color.r, color.g, color.b);
      }
    }
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
      const a = iz * (n + 1) + ix, b = a + 1, c = a + n + 1, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }

    // Neighboring clipmap levels have different edge sampling rates. Vertical
    // skirts hide the resulting T-junction cracks without forcing every chunk
    // to use the most expensive resolution.
    const skirtDepth = 100;
    const gridIndex = (ix, iz) => iz * (n + 1) + ix;
    const addSkirt = (edge) => {
      const start = positions.length / 3;
      for (const index of edge) {
        const x = positions[index * 3], h = positions[index * 3 + 1], z = positions[index * 3 + 2];
        const r = colors[index * 3], g = colors[index * 3 + 1], b = colors[index * 3 + 2];
        positions.push(x, h, z, x, h - skirtDepth, z);
        colors.push(r, g, b, r, g, b);
      }
      for (let i = 0; i < edge.length - 1; i++) {
        const a = start + i * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    };
    const north = [], south = [], west = [], east = [];
    for (let i = 0; i <= n; i++) {
      north.push(gridIndex(i, 0));
      south.push(gridIndex(i, n));
      west.push(gridIndex(0, i));
      east.push(gridIndex(n, i));
    }
    addSkirt(north); addSkirt(south); addSkirt(west); addSkirt(east);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.terrainMaterial);
    mesh.userData.resolution = n;
    mesh.receiveShadow = this.settings.shadows;
    mesh.frustumCulled = true;
    return mesh;
  }

  update(center, settings = this.settings) {
    if (typeof settings === 'string') settings = getGraphicsSettings(settings);
    if (settings !== this.settings) this.setQuality(settings);
    this.vegetation?.update(center, this.settings);
    this.city?.update(center, this.settings);
    const cx = Math.floor(center.x / CHUNK_SIZE), cz = Math.floor(center.z / CHUNK_SIZE);
    this.centerCx = cx; this.centerCz = cz;
    const horizonKey = `${cx},${cz},${this.settings.terrainRadius},${this.settings.preset}`;
    if (horizonKey !== this.horizonKey) this._rebuildHorizon(cx, cz);
    const key = `${cx},${cz},${this.quality},${this.settings.terrainRadius},${this.settings.terrainSegments}`;
    if (key !== this.centerKey) {
      this.centerKey = key;
      const radius = this.settings.terrainRadius;
      const wanted = new Set();
      for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) wanted.add(`${cx + dx},${cz + dz}`);
      for (const [chunkKey, chunk] of this.chunks) {
        const [chunkX, chunkZ] = chunkKey.split(',').map(Number);
        const lodChanged = chunk.userData.resolution !== this._chunkResolution(chunkX, chunkZ);
        if (!wanted.has(chunkKey) || lodChanged) {
          this.group.remove(chunk); chunk.geometry.dispose(); this.chunks.delete(chunkKey);
        }
      }
      // Build the complete ring on center changes. A partial ring leaves holes
      // through which the water plane is visible, especially after respawn or
      // on slow devices. The height field is cached, so this is inexpensive
      // compared with a visible hole in the world.
      const ordered = [...wanted].sort((a, b) => {
        const [ax, az] = a.split(',').map(Number), [bx, bz] = b.split(',').map(Number);
        return (Math.abs(ax - cx) + Math.abs(az - cz)) - (Math.abs(bx - cx) + Math.abs(bz - cz));
      });
      this.pendingChunks = new Set(ordered.filter((chunkKey) => !this.chunks.has(chunkKey)));
    }
    if (!this.pendingChunks?.size) return;
    for (const chunkKey of this.pendingChunks) {
      const [x, z] = chunkKey.split(',').map(Number);
      const chunk = this._makeChunk(x, z);
      this.chunks.set(chunkKey, chunk); this.group.add(chunk);
      this.pendingChunks.delete(chunkKey);
    }
  }

  updateTime(time, cameraPosition) {
    this.waterMaterial.uniforms.uTime.value = time;
    this.waterMaterial.uniforms.uSun.value.copy(this.atmosphere.sunDirection);
    if (this.scene.fog) {
      this.waterMaterial.uniforms.uFogColor.value.copy(this.scene.fog.color);
      this.waterMaterial.uniforms.uFogDensity.value = this.scene.fog.density;
    }
    this.atmosphere.updateTime(time, cameraPosition);
    if (this.windsock) this.windsock.rotation.y = Math.sin(time * 0.7) * 0.18;
  }

  setQuality(settings) {
    if (typeof settings === 'string') settings = getGraphicsSettings(settings);
    const terrainChanged = !this.settings
      || this.settings.terrainRadius !== settings.terrainRadius
      || this.settings.terrainSegments !== settings.terrainSegments;
    this.settings = settings;
    this.quality = settings.preset || 'high';
    this.horizonKey = '';
    if (terrainChanged) {
      this.centerKey = '';
      this.pendingChunks = new Set();
      // Geometry resolution is a graphics setting, so old chunks cannot be reused.
      for (const chunk of this.chunks.values()) {
        this.group.remove(chunk); chunk.geometry.dispose();
      }
      this.chunks.clear();
    }
    if (this.waterSegments !== settings.waterSegments && this.water) {
      this.water.geometry.dispose();
      const geo = new THREE.PlaneGeometry(60000, 60000, settings.waterSegments, settings.waterSegments);
      geo.rotateX(-Math.PI / 2);
      this.water.geometry = geo;
      this.waterSegments = settings.waterSegments;
    }
    this.cloudSprites?.forEach((sprite, index) => { sprite.visible = index < settings.cloudCount; });
    if (this.cloudMaterial) this.cloudMaterial.opacity = this.quality === 'low' ? 0.22 : 0.34;
    updateTerrainMaterial(this.terrainMaterial, settings);
    this.atmosphere?.setQuality(settings);
    this.vegetation?.setQuality(settings);
    this.city?.setQuality(settings);
    for (const mesh of this.airbaseMeshes) {
      mesh.receiveShadow = settings.shadows;
      if (mesh.isMesh && !mesh.isInstancedMesh) mesh.castShadow = settings.shadows && mesh.geometry?.parameters?.height > 10;
    }
    for (const chunk of this.chunks.values()) chunk.receiveShadow = settings.shadows;
  }

  dispose() {
    this.vegetation?.dispose();
    this.city?.dispose();
    this.atmosphere?.dispose();
    for (const chunk of this.chunks.values()) chunk.geometry.dispose();
    this.chunks.clear();
    this.group.traverse((object) => {
      object.geometry?.dispose?.();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => { material.map?.dispose?.(); material.dispose?.(); });
      }
    });
    this.scene.remove(this.group);
  }
}
