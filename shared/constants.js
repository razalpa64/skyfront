// shared/constants.js
// Central tunables. Server and client import the same values.

export const TICK_RATE = 60;          // authoritative simulation rate
export const DT = 1 / TICK_RATE;
export const SNAPSHOT_HZ = 20;        // server -> client state rate
export const INPUT_HZ = 30;           // client -> server input rate
export const INTERP_DELAY_MS = 100;   // remote-entity render delay

export const PHYS = {
  g: 9.81,
  rho0: 1.225,            // sea-level air density kg/m^3
  altitudeScale: 8500,    // density scale height
  speedOfSound: 340.3,     // approximate sea-level speed of sound m/s
};

export const WORLD = {
  halfSize: 22000,        // arena half-extent (m)
  groundY: 0,
  spawnAltitude: 1400,
  spawnSpeed: 170,
  respawnDelay: 3.0,
};

// Aircraft classes. Distinct curves so they never handle identically.
export const AIRCRAFT = {
  FALCON: {
    key: 'FALCON',
    name: 'SF-16 Falcon',
    klass: 'Multirole',
    mass: 12000,
    wingArea: 28,
    milThrust: 78000,
    abThrust: 132000,
    ClAlpha: 5.0,
    ClTrim: 0.24,
    alphaStall: 0.26,
    Cd0: 0.020,
    inducedK: 0.115,
    waveDrag: 0.16,
    maxG: 9,
    maxSpeed: 620,
    turnPitch: 1.15,
    turnRoll: 3.0,
    turnYaw: 0.6,
    refSpeed: 120,
    radius: 8,
    health: 100,
  },
  PHANTOM: {
    key: 'PHANTOM',
    name: 'SF-15 Phantom',
    klass: 'Heavy Air-Superiority',
    mass: 18000,
    wingArea: 56,
    milThrust: 2 * 79000,
    abThrust: 2 * 130000,
    ClAlpha: 4.6,
    ClTrim: 0.22,
    alphaStall: 0.24,
    Cd0: 0.022,
    inducedK: 0.10,
    waveDrag: 0.19,
    maxG: 8,
    maxSpeed: 680,
    turnPitch: 0.95,
    turnRoll: 2.5,
    turnYaw: 0.5,
    refSpeed: 130,
    radius: 9,
    health: 140,
  },
  WRAITH: {
    key: 'WRAITH',
    name: 'SF-X Wraith',
    klass: 'Stealth',
    mass: 22000,
    wingArea: 48,
    milThrust: 2 * 87000,
    abThrust: 2 * 145000,
    ClAlpha: 4.2,
    ClTrim: 0.20,
    alphaStall: 0.22,
    Cd0: 0.018,
    inducedK: 0.095,
    waveDrag: 0.14,
    maxG: 7.5,
    maxSpeed: 720,
    turnPitch: 1.05,
    turnRoll: 2.3,
    turnYaw: 0.45,
    refSpeed: 140,
    radius: 9,
    health: 120,
  },
};

export const BULLET = {
  muzzleSpeed: 1050,   // m/s relative to aircraft
  damage: 7,
  life: 4.0,          // s
  radius: 1.2,
  cooldown: 0.07,     // s between shots (~14/s)
  armTime: 0.06,      // s before it can hit its owner
};

// This module is shared by Node and browser clients. Node's process global is
// not present in browsers, so keep the server-only overrides optional there.
const serverEnv = globalThis.process?.env || {};

export const NET = {
  defaultPort: 8080,
  // overrides via env: SKY_LATENCY_MS, SKY_JITTER_MS, SKY_LOSS_PCT
  latencyMs: Number(serverEnv.SKY_LATENCY_MS || 0),
  jitterMs: Number(serverEnv.SKY_JITTER_MS || 0),
  lossPct: Number(serverEnv.SKY_LOSS_PCT || 0),
};
