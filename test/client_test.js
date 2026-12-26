import assert from 'node:assert/strict';
import { cloneState, inputFromMessage, interpolateState } from '../client/src/net/ClientState.js';
import { CUSTOM_DEFAULTS, getGraphicsSettings, loadGraphicsPreference, saveGraphicsPreference } from '../client/src/render/GraphicsSettings.js';
import { makeState, step } from '../shared/flightmodel.js';
import { AIRCRAFT, DT } from '../shared/constants.js';
import { qFromAxisAngle } from '../shared/mathx.js';
import { AircraftModel } from '../client/src/aircraft/AircraftModel.js';

// Network intent normalization must preserve the selected assistance mode.
const normalized = inputFromMessage({
  pitch: 4, roll: -4, yaw: 0.25, throttle: 99,
  afterburner: true, airbrake: true, fire: true, assist: 'advanced',
});
assert.equal(normalized.pitch, 1);
assert.equal(normalized.roll, -1);
assert.equal(normalized.throttle, 1);
assert.equal(normalized.assist, 'advanced');
assert.equal(inputFromMessage({ assist: 'not-a-mode' }).assist, 'assisted');
const predicted = makeState();
step(predicted, normalized, DT, AIRCRAFT.FALCON);
assert.equal(predicted.assist, 'advanced', 'replayed intent must retain assistance');

// Interpolation must include the new telemetry and must not reference undefined
// snapshot variables (a browser-only regression that syntax checks cannot find).
const a = makeState();
a.p = { x: 0, y: 100, z: 0 };
a.v = { x: 0, y: 0, z: 100 };
a.q = qFromAxisAngle({ x: 0, y: 1, z: 0 }, 0);
a.throttle = 0.2; a.alpha = 0.1; a.gForce = 1; a.stall = 0; a.mach = 0.3;
a.angularVelocity = { x: 0.1, y: 0, z: 0 };
a.control = { pitch: 0.2, roll: 0, yaw: 0 };
const b = makeState();
b.p = { x: 20, y: 140, z: 40 };
b.v = { x: 10, y: 5, z: 120 };
b.q = qFromAxisAngle({ x: 0, y: 1, z: 0 }, 0.4);
b.throttle = 0.8; b.alpha = 0.3; b.gForce = 3; b.stall = 0.4; b.mach = 0.5;
b.angularVelocity = { x: 0.3, y: 0.2, z: 0 };
b.control = { pitch: 0.8, roll: 0.4, yaw: 0.2 };
b.ci = { pitch: 0.8, roll: 0.4, yaw: 0.2, assist: 'advanced' };
const halfway = interpolateState(a, b, 0.5);
assert.deepEqual(halfway.p, { x: 10, y: 120, z: 20 });
assert.equal(halfway.throttle, 0.5);
assert.equal(halfway.stall, 0.2);
assert.equal(halfway.mach, 0.4);
assert.equal(halfway.angularVelocity.x, 0.2);
assert.equal(halfway.control.pitch, 0.5);
assert.equal(halfway.ci.assist, 'advanced');
const copied = cloneState(b);
copied.angularVelocity.x = 99;
assert.notEqual(copied.angularVelocity.x, b.angularVelocity.x, 'snapshot nesting must be cloned');
assert.doesNotThrow(() => interpolateState(a, b, Number.NaN));

// Preferences survive a browser-storage round trip and malformed data falls
// back to safe render-only defaults.
const values = new Map();
const storage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
};
saveGraphicsPreference(storage, 'custom', { ...CUSTOM_DEFAULTS, pixelRatio: 1.75, terrainRadius: 3 });
const loaded = loadGraphicsPreference(storage);
assert.equal(loaded.preset, 'custom');
assert.equal(loaded.custom.pixelRatio, 1.75);
assert.equal(loaded.custom.terrainRadius, 3);
values.set('skyfront.graphics', '{bad json');
assert.equal(loadGraphicsPreference(storage).preset, 'high');
assert.equal(getGraphicsSettings('custom', { waterSegments: 999 }).waterSegments, 64);

// Model visibility and camera groups are deterministic even without a WebGL
// context; destroyed aircraft must not remain as frozen falling meshes.
const model = new AircraftModel('FALCON');
const visualState = { ...makeState(), p: { x: 0, y: 1000, z: 0 }, v: { x: 0, y: 0, z: 100 }, status: 'alive' };
model.setState(visualState, {}, DT);
assert.equal(model.group.visible, true);
model.setCameraMode('cockpit');
assert.equal(model.exterior.visible, false);
assert.equal(model.cockpit.visible, true);
model.setState({ ...visualState, status: 'dead' }, {}, DT);
assert.equal(model.group.visible, false);
model.dispose();

// Shared constants must also evaluate in a browser, where Node's process
// global is absent. Use a separate module instance to exercise that path.
const nodeProcess = Object.getOwnPropertyDescriptor(globalThis, 'process');
Object.defineProperty(globalThis, 'process', { value: undefined, configurable: true, writable: true });
try {
  const browserConstants = await import('../shared/constants.js?browser-test');
  assert.equal(browserConstants.NET.latencyMs, 0);
  assert.equal(browserConstants.NET.jitterMs, 0);
  assert.equal(browserConstants.NET.lossPct, 0);
} finally {
  Object.defineProperty(globalThis, 'process', nodeProcess);
}

console.log('✓ client intent replay, telemetry interpolation, graphics preferences, and model state');
