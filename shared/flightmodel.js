// shared/flightmodel.js
// Deterministic, engine-agnostic flight dynamics shared by the authoritative
// server and the client prediction loop. No Three.js or browser APIs here.
//
// Body convention: forward +Z, up +Y, right +X. Positive pitch input pulls
// the nose up; positive roll input rolls left; positive yaw input yaws right.

import { PHYS } from './constants.js';
import {
  vsub, vscale, vdot, vlen, basisFromQuat,
  qMul, qFromAxisAngle, qNorm, clamp,
} from './mathx.js';

const ASSISTS = new Set(['arcade', 'assisted', 'advanced']);

function dynamics(s) {
  if (!s.angularVelocity) s.angularVelocity = { x: 0, y: 0, z: 0 };
  if (!s.control) s.control = { pitch: 0, roll: 0, yaw: 0 };
  if (!Number.isFinite(s.stall)) s.stall = 0;
}

export function makeState() {
  return {
    p: { x: 0, y: 0, z: 0 },
    v: { x: 0, y: 0, z: 0 },
    q: { x: 0, y: 0, z: 0, w: 1 },
    throttle: 0.7,
    afterburner: false,
    health: 100,
    status: 'alive',
    alpha: 0,
    sideslip: 0,
    mach: 0,
    stall: 0,
    gForce: 1,
    controlAuthority: 0,
    assist: 'assisted',
    // Body angular rates (rad/s) and smoothed control-surface demand.
    angularVelocity: { x: 0, y: 0, z: 0 },
    control: { pitch: 0, roll: 0, yaw: 0 },
  };
}

