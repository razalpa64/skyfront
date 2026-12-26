import * as THREE from 'three';
import { heightAt } from '../../../shared/terrain.js';

const CHUNK_SIZE = 1800;
const CHUNK_SEGMENTS = 18;

function terrainColor(h, x, z, target) {
  const variation = 0.92 + 0.08 * Math.sin(x * 0.017 + z * 0.013);
  if (h < -18) target.setRGB(0.24 * variation, 0.29 * variation, 0.25 * variation);
  else if (h < 90) target.setRGB(0.42 * variation, 0.47 * variation, 0.28 * variation);
  else if (h < 650) target.setRGB(0.34 * variation, 0.39 * variation, 0.29 * variation);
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
    this.quality = 'high';
    this.terrainMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.02, side: THREE.DoubleSide });
    this._createSky();
    this._createWater();
    this._createAirbase();
    this._createClouds();
  }

  _createSky() {
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { sunDirection: { value: new THREE.Vector3(-0.4, 0.65, -0.65).normalize() } },
      vertexShader: `varying vec3 vWorld; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 vWorld; uniform vec3 sunDirection;
        void main(){
          vec3 d=normalize(vWorld);
          float h=clamp(d.y*0.5+0.5,0.0,1.0);
          vec3 horizon=vec3(0.56,0.70,0.77);
          vec3 zenith=vec3(0.075,0.22,0.39);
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
    const geo = new THREE.PlaneGeometry(60000, 60000, 48, 48);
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

  _createAirbase() {
    const base = new THREE.Group();
    const asphalt = new THREE.MeshStandardMaterial({ color: 0x27333a, roughness: 0.9, metalness: 0.05 });
    const concrete = new THREE.MeshStandardMaterial({ color: 0x69767a, roughness: 0.85 });
    const marking = new THREE.MeshStandardMaterial({ color: 0xd6d9c8, roughness: 0.7, emissive: 0x222222, emissiveIntensity: 0.2 });
    const runway = new THREE.Mesh(new THREE.BoxGeometry(72, 1.2, 920), asphalt);
    runway.position.set(0, 0.6, 0); base.add(runway);
    for (let z = -400; z <= 400; z += 40) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(3, 0.08, 20), marking);
      line.position.set(0, 1.25, z); base.add(line);
    }
    for (const x of [-28, 28]) for (let z = -420; z <= 420; z += 84) {
      const light = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 1.2), new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffb43c, emissiveIntensity: 2 }));
      light.position.set(x, 1.5, z); base.add(light);
    }
    for (const [x, z, w, h, d] of [[135, -170, 90, 24, 65], [135, -70, 90, 24, 65], [-135, 180, 70, 18, 50]]) {
      const hangar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concrete);
      hangar.position.set(x, h / 2, z); base.add(hangar);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 4, 2, d + 4), asphalt);
      roof.position.set(x, h + 1, z); base.add(roof);
    }
    const tower = new THREE.Mesh(new THREE.BoxGeometry(22, 42, 22), concrete);
    tower.position.set(-125, 21, -160); base.add(tower);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(34, 10, 28), new THREE.MeshStandardMaterial({ color: 0x254b5c, metalness: 0.55, roughness: 0.2, emissive: 0x102b38, emissiveIntensity: 0.5 }));
    cab.position.set(-125, 46, -160); base.add(cab);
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
    for (let i = 0; i < 34; i++) {
      const s = new THREE.Sprite(this.cloudMaterial);
      const a = i * 2.39996, r = 1800 + (i % 9) * 1250;
      s.position.set(Math.cos(a) * r, 1750 + (i % 7) * 170, Math.sin(a) * r);
      const scale = 420 + (i % 5) * 130;
      s.scale.set(scale * 1.8, scale * 0.55, 1);
      this.clouds.add(s);
    }
    this.group.add(this.clouds);
  }

  _makeChunk(cx, cz) {
    const positions = [], colors = [], indices = [];
    const color = new THREE.Color();
    const n = CHUNK_SEGMENTS;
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
    mesh.receiveShadow = true;
    return mesh;
  }

  update(center, quality = this.quality) {
    const cx = Math.floor(center.x / CHUNK_SIZE), cz = Math.floor(center.z / CHUNK_SIZE);
    const key = `${cx},${cz},${quality}`;
    if (key === this.centerKey) return;
    this.centerKey = key;
    this.quality = quality;
    const radius = quality === 'low' ? 1 : 2;
    const wanted = new Set();
    for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) wanted.add(`${cx + dx},${cz + dz}`);
    for (const [key, chunk] of this.chunks) {
      if (!wanted.has(key)) {
        this.group.remove(chunk); chunk.geometry.dispose(); this.chunks.delete(key);
      }
    }
    for (const key of wanted) {
      if (this.chunks.has(key)) continue;
      const [x, z] = key.split(',').map(Number);
      const chunk = this._makeChunk(x, z);
      this.chunks.set(key, chunk); this.group.add(chunk);
    }
  }

  updateTime(time, cameraPosition) {
    this.waterMaterial.uniforms.uTime.value = time;
    this.sky.position.copy(cameraPosition);
  }

  setQuality(quality) { this.quality = quality; this.centerKey = ''; }
}
