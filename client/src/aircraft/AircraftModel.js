import * as THREE from 'three';
import { loadAircraftAsset, prepareAircraftAsset } from './AircraftAssets.js';

const CLASS_STYLE = {
  FALCON: { body: 0x879194, dark: 0x17262e, accent: 0xa9c2c3, glass: 0x102d3b },
  PHANTOM: { body: 0x68777f, dark: 0x14242d, accent: 0xd0a36f, glass: 0x102a38 },
  WRAITH: { body: 0x3d4c56, dark: 0x111e27, accent: 0x8ea5b5, glass: 0x0c2432 },
};

function material(color, metalness = 0.58, roughness = 0.34, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: 1.15, ...extra });
}

function mesh(geometry, mat, position = [0, 0, 0], parent = null) {
  const object = new THREE.Mesh(geometry, mat);
  object.position.set(...position);
  if (parent) parent.add(object);
  return object;
}

// A lofted skin avoids the toy-like cylinder/cone silhouette. Cross sections
// vary independently in width and height, with a pointed nose and a broad
// engine/tail transition. UVs let the procedural panel skin follow the body.
function fuselageGeometry() {
  const sections = [
    [-8.2, 0.48, 0.42, 0.00], [-7.4, 0.78, 0.62, 0.00],
    [-5.8, 1.02, 0.78, 0.00], [-3.4, 1.22, 0.88, 0.00],
    [-0.8, 1.28, 0.91, 0.02], [1.8, 1.12, 0.82, 0.06],
    [4.0, 0.88, 0.67, 0.10], [5.8, 0.62, 0.49, 0.12],
    [7.2, 0.34, 0.29, 0.12], [8.5, 0.075, 0.075, 0.10],
  ];
  const radial = 24;
  const positions = [], uvs = [], indices = [];
  for (let i = 0; i < sections.length; i++) {
    const [z, rx, ry, y] = sections[i];
    for (let j = 0; j < radial; j++) {
      const angle = j / radial * Math.PI * 2;
      // A slightly flattened lower fuselage and a sharper upper chine read as
      // an airframe rather than a perfectly round tube.
      const yScale = Math.sin(angle) < 0 ? 0.88 : 1;
      positions.push(Math.cos(angle) * rx, y + Math.sin(angle) * ry * yScale, z);
      uvs.push(j / radial, i / (sections.length - 1));
    }
  }
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const next = (j + 1) % radial;
      const a = i * radial + j, b = i * radial + next;
      const c = (i + 1) * radial + j, d = (i + 1) * radial + next;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Close both ends. Without the tail cap the chase camera sees the inside of
  // the hull, which reads as a bulbous oval instead of an airframe.
  const tailCenter = positions.length / 3;
  positions.push(0, sections[0][3], sections[0][0]); uvs.push(0.5, 0.5);
  for (let j = 0; j < radial; j++) indices.push(tailCenter, (j + 1) % radial, j);
  const noseCenter = positions.length / 3;
  const lastRing = (sections.length - 1) * radial;
  positions.push(0, sections[sections.length - 1][3], sections[sections.length - 1][0]); uvs.push(0.5, 0.5);
  for (let j = 0; j < radial; j++) indices.push(noseCenter, lastRing + j, lastRing + (j + 1) % radial);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function wingGeometry(side, span = 8.2, rootZ = 3.8, tipZ = -2.2, rootChord = 7.0, tipChord = 1.5, thickness = 0.20) {
  // Shape coordinates are (span, chord); extrusion becomes thickness on Y.
  const shape = new THREE.Shape();
  const points = [
    [side * 1.0, rootZ], [side * span * 0.52, rootZ - rootChord * 0.30],
    [side * span, tipZ], [side * span * 0.96, tipZ - tipChord],
    [side * span * 0.48, rootZ - rootChord * 0.82], [side * 1.0, rootZ - rootChord],
  ];
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, steps: 1, bevelEnabled: true,
    bevelThickness: 0.045, bevelSize: 0.055, bevelSegments: 1,
  });
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, thickness / 2, 0);
  geometry.computeVertexNormals();
  return geometry;
}

