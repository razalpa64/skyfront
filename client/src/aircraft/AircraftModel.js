import * as THREE from 'three';

const bodyColors = { FALCON: 0x71848b, PHANTOM: 0x596b78, WRAITH: 0x394b58 };
const accentColors = { FALCON: 0x7de2ed, PHANTOM: 0xffad66, WRAITH: 0xa7b9ff };

function material(color, metalness = 0.65, roughness = 0.3, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
}

function wingGeometry(side, span = 7.2, rootZ = 3, tipZ = -1, rootChord = 6, tipChord = 2, thickness = 0.22) {
  const xr = side * 1.05, xt = side * span;
  const outline = [[xr, rootZ], [xt, tipZ], [xt, tipZ - tipChord], [xr, rootZ - rootChord]];
  const positions = [];
  for (const y of [thickness / 2, -thickness / 2]) for (const [x, z] of outline) positions.push(x, y, z);
  const indices = [
    0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6,
    0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2,
    2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

function finGeometry() {
  const outline = [[-3.2, 0.8], [-5.7, 4.8], [-6.8, 4.8], [-7.0, 0.8]];
  const positions = [];
  for (const x of [-0.13, 0.13]) for (const [z, y] of outline) positions.push(x, y, z);
  const indices = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

function mesh(geometry, mat, position = [0, 0, 0], parent) {
  const m = new THREE.Mesh(geometry, mat);
  m.position.set(...position);
  if (parent) parent.add(m);
  return m;
}

export class AircraftModel {
  constructor(klass = 'FALCON') {
    this.klass = klass;
    this.group = new THREE.Group();
    this.group.name = `aircraft-${klass}`;
    this.exterior = new THREE.Group();
    this.cockpit = new THREE.Group();
    this.group.add(this.exterior, this.cockpit);
    this.controls = {};
    this.flames = [];
    this.diamonds = [];
    this.visualControl = { pitch: 0, roll: 0, yaw: 0 };
    this.effectTime = 0;
    this.cameraMode = 'chase';
    this.vortices = true;
    this.effectsEnabled = true;
    this.vortexTrails = [];

    const body = material(bodyColors[klass] || bodyColors.FALCON, 0.78, 0.27, { side: THREE.DoubleSide });
    const dark = material(0x17252e, 0.7, 0.25);
    const accent = material(accentColors[klass] || accentColors.FALCON, 0.45, 0.25, { emissive: accentColors[klass] || accentColors.FALCON, emissiveIntensity: 0.18 });
    const glass = material(0x102b3a, 0.5, 0.08, { transparent: true, opacity: 0.88 });
    const add = (object) => this.exterior.add(object);

    const fuselage = mesh(new THREE.CylinderGeometry(1.05, 1.42, 11.5, 20), body, [0, 0, 0], this.exterior);
    fuselage.rotation.x = Math.PI / 2; add(fuselage);
    const nose = mesh(new THREE.ConeGeometry(1.05, 4.2, 20), body, [0, 0, 7.8], this.exterior);
    nose.rotation.x = Math.PI / 2; add(nose);
    const tail = mesh(new THREE.CylinderGeometry(0.82, 1.12, 3.2, 16), dark, [0, 0, -6.8], this.exterior);
    tail.rotation.x = Math.PI / 2; add(tail);

    // Intakes, panel lines, and a canopy make the silhouette readable at speed.
    for (const side of [-1, 1]) {
      const intake = mesh(new THREE.BoxGeometry(0.65, 0.85, 3.4), dark, [side * 1.15, -0.25, 1.3], this.exterior);
      intake.rotation.y = side * 0.08; add(intake);
      const panel = mesh(new THREE.BoxGeometry(0.045, 0.035, 5.4), accent, [side * 0.72, 0.92, -0.2], this.exterior);
      add(panel);
    }
    const canopy = mesh(new THREE.SphereGeometry(1.15, 24, 12), glass, [0, 1.0, 2.5], this.exterior);
    canopy.scale.set(0.82, 0.62, 1.65); add(canopy); this.canopy = canopy;

    for (const side of [-1, 1]) {
      add(mesh(wingGeometry(side), body, [0, 0, 0], this.exterior));
      add(mesh(wingGeometry(side, 3.8, -3.6, -5.0, 2.8, 1.1, 0.16), body, [0, 0.1, 0], this.exterior));
      const navMaterial = material(side < 0 ? 0xff4545 : 0x4dff9a, 0.2, 0.2, { emissive: side < 0 ? 0xff2222 : 0x22ff77, emissiveIntensity: 2 });
      add(mesh(new THREE.SphereGeometry(0.16, 8, 6), navMaterial, [side * 7.15, 0.12, -1.1], this.exterior));

      const aileronPivot = new THREE.Group();
      aileronPivot.position.set(side * 5.1, 0.04, -1.75);
      aileronPivot.add(mesh(new THREE.BoxGeometry(2.7, 0.14, 0.72), dark, [0, 0, -0.32]));
      add(aileronPivot);
      this.controls[side < 0 ? 'aileronLeft' : 'aileronRight'] = aileronPivot;

      const elevatorPivot = new THREE.Group();
      elevatorPivot.position.set(side * 2.0, 0.18, -5.35);
      elevatorPivot.add(mesh(new THREE.BoxGeometry(2.2, 0.13, 0.62), dark, [0, 0, -0.28]));
      add(elevatorPivot);
      this.controls[side < 0 ? 'elevatorLeft' : 'elevatorRight'] = elevatorPivot;
    }

    add(mesh(finGeometry(), body, [0, 0, 0], this.exterior));
    const rudderPivot = new THREE.Group();
    rudderPivot.position.set(0, 2.7, -6.35);
    rudderPivot.add(mesh(new THREE.BoxGeometry(0.18, 2.25, 0.72), dark, [0, 0, -0.3]));
    add(rudderPivot); this.controls.rudder = rudderPivot;
    add(mesh(new THREE.BoxGeometry(0.12, 0.08, 5.8), accent, [0, 1.18, -0.4], this.exterior));

    for (const x of [-0.72, 0.72]) {
      const nozzle = mesh(new THREE.CylinderGeometry(0.52, 0.62, 1.35, 16), dark, [x, 0, -7.7], this.exterior);
      nozzle.rotation.x = Math.PI / 2; add(nozzle);
      const flame = mesh(new THREE.ConeGeometry(0.43, 3.8, 12), new THREE.MeshBasicMaterial({ color: 0x70dfff, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false }), [x, 0, -10.1], this.exterior);
      flame.rotation.x = -Math.PI / 2; flame.visible = false; this.flames.push(flame);
      const core = mesh(new THREE.ConeGeometry(0.19, 2.5, 10), new THREE.MeshBasicMaterial({ color: 0xffe1a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), [x, 0, -9.5], this.exterior);
      core.rotation.x = -Math.PI / 2; core.visible = false; this.flames.push(core);
      for (let i = 0; i < 3; i++) {
        const diamond = mesh(new THREE.OctahedronGeometry(0.16 + i * 0.025, 0), new THREE.MeshBasicMaterial({ color: 0xb9f4ff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending }), [x, 0, -8.5 - i * 0.75], this.exterior);
        diamond.visible = false; this.diamonds.push(diamond);
      }
    }

    this.machCone = mesh(new THREE.ConeGeometry(2.4, 8, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xd5f5ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }), [0, 0, 1.5], this.exterior);
    this.machCone.rotation.x = -Math.PI / 2; this.machCone.visible = false;
    for (const side of [-1, 1]) this.vortexTrails.push(this._createVortexTrail(side));

    // Cockpit geometry is separate so the exterior can be hidden in first person.
    const cockpitDark = material(0x101b22, 0.35, 0.5);
    const cockpitFrame = material(0x26343b, 0.55, 0.35);
    const cockpitGlass = material(0x153b4a, 0.25, 0.12, { transparent: true, opacity: 0.28, side: THREE.DoubleSide });
    mesh(new THREE.BoxGeometry(2.5, 0.35, 1.1), cockpitDark, [0, -0.72, 4.0], this.cockpit);
    mesh(new THREE.BoxGeometry(2.7, 0.12, 0.18), cockpitFrame, [0, 1.65, 3.55], this.cockpit);
    for (const side of [-1, 1]) {
      mesh(new THREE.BoxGeometry(0.13, 1.9, 0.18), cockpitFrame, [side * 1.28, 0.55, 3.55], this.cockpit);
      mesh(new THREE.BoxGeometry(0.55, 0.28, 1.4), cockpitDark, [side * 1.0, -0.42, 3.25], this.cockpit);
    }
    const sight = mesh(new THREE.TorusGeometry(0.32, 0.025, 8, 24), new THREE.MeshBasicMaterial({ color: 0x7de2ed }), [0, 0.55, 5.0], this.cockpit);
    sight.rotation.x = 0;
    mesh(new THREE.PlaneGeometry(2.3, 1.25), cockpitGlass, [0, 0.45, 3.7], this.cockpit);
    this.cockpit.visible = false;

    this.group.traverse((object) => { if (object.isMesh) { object.castShadow = false; object.receiveShadow = false; } });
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
    const material = new THREE.MeshBasicMaterial({
      color: 0xe8fbff, transparent: true, opacity: 0, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.userData.noShadow = true;
    this.exterior.add(mesh);
    return { mesh, positions, side, segments };
  }

  setQuality(settings) {
    this.effectsEnabled = settings.preset !== 'low';
    this.vortices = settings.vortices !== false;
    if (!this.vortices) for (const trail of this.vortexTrails) trail.mesh.visible = false;
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    this.exterior.visible = mode !== 'cockpit';
    this.cockpit.visible = mode === 'cockpit';
  }

  setShadows(enabled) {
    this.exterior.traverse((object) => {
      if (object.isMesh && !object.userData.noShadow) { object.castShadow = enabled; object.receiveShadow = enabled; }
    });
  }

  setState(state, input = {}, dt = 0.016) {
    if (!state) return;
    this.group.position.set(state.p.x, state.p.y, state.p.z);
    this.group.quaternion.set(state.q.x, state.q.y, state.q.z, state.q.w);
    const ci = input.pitch != null ? input : (state.ci || {});
    const target = {
      pitch: Number(ci.pitch) || 0,
      roll: Number(ci.roll) || 0,
      yaw: Number(ci.yaw) || 0,
    };
    const blend = 1 - Math.exp(-Math.max(0, dt) * 12);
    for (const axis of ['pitch', 'roll', 'yaw']) this.visualControl[axis] += (target[axis] - this.visualControl[axis]) * blend;
    const { pitch, roll, yaw } = this.visualControl;
    if (this.controls.aileronLeft) this.controls.aileronLeft.rotation.x = roll * 0.38 - pitch * 0.12;
    if (this.controls.aileronRight) this.controls.aileronRight.rotation.x = -roll * 0.38 - pitch * 0.12;
    if (this.controls.elevatorLeft) this.controls.elevatorLeft.rotation.x = pitch * 0.42;
    if (this.controls.elevatorRight) this.controls.elevatorRight.rotation.x = pitch * 0.42;
    if (this.controls.rudder) this.controls.rudder.rotation.y = -yaw * 0.48;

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
      this.machCone.material.opacity = 0.05 + 0.13 * transonic;
      this.machCone.scale.set(1 + transonic * 0.18, 1 + transonic * 0.18, 1 + transonic * 0.3);
    }
    const load = Math.max(0, (state.gForce || 1) - 1.4);
    const alphaLoad = Math.min(1, Math.max(0, (Math.abs(state.alpha || 0) - 0.12) / 0.3));
    const vortexStrength = this.vortices && this.effectsEnabled && state.status === 'alive'
      ? Math.min(1, load / 5 + alphaLoad * 0.45) * Math.min(1, speed / 180)
      : 0;
    for (const trail of this.vortexTrails) {
      trail.mesh.visible = vortexStrength > 0.02;
      trail.mesh.material.opacity = vortexStrength * 0.3;
      if (!trail.mesh.visible) continue;
      for (let i = 0; i < trail.segments; i++) {
        const t = i / (trail.segments - 1);
        const z = -1.4 - t * (7 + vortexStrength * 13);
        const x = trail.side * (7.1 + Math.sin(this.effectTime * 9 + i * 0.7) * 0.12 * t);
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
    // The server explosion event replaces the destroyed airframe; do not leave
    // a frozen jet falling until respawn.
    this.group.visible = state.status !== 'dead' && state.status !== 'destroyed';
  }

  dispose() {
    this.group.traverse((object) => {
      object.geometry?.dispose?.();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose?.());
      }
    });
  }
}
