// shared/flightmodel.js
// THE flight model. Runs identically on the server (authoritative truth) and
// the client (prediction). Pure math, no globals, no randomness inside step().
//
// State:  { p:{x,y,z}, v:{x,y,z}, q:{x,y,z,w}, throttle, afterburner, health, status }
// Input:  { pitch, roll, yaw, throttle(0..1), afterburner, airbrake, fire }
//
// Model: orientation is driven directly by control inputs (stable, predictable).
// Velocity evolves from thrust/drag/lift/gravity forces; a body-frame sideslip
// damper removes skid so the jet "tracks its nose" without killing gravity/stall.

import { PHYS } from './constants.js';
import {
  vadd, vsub, vscale, vdot, vlen, vnorm, basisFromQuat,
  qMul, qFromAxisAngle, qNorm, clamp,
} from './mathx.js';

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
    gForce: 1,
  };
}

export function step(s, input, dt, stats) {
  if (s.status === 'dead') {
    // Tumbling wreck: gravity only.
    s.v.y -= PHYS.g * dt;
    s.p.x += s.v.x * dt; s.p.y += s.v.y * dt; s.p.z += s.v.z * dt;
    return s;
  }

  // Throttle responds smoothly toward the pilot's target.
  const tTarget = clamp(input.throttle, 0, 1);
  s.throttle += clamp(tTarget - s.throttle, -dt * 1.6, dt * 1.6);
  const ab = !!input.afterburner && s.throttle > 0.9;
  s.afterburner = ab;
  const thrustMag = s.throttle * (ab ? stats.abThrust : stats.milThrust);

  const basis = basisFromQuat(s.q);
  const f = basis.f, u = basis.u, r = basis.r;

  const speed = vlen(s.v);
  const vhat = speed > 1e-4 ? vscale(s.v, 1 / speed) : { x: 0, y: 0, z: 0 };

  const alt = Math.max(0, s.p.y);
  const rho = PHYS.rho0 * Math.exp(-alt / PHYS.altitudeScale);

  // Angle of attack (in the forward-up plane).
  let alpha = 0;
  if (speed > 1) {
    const vF = vdot(s.v, f);
    const vU = vdot(s.v, u);
    alpha = Math.atan2(-vU, Math.max(1e-3, vF));
  }

  // Lift coefficient with a smooth stall falloff.
  let Cl = stats.ClAlpha * alpha;
  const aStall = stats.alphaStall;
  if (Math.abs(alpha) > aStall) {
    const over = Math.abs(alpha) - aStall;
    const ClMax = stats.ClAlpha * aStall;
    const falloff = Math.max(0.45, 1 - over * 1.6);
    Cl = Math.sign(alpha) * ClMax * falloff;
  }
  const Cd = stats.Cd0 + stats.inducedK * Cl * Cl;
  const qdyn = 0.5 * rho * speed * speed;
  const area = stats.wingArea;

  // Force accumulation (world frame).
  let fx = 0, fy = 0, fz = 0;
  // Thrust along forward.
  fx += f.x * thrustMag; fy += f.y * thrustMag; fz += f.z * thrustMag;
  // Drag (opposes velocity).
  const dragMag = qdyn * Cd * area + (input.airbrake ? qdyn * 0.6 * area : 0);
  fx -= vhat.x * dragMag; fy -= vhat.y * dragMag; fz -= vhat.z * dragMag;
  // Lift perpendicular to velocity, in the v/u plane.
  let lu = vsub(u, vscale(vhat, vdot(u, vhat)));
  const ll = vlen(lu);
  lu = ll > 1e-4 ? vscale(lu, 1 / ll) : { x: 0, y: 1, z: 0 };
  const liftMag = qdyn * Cl * area;
  fx += lu.x * liftMag; fy += lu.y * liftMag; fz += lu.z * liftMag;
  // Gravity.
  fy -= PHYS.g * stats.mass;

  const ax = fx / stats.mass, ay = fy / stats.mass, az = fz / stats.mass;
  s.alpha = alpha;
  // Specific force felt by the pilot, excluding gravity.
  s.gForce = Math.sqrt(ax * ax + (ay + PHYS.g) * (ay + PHYS.g) + az * az) / PHYS.g;
  s.v.x += ax * dt; s.v.y += ay * dt; s.v.z += az * dt;

  // Body-frame sideslip damping (no skidding).
  const vbody = {
    x: vdot(s.v, r),
    y: vdot(s.v, u),
    z: vdot(s.v, f),
  };
  // Velocity alignment / grip from FLIGHT_PHYSICS_DESIGN §2.9. Damping
  // body lateral axes steers the flight path toward the nose without removing
  // gravity, lift, drag, or the low-speed stall feeling.
  const grip = clamp(speed / 160, 0, 1.2) * dt * 3.2;
  vbody.x *= 1 - Math.min(0.9, grip * 1.5);
  vbody.y *= 1 - grip;
  s.v = {
    x: r.x * vbody.x + u.x * vbody.y + f.x * vbody.z,
    y: r.y * vbody.x + u.y * vbody.y + f.y * vbody.z,
    z: r.z * vbody.x + u.z * vbody.y + f.z * vbody.z,
  };

  // Speed clamp.
  const sp = vlen(s.v);
  if (sp > stats.maxSpeed) s.v = vscale(s.v, stats.maxSpeed / sp);

  // Integrate position.
  s.p.x += s.v.x * dt; s.p.y += s.v.y * dt; s.p.z += s.v.z * dt;

  // Attitude update from control inputs (body-rate, stable).
  const authority = clamp(speed / stats.refSpeed, 0.15, 1.0) * (ab ? 1.05 : 1.0);
  const pitchRate = input.pitch * stats.turnPitch * authority;
  const rollRate = input.roll * stats.turnRoll * authority;
  const yawRate = input.yaw * stats.turnYaw * authority;
  const dq = qMul(
    qMul(
      qFromAxisAngle({ x: 1, y: 0, z: 0 }, pitchRate * dt),
      qFromAxisAngle({ x: 0, y: 1, z: 0 }, yawRate * dt)
    ),
    qFromAxisAngle({ x: 0, y: 0, z: 1 }, rollRate * dt)
  );
  s.q = qNorm(qMul(s.q, dq));

  return s;
}