export function step(s, input, dt, stats) {
  if (s.status === 'dead') {
    // A destroyed airframe follows a simple ballistic wreck until respawn.
    s.v.y -= PHYS.g * dt;
    s.p.x += s.v.x * dt; s.p.y += s.v.y * dt; s.p.z += s.v.z * dt;
    return s;
  }
  if (!Number.isFinite(dt) || dt <= 0) return s;
  dynamics(s);

  const assist = ASSISTS.has(input.assist) ? input.assist : (ASSISTS.has(s.assist) ? s.assist : 'assisted');
  s.assist = assist;

  // Engine spool is deliberately slower than the pilot's throttle lever.
  const tTarget = clamp(Number(input.throttle) || 0, 0, 1);
  s.throttle += clamp(tTarget - s.throttle, -dt * 1.45, dt * 1.45);
  const ab = !!input.afterburner && s.throttle > 0.9;
  s.afterburner = ab;

  // Smooth the pilot's digital/analog demand before it becomes a body rate.
  // This gives keyboard players a readable control feel without making the
  // server trust any client-authored orientation or velocity.
  const controlResponse = 1 - Math.exp(-dt * (assist === 'arcade' ? 12 : 8));
  for (const axis of ['pitch', 'roll', 'yaw']) {
    const target = clamp(Number(input[axis]) || 0, -1, 1);
    s.control[axis] += (target - s.control[axis]) * controlResponse;
  }

  const speedBefore = vlen(s.v);
  const rhoBefore = PHYS.rho0 * Math.exp(-Math.max(0, s.p.y) / PHYS.altitudeScale);
  const dynamicRatio = clamp((rhoBefore * speedBefore * speedBefore) / (PHYS.rho0 * stats.refSpeed * stats.refSpeed), 0, 1.5);
  const stallBefore = clamp(s.stall || 0, 0, 1);
  const assistAuthority = assist === 'arcade' ? 1.12 : assist === 'advanced' ? 0.9 : 1;
  const authority = clamp(0.1 + dynamicRatio * 0.95, 0.1, 1.15)
    * (1 - stallBefore * (assist === 'arcade' ? 0.35 : 0.65)) * assistAuthority;
  s.controlAuthority = authority;

  // Body-rate targets. Pitch is inverted around +X so positive input pulls up.
  const targetRates = {
    x: -s.control.pitch * stats.turnPitch * authority,
    y: s.control.yaw * stats.turnYaw * authority * clamp(speedBefore / stats.refSpeed, 0.25, 1),
    z: s.control.roll * stats.turnRoll * authority,
  };
  const angularResponse = 1 - Math.exp(-dt * (assist === 'advanced' ? 5.5 : 7.5));
  for (const axis of ['x', 'y', 'z']) {
    s.angularVelocity[axis] += (targetRates[axis] - s.angularVelocity[axis]) * angularResponse;
  }

  // Integrate a single body-rate rotation rather than snapping attitude.
  const rate = vlen(s.angularVelocity);
  if (rate > 1e-7) {
    const axis = vscale(s.angularVelocity, 1 / rate);
    const dq = qFromAxisAngle(axis, rate * dt);
    s.q = qNorm(qMul(s.q, dq));
  }

  const basis = basisFromQuat(s.q);
  const f = basis.f, u = basis.u, r = basis.r;
  const speed = vlen(s.v);
  const vhat = speed > 1e-5 ? vscale(s.v, 1 / speed) : { x: 0, y: 0, z: 0 };
  const rho = PHYS.rho0 * Math.exp(-Math.max(0, s.p.y) / PHYS.altitudeScale);

  const vbody = {
    x: vdot(s.v, r),
    y: vdot(s.v, u),
    z: vdot(s.v, f),
  };
  const alpha = speed > 1 ? Math.atan2(-vbody.y, Math.max(1, vbody.z)) : 0;
  const beta = speed > 1 ? Math.atan2(vbody.x, Math.max(1, Math.abs(vbody.z))) : 0;
  const stallThreshold = stats.alphaStall;
  const stallTarget = clamp((Math.abs(alpha) - stallThreshold) / Math.max(0.05, stallThreshold * 1.4), 0, 1);
  s.stall += (stallTarget - s.stall) * (1 - Math.exp(-dt * 5));

  // Lift rises with AoA, then loses authority past the stall angle.
  let Cl = (stats.ClTrim || 0) + stats.ClAlpha * alpha;
  if (Math.abs(alpha) > stallThreshold) {
    const over = Math.abs(alpha) - stallThreshold;
    const ClMax = Math.abs(stats.ClTrim || 0) + stats.ClAlpha * stallThreshold;
    Cl = Math.sign(alpha || 1) * ClMax * Math.max(0.35, 1 - over * 1.8);
  }
  const airbrake = !!input.airbrake;
  const Cd = stats.Cd0 + stats.inducedK * Cl * Cl + s.stall * 0.075 + (airbrake ? 0.55 : 0);
  const qdyn = 0.5 * rho * speed * speed;
  const area = stats.wingArea;

  // Thrust loses a little effectiveness with altitude; afterburner remains a
  // meaningful energy choice rather than a permanent speed boost.
  const densityLapse = clamp(rho / PHYS.rho0, 0.55, 1);
  const thrustMag = s.throttle * (ab ? stats.abThrust : stats.milThrust) * (0.78 + 0.22 * densityLapse);
  let fx = f.x * thrustMag, fy = f.y * thrustMag, fz = f.z * thrustMag;

  const dragMag = qdyn * Cd * area;
  fx -= vhat.x * dragMag; fy -= vhat.y * dragMag; fz -= vhat.z * dragMag;

  // Lift is perpendicular to the flight path in the body up/velocity plane.
  let liftUp = vsub(u, vscale(vhat, vdot(u, vhat)));
  const liftLength = vlen(liftUp);
  liftUp = liftLength > 1e-5 ? vscale(liftUp, 1 / liftLength) : u;
  const liftMag = qdyn * Cl * area;
  fx += liftUp.x * liftMag; fy += liftUp.y * liftMag; fz += liftUp.z * liftMag;
  fy -= PHYS.g * stats.mass;

  const ax = fx / stats.mass, ay = fy / stats.mass, az = fz / stats.mass;
  s.v.x += ax * dt; s.v.y += ay * dt; s.v.z += az * dt;

  // Aerodynamic grip aligns the flight path with the nose. Advanced flight
  // retains more sideslip and stall behavior; arcade mode is more forgiving.
  const gripRate = assist === 'arcade' ? 5.2 : assist === 'advanced' ? 1.25 : 3.0;
  const grip = clamp(speed / 180, 0, 1) * dt * gripRate;
  const afterBody = {
    x: vdot(s.v, r),
    y: vdot(s.v, u),
    z: vdot(s.v, f),
  };
  afterBody.x *= 1 - Math.min(0.85, grip * 1.25);
  afterBody.y *= 1 - Math.min(0.55, grip * 0.42);
  s.v = {
    x: r.x * afterBody.x + u.x * afterBody.y + f.x * afterBody.z,
    y: r.y * afterBody.x + u.y * afterBody.y + f.y * afterBody.z,
    z: r.z * afterBody.x + u.z * afterBody.y + f.z * afterBody.z,
  };

  const sp = vlen(s.v);
  if (sp > stats.maxSpeed) s.v = vscale(s.v, stats.maxSpeed / sp);
  s.p.x += s.v.x * dt; s.p.y += s.v.y * dt; s.p.z += s.v.z * dt;

  // Specific force excludes gravity, matching the pilot's felt load factor.
  s.alpha = alpha;
  s.sideslip = beta;
  s.mach = sp / 340.3;
  s.gForce = Math.sqrt(ax * ax + (ay + PHYS.g) * (ay + PHYS.g) + az * az) / PHYS.g;
  return s;
}
