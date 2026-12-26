import * as THREE from 'three';
import { heightAt } from '../../../shared/terrain.js';
import { getGraphicsSettings } from './GraphicsSettings.js';
import { createTerrainMaterial, updateTerrainMaterial } from './TerrainMaterial.js';
import { Atmosphere } from './Atmosphere.js';
import { Vegetation } from './Vegetation.js';
import { City } from './City.js';

const CHUNK_SIZE = 1800;

const TERRAIN_PALETTE = [
  new THREE.Color().setRGB(0.20, 0.27, 0.25),
  new THREE.Color().setRGB(0.38, 0.46, 0.27),
  new THREE.Color().setRGB(0.29, 0.37, 0.27),
  new THREE.Color().setRGB(0.43, 0.40, 0.36),
  new THREE.Color().setRGB(0.78, 0.82, 0.84),
];
const TERRAIN_BANDS = [-18, 90, 650, 1250];
const TERRAIN_BLEND_WIDTH = [160, 180, 300, 350];

function smoothstep(edge0, edge1, value) {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function terrainColor(h, x, z, target) {
  const variation = 0.92 + 0.08 * Math.sin(x * 0.017 + z * 0.013);
  let band = 0;
  while (band < TERRAIN_BANDS.length && h > TERRAIN_BANDS[band]) band++;
  if (band === 0) target.copy(TERRAIN_PALETTE[0]);
  else {
    const index = band - 1;
    const width = TERRAIN_BLEND_WIDTH[index];
    const threshold = TERRAIN_BANDS[index];
    const blend = smoothstep(threshold - width / 2, threshold + width / 2, h);
    target.copy(TERRAIN_PALETTE[index]).lerp(TERRAIN_PALETTE[index + 1], blend);
  }
  // Smooth height transitions prevent coarse LOD triangles from becoming
  // hard-edged color patches while retaining the elevation palette.
  target.multiplyScalar(variation);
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
    // Coarse low-tier chunks should not interpolate hard elevation colors or
    // normals across large triangles. Higher tiers keep the detailed PBR splat.
    this.lowTerrainMaterial = new THREE.MeshBasicMaterial({ color: 0x71836a, side: THREE.DoubleSide });
    this.activeTerrainMaterial = this.terrainMaterial;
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
      fragmentShader: `uniform float uTime; uniform vec3 uSun; uniform vec3 uFogColor; uniform float uFogDensity; varying vec3 vWorld; varying float vWave;
        void main(){
          vec2 p=vWorld.xz;
          float a=sin(p.x*0.018+uTime*1.4)+cos(p.y*0.023-uTime*0.8);
          float b=sin(p.x*0.071-p.y*0.043+uTime*2.1);
          float c=cos(p.x*0.16+p.y*0.11-uTime*2.8);
          vec3 n=normalize(vec3(-0.10*cos(p.x*0.018+uTime*1.4)-0.035*b-0.012*c,1.0,-0.08*sin(p.y*0.023-uTime*0.8)+0.03*b+0.01*c));
          vec3 viewDir=normalize(cameraPosition-vWorld);
          float spec=pow(max(dot(reflect(-normalize(uSun),n),viewDir),0.0),150.0);
          float broadSpec=pow(max(dot(reflect(-normalize(uSun),n),viewDir),0.0),18.0);
          float fresnel=pow(1.0-max(dot(n,viewDir),0.0),3.0);
          vec3 col=mix(vec3(0.025,0.12,0.17),vec3(0.12,0.32,0.39),0.5+vWave*0.10+a*0.025);
          col=mix(col,vec3(0.34,0.52,0.62),fresnel*0.62);
          col+=vec3(1.0,0.82,0.55)*(spec*1.15+broadSpec*0.055);
          float fogDistance=distance(cameraPosition,vWorld);
          float fogFactor=1.0-exp(-uFogDensity*uFogDensity*fogDistance*fogDistance);
          col=mix(col,uFogColor,fogFactor);
          gl_FragColor=vec4(col,mix(0.78,0.91,fresnel));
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
    this.horizon = new THREE.Mesh(new THREE.BufferGeometry(), this.activeTerrainMaterial);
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
    const middleResolution = this.settings.preset === 'low' ? 12 : this.settings.preset === 'medium' ? 20 : this.settings.preset === 'ultra' ? 36 : 28;
    const crossResolution = 4;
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
      // Vertices strictly inside the detailed-chunk hole are not referenced by
      // any horizon triangle. Avoid evaluating the expensive height field for
      // them; boundary vertices still meet the streamed terrain exactly.
      const insideHole = x > centerX - inner && x < centerX + inner && z > centerZ - inner && z < centerZ + inner;
      const h = insideHole ? -1000 : heightAt(x, z);
      positions.push(x, h - 1, z);
      if (insideHole) color.setRGB(0, 0, 0); else terrainColor(h, x, z, color);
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
    const size = 128;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(size, size);
    const hash = (x, y) => {
      const n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
      return ((n ^ (n >>> 13)) >>> 0) / 4294967295;
    };
    const noise = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
      return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
    };
    const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.03 + 7, y * 2.03 + 11) * 0.28 + noise(x * 4.1 + 19, y * 4.1 + 23) * 0.17;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const nx = x / size * 4 - 2, ny = y / size * 4 - 2;
      const radial = Math.max(0, 1 - Math.hypot(nx * 0.68, ny) / 1.75);
      const warp = fbm(nx * 1.2 + 11, ny * 1.2 + 3) - 0.5;
      const billow = fbm(nx * 2.4 + warp * 2 + 4, ny * 2.4 + warp * 2 + 9);
      const detail = fbm(nx * 6.5 + 17, ny * 6.5 + 23);
      const density = radial * (0.18 + billow * 0.95) + detail * 0.12;
      const t = Math.max(0, Math.min(1, (density - 0.28) / 0.34));
      const alpha = t * t * (3 - 2 * t) * Math.min(1, radial * 1.4);
      const shade = Math.round(175 + billow * 65 + detail * 15);
      const offset = (y * size + x) * 4;
      image.data[offset] = shade; image.data[offset + 1] = shade + 8; image.data[offset + 2] = shade + 12;
      image.data[offset + 3] = Math.round(alpha * 150);
    }
    ctx.putImageData(image, 0, 0);
    this.cloudTexture = new THREE.CanvasTexture(canvas);
    this.cloudTexture.colorSpace = THREE.SRGBColorSpace;
    this.cloudMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.cloudTexture }, uTime: { value: 0 }, uOpacity: { value: 0.34 },
        uFogColor: { value: new THREE.Color(0x9bb6c1) }, uFogDensity: { value: this.settings.fogDensity },
      },
      vertexShader: `attribute float aScale; attribute float aAlpha; uniform float uTime;
        varying float vAlpha; varying float vDepth;
        void main(){ vec3 p=position; p.x+=sin(uTime*0.015+position.z*0.001)*28.0;
          vec4 mv=modelViewMatrix*vec4(p,1.0); vDepth=-mv.z; vAlpha=aAlpha;
          gl_PointSize=clamp(aScale*(260.0/max(1.0,-mv.z)),1.0,600.0); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uOpacity; uniform vec3 uFogColor; uniform float uFogDensity;
        varying float vAlpha; varying float vDepth;
        void main(){ vec4 cloud=texture2D(uMap,gl_PointCoord); if(cloud.a<0.01) discard;
          float fog=1.0-exp(-uFogDensity*uFogDensity*vDepth*vDepth);
          vec3 color=mix(cloud.rgb,uFogColor,fog);
          gl_FragColor=vec4(color,cloud.a*vAlpha*uOpacity*(1.0-fog*0.65)); }`,
      transparent: true, depthWrite: false,
    });
    const positions = [], scales = [], alphas = [];
    for (let i = 0; i < 64; i++) {
      const cluster = Math.floor(i / 4), puff = i % 4;
      const a = cluster * 2.39996, r = 2200 + (cluster % 5) * 1400;
      const puffAngle = puff * 1.7 + cluster * 0.3;
      const puffRadius = 120 + puff * 95;
      positions.push(
        Math.cos(a) * r + Math.cos(puffAngle) * puffRadius,
        520 + (cluster % 6) * 155 + puff * 32,
        Math.sin(a) * r + Math.sin(puffAngle) * puffRadius,
      );
      scales.push(280 + puff * 55 + (cluster % 3) * 35);
      alphas.push(0.42 + puff * 0.10);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aScale', new THREE.Float32BufferAttribute(scales, 1));
    geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
    this.clouds = new THREE.Points(geometry, this.cloudMaterial);
    this.clouds.frustumCulled = false;
    this.clouds.renderOrder = 1;
    this.cloudAnchor = '0,0';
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
    const mesh = new THREE.Mesh(geo, this.activeTerrainMaterial);
    mesh.userData.resolution = n;
    mesh.receiveShadow = this.settings.shadows;
    mesh.frustumCulled = true;
    return mesh;
  }

  update(center, settings = this.settings) {
    if (typeof settings === 'string') settings = getGraphicsSettings(settings);
    if (settings !== this.settings) this.setQuality(settings);
    const cloudKey = `${Math.round(center.x / 6000)},${Math.round(center.z / 6000)}`;
    if (cloudKey !== this.cloudAnchor && this.clouds) {
      this.cloudAnchor = cloudKey;
      const [anchorX, anchorZ] = cloudKey.split(',').map(Number);
      this.clouds.position.set(anchorX * 6000, 0, anchorZ * 6000);
    }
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
    if (this.cloudMaterial) {
      this.cloudMaterial.uniforms.uTime.value = time;
      if (this.scene.fog) {
        this.cloudMaterial.uniforms.uFogColor.value.copy(this.scene.fog.color);
        this.cloudMaterial.uniforms.uFogDensity.value = this.scene.fog.density;
      }
    }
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
    const terrainMaterial = settings.preset === 'low' ? this.lowTerrainMaterial : this.terrainMaterial;
    if (this.activeTerrainMaterial !== terrainMaterial) {
      this.activeTerrainMaterial = terrainMaterial;
      if (this.horizon) this.horizon.material = terrainMaterial;
      for (const chunk of this.chunks.values()) chunk.material = terrainMaterial;
    }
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
    if (this.clouds) {
      this.clouds.visible = settings.cloudCount > 0;
      this.clouds.geometry.setDrawRange(0, Math.min(64, settings.cloudCount));
    }
    if (this.cloudMaterial) this.cloudMaterial.uniforms.uOpacity.value = this.quality === 'low' ? 0.20 : 0.34;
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
    this.cloudTexture?.dispose();
    for (const chunk of this.chunks.values()) chunk.geometry.dispose();
    this.chunks.clear();
    this.group.traverse((object) => {
      object.geometry?.dispose?.();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => { material.map?.dispose?.(); material.dispose?.(); });
      }
    });
    this.lowTerrainMaterial?.dispose();
    this.terrainMaterial?.dispose();
    this.scene.remove(this.group);
  }
}
