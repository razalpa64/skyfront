import * as THREE from 'three';

const bodyColors = { FALCON: 0x71848b, PHANTOM: 0x596b78, WRAITH: 0x394b58 };
const accentColors = { FALCON: 0x7de2ed, PHANTOM: 0xffad66, WRAITH: 0xa7b9ff };

function material(color, metalness = 0.65, roughness = 0.3, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
}

// A thin, swept lifting surface with real thickness (not a flat triangle).
function wingGeometry(side, span = 7.2, rootZ = 3, tipZ = -1, rootChord = 6, tipChord = 2, thickness = 0.22) {
  const xr = side * 1.05, xt = side * span;
  const outline = [
    [xr, rootZ], [xt, tipZ], [xt, tipZ - tipChord], [xr, rootZ - rootChord],
  ];
  const positions = [];
  for (const y of [thickness / 2, -thickness / 2]) {
    for (const [x, z] of outline) positions.push(x, y, z);
  }
  const indices = [
    0, 1, 2, 0, 2, 3, // top
    4, 6, 5, 4, 7, 6, // bottom
    0, 4, 5, 0, 5, 1, // leading edge
    1, 5, 6, 1, 6, 2, // tip
    2, 6, 7, 2, 7, 3, // trailing edge
    3, 7, 4, 3, 4, 0, // root
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function finGeometry() {
  // Vertical stabilizer in the Y/Z plane, with a small thickness in X.
  const outline = [[-3.2, 0.8], [-5.7, 4.8], [-6.8, 4.8], [-7.0, 0.8]];
  const positions = [];
  for (const x of [-0.13, 0.13]) for (const [z, y] of outline) positions.push(x, y, z);
  const indices = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

function mesh(geometry, mat, position = [0, 0, 0]) {
  const m = new THREE.Mesh(geometry, mat);
  m.position.set(...position);
  return m;
}

export class AircraftModel {
  constructor(klass = 'FALCON') {
    this.klass = klass;
    this.group = new THREE.Group();
    this.group.name = `aircraft-${klass}`;
    this.controls = {};
    this.flames = [];
    this.diamonds = [];
    const body = material(bodyColors[klass] || bodyColors.FALCON, 0.78, 0.27, { side: THREE.DoubleSide });
    const dark = material(0x17252e, 0.7, 0.25);
    const accent = material(accentColors[klass] || accentColors.FALCON, 0.45, 0.25, { emissive: accentColors[klass] || accentColors.FALCON, emissiveIntensity: 0.18 });
    const glass = material(0x102b3a, 0.5, 0.08, { transparent: true, opacity: 0.88 });

    const fuselage = mesh(new THREE.CylinderGeometry(1.05, 1.42, 11.5, 16), body);
    fuselage.rotation.x = Math.PI / 2;
    this.group.add(fuselage);
    const nose = mesh(new THREE.ConeGeometry(1.05, 4.2, 16), body, [0, 0, 7.8]);
    nose.rotation.x = Math.PI / 2;
    this.group.add(nose);
    const tail = mesh(new THREE.CylinderGeometry(0.82, 1.12, 3.2, 12), dark, [0, 0, -6.8]);
    tail.rotation.x = Math.PI / 2;
    this.group.add(tail);

    const canopy = mesh(new THREE.SphereGeometry(1.15, 20, 10), glass, [0, 1.0, 2.5]);
    canopy.scale.set(0.82, 0.62, 1.65);
    this.group.add(canopy);
    this.canopy = canopy;

    for (const side of [-1, 1]) {
      const wing = mesh(wingGeometry(side), body);
      this.group.add(wing);
      const stabilator = mesh(wingGeometry(side, 3.8, -3.6, -5.0, 2.8, 1.1, 0.16), body, [0, 0.1, 0]);
      this.group.add(stabilator);
      const nav = mesh(new THREE.SphereGeometry(0.16, 8, 6), material(side < 0 ? 0xff4545 : 0x4dff9a, 0.2, 0.2, { emissive: side < 0 ? 0xff2222 : 0x22ff77, emissiveIntensity: 2 }), [side * 7.15, 0.12, -1.1]);
      this.group.add(nav);

      const aileronPivot = new THREE.Group();
      aileronPivot.position.set(side * 5.1, 0.04, -1.75);
      const aileron = mesh(new THREE.BoxGeometry(2.7, 0.14, 0.72), dark, [0, 0, -0.32]);
      aileronPivot.add(aileron); this.group.add(aileronPivot);
      this.controls[side < 0 ? 'aileronLeft' : 'aileronRight'] = aileronPivot;

      const elevatorPivot = new THREE.Group();
      elevatorPivot.position.set(side * 2.0, 0.18, -5.35);
      const elevator = mesh(new THREE.BoxGeometry(2.2, 0.13, 0.62), dark, [0, 0, -0.28]);
      elevatorPivot.add(elevator); this.group.add(elevatorPivot);
      this.controls[side < 0 ? 'elevatorLeft' : 'elevatorRight'] = elevatorPivot;
    }

    this.group.add(mesh(finGeometry(), body));
    const rudderPivot = new THREE.Group();
    rudderPivot.position.set(0, 2.7, -6.35);
    const rudder = mesh(new THREE.BoxGeometry(0.18, 2.25, 0.72), dark, [0, 0, -0.3]);
    rudderPivot.add(rudder); this.group.add(rudderPivot);
    this.controls.rudder = rudderPivot;

    // Accent stripe and cockpit frame details.
    const stripe = mesh(new THREE.BoxGeometry(0.12, 0.08, 5.8), accent, [0, 1.18, -0.4]);
    this.group.add(stripe);
    for (const x of [-0.72, 0.72]) {
      const nozzle = mesh(new THREE.CylinderGeometry(0.52, 0.62, 1.35, 12), dark, [x, 0, -7.7]);
      nozzle.rotation.x = Math.PI / 2; this.group.add(nozzle);
      const flameMat = new THREE.MeshBasicMaterial({ color: 0x70dfff, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false });
      const flame = mesh(new THREE.ConeGeometry(0.43, 3.8, 10), flameMat, [x, 0, -10.1]);
      flame.rotation.x = -Math.PI / 2;
      flame.visible = false; this.group.add(flame); this.flames.push(flame);
      const core = mesh(new THREE.ConeGeometry(0.19, 2.5, 8), new THREE.MeshBasicMaterial({ color: 0xffe1a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), [x, 0, -9.5]);
      core.rotation.x = -Math.PI / 2; core.visible = false; this.group.add(core); this.flames.push(core);
      for (let i = 0; i < 3; i++) {
        const diamond = mesh(new THREE.OctahedronGeometry(0.16 + i * 0.025, 0), new THREE.MeshBasicMaterial({ color: 0xb9f4ff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending }), [x, 0, -8.5 - i * 0.75]);
        diamond.visible = false; this.group.add(diamond); this.diamonds.push(diamond);
      }
    }

    // A transient transonic vapor cone, shown only in the appropriate speed band.
    this.machCone = mesh(new THREE.ConeGeometry(2.4, 8, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xd5f5ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }), [0, 0, 1.5]);
    this.machCone.rotation.x = -Math.PI / 2;
    this.machCone.visible = false;
    this.group.add(this.machCone);

    this.group.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  }

  setState(state, input = {}, dt = 0.016) {
    if (!state) return;
    this.group.position.set(state.p.x, state.p.y, state.p.z);
    this.group.quaternion.set(state.q.x, state.q.y, state.q.z, state.q.w);
    const ci = input.pitch != null ? input : (state.ci || {});
    const pitch = Number(ci.pitch) || 0, roll = Number(ci.roll) || 0, yaw = Number(ci.yaw) || 0;
    if (this.controls.aileronLeft) this.controls.aileronLeft.rotation.x = roll * 0.38 - pitch * 0.12;
    if (this.controls.aileronRight) this.controls.aileronRight.rotation.x = -roll * 0.38 - pitch * 0.12;
    if (this.controls.elevatorLeft) this.controls.elevatorLeft.rotation.x = pitch * 0.42;
    if (this.controls.elevatorRight) this.controls.elevatorRight.rotation.x = pitch * 0.42;
    if (this.controls.rudder) this.controls.rudder.rotation.y = -yaw * 0.48;
    const speed = state.v ? Math.hypot(state.v.x, state.v.y, state.v.z) : 0;
    const ab = !!state.afterburner;
    for (const flame of this.flames) {
      flame.visible = ab;
      if (ab) flame.scale.set(0.85 + Math.random() * 0.25, 0.85 + Math.random() * 0.25, 0.85 + Math.random() * 0.35);
    }
    for (const diamond of this.diamonds) diamond.visible = ab;
    this.machCone.visible = speed > 265 && speed < 390 && state.status === 'alive';
    if (this.machCone.visible) this.machCone.material.opacity = 0.07 + 0.08 * (1 - Math.abs(speed - 330) / 65);
    this.group.visible = state.status !== 'destroyed';
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
  }
}
