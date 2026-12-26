import assert from 'node:assert/strict';
import { AIRCRAFT, DT } from '../shared/constants.js';
import { makeState, step } from '../shared/flightmodel.js';
import { qRotate } from '../shared/mathx.js';
import { getGraphicsSettings, normalizeCustom } from '../client/src/render/GraphicsSettings.js';

const baseInput = { pitch: 0, roll: 0, yaw: 0, throttle: 0.8, afterburner: false, airbrake: false, fire: false, assist: 'assisted' };

function flyingState() {
  const state = makeState();
  state.p = { x: 0, y: 1400, z: 0 };
  state.v = { x: 0, y: 0, z: 170 };
  state.q = { x: 0, y: 0, z: 0, w: 1 };
  state.throttle = 0.8;
  return state;
}

// Identical state and intent must produce identical dynamics on both sides.
const a = flyingState();
const b = flyingState();
for (let i = 0; i < 120; i++) {
  step(a, { ...baseInput, pitch: 0.2, roll: -0.1 }, DT, AIRCRAFT.FALCON);
  step(b, { ...baseInput, pitch: 0.2, roll: -0.1 }, DT, AIRCRAFT.FALCON);
}
assert.deepEqual(a, b);

// Positive pitch is pull-up, matching the S/down-arrow control mapping.
const pull = flyingState();
for (let i = 0; i < 30; i++) step(pull, { ...baseInput, pitch: 1 }, DT, AIRCRAFT.FALCON);
assert(qRotate(pull.q, { x: 0, y: 0, z: 1 }).y > 0.05, 'positive pitch must raise the nose');

// Assistance changes the shared dynamics rather than just the HUD label.
const assisted = flyingState();
const advanced = flyingState();
for (let i = 0; i < 90; i++) {
  step(assisted, { ...baseInput, pitch: 0.5, roll: 0.3, assist: 'assisted' }, DT, AIRCRAFT.FALCON);
  step(advanced, { ...baseInput, pitch: 0.5, roll: 0.3, assist: 'advanced' }, DT, AIRCRAFT.FALCON);
}
assert.notDeepEqual(assisted.q, advanced.q, 'assistance modes must produce different handling');

// A large downward relative velocity creates AoA and stall telemetry.
const stall = flyingState();
stall.v = { x: 0, y: -120, z: 80 };
for (let i = 0; i < 8; i++) step(stall, { ...baseInput, throttle: 0 }, DT, AIRCRAFT.FALCON);
assert(stall.stall > 0, 'excess AoA must produce stall feedback');

// Presets are real render settings, and custom values are bounded.
assert.equal(getGraphicsSettings('low').shadows, false);
assert.equal(getGraphicsSettings('low').postProcessing, false);
assert.equal(getGraphicsSettings('ultra').bloom, true);
assert.equal(getGraphicsSettings('ultra').motionBlur, true);
const custom = getGraphicsSettings('custom', { pixelRatio: 99, terrainRadius: -4, cloudCount: 999, shadowMapSize: 1000 });
assert.equal(custom.pixelRatio, 2);
assert.equal(custom.terrainRadius, 0);
assert.equal(custom.cloudCount, 64);
assert.equal(custom.shadowMapSize, 1024);
assert.equal(normalizeCustom({ shadows: 'yes' }).shadows, true);

// Sustained input has a visible stall consequence, while neutral input recovers.
const sustainedPull = flyingState();
for (let i = 0; i < 120; i++) step(sustainedPull, { ...baseInput, pitch: 1 }, DT, AIRCRAFT.FALCON);
assert(sustainedPull.stall > 0.5, 'a sustained maximum pull must produce stall feedback');
for (let i = 0; i < 120; i++) step(sustainedPull, baseInput, DT, AIRCRAFT.FALCON);
assert(sustainedPull.stall < 0.05, 'neutral flight must allow stall recovery');

// Energy controls are functional, not just HUD indicators.
function speedAfter(input, ticks = 180) {
  const state = flyingState();
  for (let i = 0; i < ticks; i++) step(state, { ...baseInput, ...input }, DT, AIRCRAFT.FALCON);
  return Math.hypot(state.v.x, state.v.y, state.v.z);
}
const normalSpeed = speedAfter({});
assert(speedAfter({ airbrake: true }) < normalSpeed, 'airbrake must increase drag');
assert(speedAfter({ throttle: 1, afterburner: true }) > normalSpeed, 'afterburner must add thrust');

// Transonic wave drag is a real force, and ground effect changes low-level lift.
function transonicSpeed(stats) {
  const state = flyingState();
  state.v = { x: 0, y: 0, z: 340 };
  state.throttle = 0;
  for (let i = 0; i < 120; i++) step(state, { ...baseInput, throttle: 0 }, DT, stats);
  return Math.hypot(state.v.x, state.v.y, state.v.z);
}
assert(transonicSpeed(AIRCRAFT.FALCON) < transonicSpeed({ ...AIRCRAFT.FALCON, waveDrag: 0 }), 'transonic wave drag must bleed energy');
function verticalSpeedAtHeight(y) {
  const state = flyingState();
  state.p = { x: 0, y, z: 0 };
  state.v = { x: 0, y: 0, z: 170 };
  state.throttle = 0;
  step(state, { ...baseInput, throttle: 0 }, DT, AIRCRAFT.FALCON);
  return state.v.y;
}
assert(verticalSpeedAtHeight(20) > verticalSpeedAtHeight(500), 'ground effect must increase low-altitude lift');

// Every class remains finite and airborne during the same hands-off soak.
for (const [name, stats] of Object.entries(AIRCRAFT)) {
  const state = flyingState();
  for (let i = 0; i < 600; i++) step(state, baseInput, DT, stats);
  assert.equal(state.status, 'alive', `${name} hands-off spawn must remain airborne`);
  assert(Number.isFinite(state.p.y) && Number.isFinite(state.q.w), `${name} dynamics must stay finite`);
}

console.log('✓ deterministic flight, pull-up/stall/recovery, energy controls, assistance, and graphics presets');
