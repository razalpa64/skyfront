// Pure client-state helpers. Kept separate from the DOM/game loop so network
// normalization and interpolation can be regression-tested in Node.
import { clamp, qSlerp } from '../../../shared/mathx.js';

export const ASSIST_MODES = new Set(['arcade', 'assisted', 'advanced']);

export function cloneState(s) {
  if (!s) return null;
  return {
    ...s,
    p: { ...s.p }, v: { ...s.v }, q: { ...s.q },
    angularVelocity: s.angularVelocity ? { ...s.angularVelocity } : { x: 0, y: 0, z: 0 },
    control: s.control ? { ...s.control } : { pitch: 0, roll: 0, yaw: 0 },
    ci: s.ci ? { ...s.ci } : undefined,
  };
}

// Only intent is retained in the prediction queue. In particular, do not let
// an older/missing assistance field silently overwrite the selected mode.
export function inputFromMessage(msg) {
  return {
    pitch: clamp(Number(msg.pitch) || 0, -1, 1),
    roll: clamp(Number(msg.roll) || 0, -1, 1),
    yaw: clamp(Number(msg.yaw) || 0, -1, 1),
    throttle: clamp(Number(msg.throttle) || 0, 0, 1),
    afterburner: !!msg.afterburner,
    airbrake: !!msg.airbrake,
    fire: !!msg.fire,
    assist: ASSIST_MODES.has(msg.assist) ? msg.assist : 'assisted',
  };
}

function mix(a, b, t, fallback = 0) {
  const av = Number.isFinite(a) ? a : fallback;
  const bv = Number.isFinite(b) ? b : fallback;
  return av + (bv - av) * t;
}

function mixVector(a, b, t) {
  const av = a || { x: 0, y: 0, z: 0 };
  const bv = b || av;
  return {
    x: mix(av.x, bv.x, t),
    y: mix(av.y, bv.y, t),
    z: mix(av.z, bv.z, t),
  };
}

// Interpolate render-only state between two authoritative snapshots. Health,
// status, score and identity remain snapshot values rather than being invented.
export function interpolateState(a, b, t) {
  if (!a) return cloneState(b);
  if (!b) return cloneState(a);
  const amount = clamp(Number.isFinite(t) ? t : 0, 0, 1);
  const out = cloneState(b);
  out.p = mixVector(a.p, b.p, amount);
  out.v = mixVector(a.v, b.v, amount);
  out.q = qSlerp(a.q, b.q, amount);
  out.throttle = mix(a.throttle, b.throttle, amount);
  out.alpha = mix(a.alpha, b.alpha, amount);
  out.sideslip = mix(a.sideslip, b.sideslip, amount);
  out.gForce = mix(a.gForce, b.gForce, amount, 1);
  out.stall = mix(a.stall, b.stall, amount);
  out.mach = mix(a.mach, b.mach, amount);
  out.angularVelocity = mixVector(a.angularVelocity, b.angularVelocity, amount);
  out.control = {
    pitch: mix(a.control?.pitch, b.control?.pitch, amount),
    roll: mix(a.control?.roll, b.control?.roll, amount),
    yaw: mix(a.control?.yaw, b.control?.yaw, amount),
  };
  if (a.ci || b.ci) {
    const ac = a.ci || {}, bc = b.ci || {};
    out.ci = {
      pitch: mix(ac.pitch, bc.pitch, amount),
      roll: mix(ac.roll, bc.roll, amount),
      yaw: mix(ac.yaw, bc.yaw, amount),
      assist: bc.assist || ac.assist || out.assist || 'assisted',
    };
  }
  return out;
}
