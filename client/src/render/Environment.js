import * as THREE from 'three';
import { heightAt } from '../../../shared/terrain.js';
import { getGraphicsSettings } from './GraphicsSettings.js';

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
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.chunks = new Map();
    this.centerKey = '';
    this.pendingChunks = new Set();
    this.settings = getGraphicsSettings('high');
    this.quality = 'high';
    this.terrainMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.02, side: THREE.DoubleSide });
    this.airbaseMeshes = [];
    this._createSky();
    this._createWater();
    this._createAirbase();
    this._createClouds();
    this.setQuality(this.settings);
  }

  _createSky() {
    const sunDirection = new THREE.Vector3(-0.4, 0.65, -0.65).normalize();
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { sunDirection: { value: sunDirection } },
      vertexShader: `varying vec3 vWorld; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 vWorld; uniform vec3 sunDirection;
        void main(){
          vec3 d=normalize(vWorld);
          vec3 horizon=vec3(0.56,0.70,0.77);
          vec3 zenith=vec3(0.055,0.18,0.36);
          vec3 col=mix(horizon,zenith,pow(clamp(d.y,0.0,1.0),0.52));
          float sun=pow(max(dot(d,normalize(sunDirection)),0.0),650.0);
          col+=vec3(1.0,0.63,0.30)*sun*2.2;
          float haze=pow(1.0-abs(d.y),8.0)*0.12;
          col+=vec3(0.35,0.48,0.52)*haze;
          gl_FragColor=vec4(col,1.0);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(45000, 32, 16), skyMat);
    this.sky.frustumCulled = false;
    this.group.add(this.sky);
  }

  _createWater() {
    const segments = this.settings.waterSegments;
    this.waterSegments = segments;
    const geo = new THREE.PlaneGeometry(60000, 60000, segments, segments);
    geo.rotateX(-Math.PI / 2);
    this.waterMaterial = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(-0.4, 0.65, -0.65).normalize() } },
      vertexShader: `uniform float uTime; varying vec3 vWorld; varying float vWave;
        void main(){ vec3 p=position; float w=sin(p.x*0.018+uTime*1.4)*1.1+cos(p.z*0.023+uTime)*0.75; p.y+=w; vWave=w; vec4 world=modelMatrix*vec4(p,1.0); vWorld=world.xyz; gl_Position=projectionMatrix*viewMatrix*world; }`,
      fragmentShader: `uniform vec3 uSun; varying vec3 vWorld; varying float vWave;
        void main(){ vec3 n=normalize(vec3(-0.08*cos(vWorld.x*0.018),1.0,-0.06*sin(vWorld.z*0.023))); vec3 viewDir=normalize(cameraPosition-vWorld); float spec=pow(max(dot(reflect(-normalize(uSun),n),viewDir),0.0),90.0); vec3 col=mix(vec3(0.055,0.19,0.25),vec3(0.16,0.38,0.43),0.5+vWave*0.12); col+=vec3(0.8,0.72,0.48)*spec*0.7; gl_FragColor=vec4(col,0.88); }`,
      transparent: true, depthWrite: true,
    });
    this.water = new THREE.Mesh(geo, this.waterMaterial);
    this.water.position.y = -32;
    this.group.add(this.water);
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

  _makeChunk(cx, cz) {
    const positions = [], colors = [], indices = [];
    const color = new THREE.Color();
    const n = this.settings.terrainSegments;
    for (let iz = 0; iz <= n; iz++) {
      for (let ix = 0; ix <= n; ix++) {
        const x = cx * CHUNK_SIZE + ix / n * CHUNK_SIZE;
        const z = cz * CHUNK_SIZE + iz / n * CHUNK_SIZE;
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
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.terrainMaterial);
    mesh.receiveShadow = this.settings.shadows;
    mesh.frustumCulled = true;
    return mesh;
  }

  update(center, settings = this.settings) {
    if (typeof settings === 'string') settings = getGraphicsSettings(settings);
    if (settings !== this.settings) this.setQuality(settings);
    const cx = Math.floor(center.x / CHUNK_SIZE), cz = Math.floor(center.z / CHUNK_SIZE);
    const key = `${cx},${cz},${this.quality},${this.settings.terrainRadius},${this.settings.terrainSegments}`;
    if (key !== this.centerKey) {
      this.centerKey = key;
      const radius = this.settings.terrainRadius;
      const wanted = new Set();
      for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) wanted.add(`${cx + dx},${cz + dz}`);
      for (const [chunkKey, chunk] of this.chunks) {
        if (!wanted.has(chunkKey)) {
          this.group.remove(chunk); chunk.geometry.dispose(); this.chunks.delete(chunkKey);
        }
      }
      // Generate nearest chunks first and spread the CPU cost over frames.
      const ordered = [...wanted].sort((a, b) => {
        const [ax, az] = a.split(',').map(Number), [bx, bz] = b.split(',').map(Number);
        return (Math.abs(ax - cx) + Math.abs(az - cz)) - (Math.abs(bx - cx) + Math.abs(bz - cz));
      });
      this.pendingChunks = new Set(ordered.filter((chunkKey) => !this.chunks.has(chunkKey)));
    }
    if (!this.pendingChunks?.size) return;
    let budget = this.settings.terrainRadius >= 3 ? 3 : 6;
    for (const chunkKey of this.pendingChunks) {
      if (budget-- <= 0) break;
      const [x, z] = chunkKey.split(',').map(Number);
      const chunk = this._makeChunk(x, z);
      this.chunks.set(chunkKey, chunk); this.group.add(chunk);
      this.pendingChunks.delete(chunkKey);
    }
  }

  updateTime(time, cameraPosition) {
    this.waterMaterial.uniforms.uTime.value = time;
    this.sky.position.copy(cameraPosition);
    if (this.windsock) this.windsock.rotation.y = Math.sin(time * 0.7) * 0.18;
  }

  setQuality(settings) {
    if (typeof settings === 'string') settings = getGraphicsSettings(settings);
    const terrainChanged = !this.settings
      || this.settings.terrainRadius !== settings.terrainRadius
      || this.settings.terrainSegments !== settings.terrainSegments;
    this.settings = settings;
    this.quality = settings.preset || 'high';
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
    this.terrainMaterial.flatShading = this.quality === 'low';
    this.terrainMaterial.needsUpdate = true;
    for (const mesh of this.airbaseMeshes) {
      mesh.receiveShadow = settings.shadows;
      if (mesh.isMesh && !mesh.isInstancedMesh) mesh.castShadow = settings.shadows && mesh.geometry?.parameters?.height > 10;
    }
    for (const chunk of this.chunks.values()) chunk.receiveShadow = settings.shadows;
  }

  dispose() {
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