function finGeometry() {
  const outline = [[-2.8, 0.65], [-4.8, 3.6], [-5.9, 3.6], [-6.5, 0.65]];
  const positions = [];
  for (const x of [-0.11, 0.11]) for (const [z, y] of outline) positions.push(x, y, z);
  const indices = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function skinTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c6ccca'; ctx.fillRect(0, 0, 128, 128);
  // Fine, deterministic variation prevents a flat plastic finish without a
  // downloaded texture or a per-frame shader cost.
  let seed = 0x51f15eed;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 1500; i++) {
    const value = Math.floor(150 + random() * 70);
    ctx.fillStyle = `rgba(${value},${value + 3},${value + 2},.12)`;
    ctx.fillRect(random() * 128, random() * 128, 1, 1);
  }
  ctx.strokeStyle = 'rgba(35,48,53,.24)'; ctx.lineWidth = 1;
  for (const y of [24, 67, 103]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke(); }
  for (const x of [18, 76, 111]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke(); }
  ctx.fillStyle = 'rgba(30,42,47,.28)';
  for (const x of [18, 76, 111]) for (const y of [24, 67, 103]) ctx.fillRect(x - 1, y - 1, 2, 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

export class AircraftModel {
  constructor(klass = 'FALCON') {
    this.klass = CLASS_STYLE[klass] ? klass : 'FALCON';
    this.group = new THREE.Group();
    this.group.name = `aircraft-${this.klass}`;
    this.exterior = new THREE.Group();
    this.cockpit = new THREE.Group();
    this.group.add(this.exterior, this.cockpit);
    this.controls = {};
    this.flames = [];
    this.diamonds = [];
    this.detailMeshes = [];
    this.textures = [];
    this.visualControl = { pitch: 0, roll: 0, yaw: 0 };
    this.effectTime = 0;
    this.cameraMode = 'chase';
    this.vortices = true;
    this.effectsEnabled = true;
    this.vortexTrails = [];
    this.assetGroup = null;
    this.proceduralAirframe = null;
    this.assetLoadToken = 0;
    this.disposed = false;
    this.shadowsEnabled = false;
    this.qualitySettings = null;
    const style = CLASS_STYLE[this.klass];
    const skin = skinTexture();
    if (skin) this.textures.push(skin);
    const body = material(style.body, 0.46, 0.38, { map: skin, side: THREE.DoubleSide, emissive: style.body, emissiveIntensity: 0.10 });
    const dark = material(style.dark, 0.68, 0.28);
    const accent = material(style.accent, 0.42, 0.28, { emissive: style.accent, emissiveIntensity: 0.06 });
    const glass = new THREE.MeshPhysicalMaterial({ color: style.glass, metalness: 0.25, roughness: 0.08, transparent: true, opacity: 0.82, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide });
    const add = (object) => { this.exterior.add(object); return object; };
    const detail = (object) => { object.userData.detail = true; this.detailMeshes.push(object); return object; };

    add(mesh(fuselageGeometry(), body));
    // A separate nose cap gives the forward silhouette a crisp radome seam.
    const radome = add(mesh(new THREE.ConeGeometry(0.34, 1.7, 20), dark, [0, 0.1, 8.55]));
    radome.rotation.x = Math.PI / 2;
    detail(radome);

    for (const side of [-1, 1]) {
      add(mesh(wingGeometry(side), body));
      add(mesh(wingGeometry(side, 3.9, -3.3, -5.0, 2.9, 1.0, 0.15), body, [0, 0.08, 0]));
      // Engine nacelles and intake lips are separate from the fuselage, as on
      // a twin-engine fighter, and remain readable in chase view.
      const nacelle = add(mesh(new THREE.CylinderGeometry(0.58, 0.72, 4.9, 20), body, [side * 1.28, -0.42, -2.4]));
      nacelle.rotation.x = Math.PI / 2;
      const intake = add(mesh(new THREE.CylinderGeometry(0.53, 0.58, 0.65, 20, 1, true), dark, [side * 1.28, -0.42, 0.18]));
      intake.rotation.x = Math.PI / 2;
      const intakeLip = detail(add(mesh(new THREE.TorusGeometry(0.54, 0.055, 8, 20), accent, [side * 1.28, -0.42, 0.51])));
      intakeLip.scale.set(1, 0.86, 1);
      const nozzle = add(mesh(new THREE.CylinderGeometry(0.36, 0.50, 1.25, 20), dark, [side * 1.28, -0.42, -7.25]));
      nozzle.rotation.x = Math.PI / 2;
      detail(add(mesh(new THREE.TorusGeometry(0.36, 0.035, 8, 20), dark, [side * 1.28, -0.42, -7.9])));

      const aileronPivot = new THREE.Group();
      aileronPivot.position.set(side * 5.25, 0.03, -2.45);
      aileronPivot.add(mesh(new THREE.BoxGeometry(2.65, 0.13, 0.62), dark, [0, 0, -0.28]));
      add(aileronPivot);
      this.controls[side < 0 ? 'aileronLeft' : 'aileronRight'] = aileronPivot;
      const elevatorPivot = new THREE.Group();
      elevatorPivot.position.set(side * 2.0, 0.13, -5.35);
      elevatorPivot.add(mesh(new THREE.BoxGeometry(2.1, 0.12, 0.56), dark, [0, 0, -0.25]));
      add(elevatorPivot);
      this.controls[side < 0 ? 'elevatorLeft' : 'elevatorRight'] = elevatorPivot;

      const navMaterial = material(side < 0 ? 0xff5548 : 0x62f2b0, 0.15, 0.2, { emissive: side < 0 ? 0xff3028 : 0x36e99a, emissiveIntensity: 2.2 });
      detail(add(mesh(new THREE.SphereGeometry(0.13, 8, 6), navMaterial, [side * 8.05, 0.12, -2.65])));
      // Subtle roundel-like markings are geometry, not a copyrighted livery.
      const marking = detail(add(mesh(new THREE.CircleGeometry(0.56, 20), accent, [side * 4.25, 0.18, -0.65])));
      marking.rotation.x = -Math.PI / 2;
      const markingCenter = detail(add(mesh(new THREE.CircleGeometry(0.25, 16), dark, [side * 4.25, 0.195, -0.65])));
      markingCenter.rotation.x = -Math.PI / 2;

      // Underwing pylon and a compact original training missile break up the
      // wing silhouette without adding a texture or a copied weapon model.
      detail(add(mesh(new THREE.BoxGeometry(0.18, 0.42, 1.35), dark, [side * 4.4, -0.30, -0.45])));
      const missile = detail(add(mesh(new THREE.CylinderGeometry(0.15, 0.21, 3.1, 12), body, [side * 4.4, -0.62, -0.55])));
      missile.rotation.x = Math.PI / 2;
      const missileNose = detail(add(mesh(new THREE.ConeGeometry(0.15, 0.72, 12), dark, [side * 4.4, -0.62, 1.36])));
      missileNose.rotation.x = Math.PI / 2;
      for (const finSide of [-1, 1]) {
        detail(add(mesh(new THREE.BoxGeometry(0.06, 0.48, 0.52), dark, [side * 4.4 + finSide * 0.18, -0.62, -1.75])));
      }
    }

    const canopy = add(mesh(new THREE.SphereGeometry(1, 24, 12), glass, [0, 0.94, 2.25]));
    canopy.scale.set(0.78, 0.57, 1.72);
    this.canopy = canopy;
    detail(add(mesh(new THREE.BoxGeometry(0.09, 0.09, 3.0), dark, [0, 1.43, 2.25])));
    for (const side of [-1, 1]) {
      const finAssembly = new THREE.Group();
      finAssembly.position.x = side * 0.88;
      finAssembly.rotation.z = side * -0.28;
      finAssembly.rotation.y = side * 0.22;
      finAssembly.add(mesh(finGeometry(), body));
      add(finAssembly);
      const rudderPivot = new THREE.Group();
      rudderPivot.position.set(0, 2.1, -5.8);
      rudderPivot.add(mesh(new THREE.BoxGeometry(0.12, 1.55, 0.50), body, [0, 0, -0.20]));
      finAssembly.add(rudderPivot);
      this.controls[side < 0 ? 'rudderLeft' : 'rudderRight'] = rudderPivot;
    }
    // A small dorsal spine and antenna complete the silhouette.
    detail(add(mesh(new THREE.BoxGeometry(0.16, 0.12, 4.8), accent, [0, 1.02, -1.0])));
    const antenna = add(mesh(new THREE.CylinderGeometry(0.025, 0.04, 1.1, 6), dark, [0, 1.62, -2.6]));
    detail(antenna);

    for (const x of this.klass === 'FALCON' ? [0] : [-1.28, 1.28]) {
      const flame = add(mesh(new THREE.ConeGeometry(0.34, 3.4, 16), new THREE.MeshBasicMaterial({ color: 0x79cfff, transparent: true, opacity: 0.64, blending: THREE.AdditiveBlending, depthWrite: false }), [x, -0.42, -9.25]));
      flame.rotation.x = -Math.PI / 2; flame.visible = false; this.flames.push(flame);
      const core = add(mesh(new THREE.ConeGeometry(0.16, 2.2, 12), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false }), [x, -0.42, -8.75]));
      core.rotation.x = -Math.PI / 2; core.visible = false; this.flames.push(core);
      for (let i = 0; i < 3; i++) {
        const diamond = add(mesh(new THREE.OctahedronGeometry(0.12 + i * 0.02, 0), new THREE.MeshBasicMaterial({ color: 0xc4f4ff, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending }), [x, -0.42, -8.15 - i * 0.62]));
        diamond.visible = false; this.diamonds.push(diamond);
      }
    }

    this.machCone = add(mesh(new THREE.ConeGeometry(2.1, 7, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xd5f5ff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }), [0, 0, 1.5]));
    this.machCone.rotation.x = -Math.PI / 2; this.machCone.visible = false;
    for (const side of [-1, 1]) this.vortexTrails.push(this._createVortexTrail(side));

    // First-person cockpit: separate geometry keeps the exterior hidden without
    // rebuilding the model when the camera changes.
    const cockpitDark = material(0x101b22, 0.35, 0.5, { emissive: 0x101b22, emissiveIntensity: 0.22 });
    const cockpitFrame = material(0x26343b, 0.35, 0.42, { emissive: 0x26343b, emissiveIntensity: 0.35 });
    mesh(new THREE.BoxGeometry(2.2, 0.25, 0.8), cockpitDark, [0, -0.95, 4.35], this.cockpit);
    mesh(new THREE.BoxGeometry(2.45, 0.10, 0.16), cockpitFrame, [0, 1.55, 3.9], this.cockpit);
    for (const side of [-1, 1]) {
      const pillar = mesh(new THREE.BoxGeometry(0.11, 1.75, 0.14), cockpitFrame, [side * 1.18, 0.55, 3.9], this.cockpit);
      // Slightly splayed pillars read as a canopy rather than a rectangular
      // window, while leaving the forward view and DOM reticle unobstructed.
      pillar.rotation.z = side * 0.16;
      pillar.rotation.x = -0.08;
      mesh(new THREE.BoxGeometry(0.42, 0.22, 1.0), cockpitDark, [side * 0.92, -0.55, 3.65], this.cockpit);
    }
    this.cockpit.visible = false;

    this.group.traverse((object) => {
      if (object.isMesh) { object.castShadow = false; object.receiveShadow = false; }
    });
    this._loadExternalAsset();
  }

  async _loadExternalAsset() {
    const token = ++this.assetLoadToken;
    const source = await loadAircraftAsset(this.klass);
    if (!source || this.disposed || token !== this.assetLoadToken) return;
    try {
      const asset = prepareAircraftAsset(source, this.klass);
      if (!asset || this.disposed || token !== this.assetLoadToken) return;
      // Keep flames, vapor and the transonic cone outside the procedural
      // airframe so they remain active after the detailed exterior arrives.
      const effects = new Set([
        ...this.flames, ...this.diamonds, this.machCone,
        ...this.vortexTrails.map((trail) => trail.mesh),
      ]);
      const procedural = new THREE.Group();
      for (const child of [...this.exterior.children]) {
        if (!effects.has(child)) procedural.add(child);
      }
      this.exterior.add(procedural);
      this.proceduralAirframe = procedural;
      procedural.visible = false;
      this.assetGroup = asset;
      this.exterior.add(asset);
      this.setShadows(this.shadowsEnabled);
      this.setQuality(this.qualitySettings || { preset: 'high', vortices: true });
      this.setCameraMode(this.cameraMode);
    } catch (error) {
      // A malformed optional asset must never prevent solo or multiplayer entry.
      console.warn('Aircraft exterior could not be prepared; using procedural fallback.', error);
    }
  }

  _createVortexTrail(side) {
    const segments = 10;
    const positions = new Float32Array(segments * 2 * 3);
    const indices = [];
    for (let i = 0; i < segments - 1; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    const trailMaterial = new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const trail = new THREE.Mesh(geometry, trailMaterial);
    trail.frustumCulled = false;
    trail.visible = false;
    trail.userData.noShadow = true;
    this.exterior.add(trail);
    return { mesh: trail, positions, side, segments };
  }

  setQuality(settings) {
    this.qualitySettings = settings;
    this.effectsEnabled = settings.preset !== 'low';
    this.vortices = settings.vortices !== false;
    const showDetail = settings.preset !== 'low';
    for (const object of this.detailMeshes) object.visible = showDetail;
    if (!this.vortices) for (const trail of this.vortexTrails) trail.mesh.visible = false;
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    this.exterior.visible = mode !== 'cockpit';
    this.cockpit.visible = mode === 'cockpit';
  }

  setShadows(enabled) {
    this.shadowsEnabled = enabled;
    this.exterior.traverse((object) => {
      if (object.isMesh && !object.userData.noShadow) {
        object.castShadow = enabled && !object.userData.detail;
        object.receiveShadow = enabled;
      }
    });
  }

  setState(state, input = {}, dt = 0.016) {
    if (!state) return;
    this.group.position.set(state.p.x, state.p.y, state.p.z);
    this.group.quaternion.set(state.q.x, state.q.y, state.q.z, state.q.w);
    const ci = input.pitch != null ? input : (state.ci || {});
    const target = { pitch: Number(ci.pitch) || 0, roll: Number(ci.roll) || 0, yaw: Number(ci.yaw) || 0 };
    const blend = 1 - Math.exp(-Math.max(0, dt) * 12);
    for (const axis of ['pitch', 'roll', 'yaw']) this.visualControl[axis] += (target[axis] - this.visualControl[axis]) * blend;
    const { pitch, roll, yaw } = this.visualControl;
    if (this.controls.aileronLeft) this.controls.aileronLeft.rotation.x = roll * 0.38 - pitch * 0.12;
    if (this.controls.aileronRight) this.controls.aileronRight.rotation.x = -roll * 0.38 - pitch * 0.12;
    if (this.controls.elevatorLeft) this.controls.elevatorLeft.rotation.x = pitch * 0.42;
    if (this.controls.elevatorRight) this.controls.elevatorRight.rotation.x = pitch * 0.42;
    if (this.controls.rudderLeft) this.controls.rudderLeft.rotation.y = -yaw * 0.48;
    if (this.controls.rudderRight) this.controls.rudderRight.rotation.y = -yaw * 0.48;

    this.effectTime += Math.max(0, dt);
    const speed = state.v ? Math.hypot(state.v.x, state.v.y, state.v.z) : 0;
    const mach = state.mach || speed / 340.3;
    const ab = !!state.afterburner && state.status === 'alive';
    for (const flame of this.flames) {
      flame.visible = ab;
      if (ab) {
        const flicker = 0.9 + Math.sin(this.effectTime * 47) * 0.1;
        flame.scale.set(flicker, flicker, 0.9 + Math.sin(this.effectTime * 61) * 0.15);
      }
    }
    for (const diamond of this.diamonds) diamond.visible = ab && this.effectsEnabled;
    this.machCone.visible = mach > 0.78 && mach < 1.15 && state.status === 'alive';
    if (this.machCone.visible) {
      const transonic = Math.max(0, 1 - Math.abs(mach - 0.97) / 0.2);
      this.machCone.material.opacity = 0.035 + 0.075 * transonic;
      this.machCone.scale.set(1 + transonic * 0.18, 1 + transonic * 0.18, 1 + transonic * 0.3);
    }
    const load = Math.max(0, (state.gForce || 1) - 1.4);
    const alphaLoad = Math.min(1, Math.max(0, (Math.abs(state.alpha || 0) - 0.12) / 0.3));
    const vortexStrength = this.vortices && this.effectsEnabled && state.status === 'alive'
      ? Math.min(1, load / 5 + alphaLoad * 0.45) * Math.min(1, speed / 180) : 0;
    for (const trail of this.vortexTrails) {
      trail.mesh.visible = vortexStrength > 0.02;
      trail.mesh.material.opacity = vortexStrength * 0.22;
      if (!trail.mesh.visible) continue;
      for (let i = 0; i < trail.segments; i++) {
        const t = i / (trail.segments - 1);
        const z = -1.4 - t * (7 + vortexStrength * 13);
        const x = trail.side * (8.0 + Math.sin(this.effectTime * 9 + i * 0.7) * 0.12 * t);
        const y = 0.12 + Math.sin(this.effectTime * 7 + i * 0.5) * 0.16 * t + t * 0.35;
        const width = 0.06 + t * 0.28 * vortexStrength;
        const offset = i * 6;
        trail.positions[offset] = x - width;
        trail.positions[offset + 1] = y;
        trail.positions[offset + 2] = z;
        trail.positions[offset + 3] = x + width;
        trail.positions[offset + 4] = y + 0.03;
        trail.positions[offset + 5] = z;
      }
      trail.mesh.geometry.attributes.position.needsUpdate = true;
    }
    this.group.visible = state.status !== 'dead' && state.status !== 'destroyed';
  }

  dispose() {
    this.disposed = true;
    this.assetLoadToken++;
    this.group.traverse((object) => {
      if (!object.userData.assetGeometryShared) object.geometry?.dispose?.();
      if (object.material && !object.userData.assetMaterial) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((mat) => mat.dispose?.());
      }
    });
    for (const texture of this.textures) texture.dispose?.();
    this.textures.length = 0;
  }
}
