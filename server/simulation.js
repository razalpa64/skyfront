// server/simulation.js
// Authoritative world simulation. Owns ALL flight state and combat outcomes.
// Clients never set position/health/score here -- they only supply intent.

import { AIRCRAFT, WORLD, BULLET, DT } from '../shared/constants.js';
import { makeState, step } from '../shared/flightmodel.js';
import { heightAt } from '../shared/terrain.js';
import { qFromAxisAngle, qNorm, qRotate, vnorm, vsub, vlen, vscale, vdot } from '../shared/mathx.js';

const CLASS_KEYS = Object.keys(AIRCRAFT);
const ASSISTS = new Set(['arcade', 'assisted', 'advanced']);

function spawnPoints() {
  const A = WORLD.spawnAltitude;
  return [
    { p: { x: 0, y: A, z: 1500 }, to: { x: 0, y: 0, z: 0 } },
    { p: { x: 1500, y: A, z: -900 }, to: { x: 0, y: 0, z: 0 } },
    { p: { x: -1400, y: A, z: -1100 }, to: { x: 0, y: 0, z: 0 } },
    { p: { x: 900, y: A, z: 1700 }, to: { x: 0, y: 0, z: 0 } },
    { p: { x: -1700, y: A, z: 600 }, to: { x: 0, y: 0, z: 0 } },
    { p: { x: 400, y: A, z: -1900 }, to: { x: 0, y: 0, z: 0 } },
  ];
}

// Quaternion that points body-forward (+Z) toward `to` from `from`.
function facingQuat(from, to) {
  const f = vnorm(vsub(to, from));
  const zAxis = { x: 0, y: 0, z: 1 };
  let axis = {
    x: zAxis.y * f.z - zAxis.z * f.y,
    y: zAxis.z * f.x - zAxis.x * f.z,
    z: zAxis.x * f.y - zAxis.y * f.x,
  };
  const al = vlen(axis);
  const dot = Math.max(-1, Math.min(1, vdot(zAxis, f)));
  if (al < 1e-4) {
    return dot < 0 ? qFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.PI) : { x: 0, y: 0, z: 0, w: 1 };
  }
  axis = vscale(axis, 1 / al);
  const angle = Math.acos(dot);
  return qNorm(qFromAxisAngle(axis, angle));
}

function copyVector(v) { return { x: v.x, y: v.y, z: v.z }; }
function copyQuat(q) { return { x: q.x, y: q.y, z: q.z, w: q.w }; }
function copyControl(c) { return { pitch: c?.pitch || 0, roll: c?.roll || 0, yaw: c?.yaw || 0 }; }

export class Simulation {
  constructor() {
    this.players = new Map();
    this.projectiles = [];
    this.time = 0;
    this.nextId = 1;
    this.nextProjId = 1;
    this.events = [];
    this.spawns = spawnPoints();
    this.spawnCursor = 0;
  }

  _newPlayerState(spawn) {
    const st = makeState();
    st.p = { ...spawn.p };
    st.q = facingQuat(spawn.p, { x: spawn.to.x, y: spawn.p.y, z: spawn.to.z });
    const f = qRotate(st.q, { x: 0, y: 0, z: 1 });
    st.v = vscale(vnorm(f), WORLD.spawnSpeed);
    return st;
  }

  addPlayer(name, requestedClass) {
    const id = this.nextId++;
    const klass = CLASS_KEYS.includes(requestedClass) ? requestedClass : CLASS_KEYS[(id - 1) % CLASS_KEYS.length];
    const stats = AIRCRAFT[klass];
    const spawn = this.spawns[this.spawnCursor % this.spawns.length];
    this.spawnCursor++;
    const state = this._newPlayerState(spawn);
    state.health = stats.health;
    const player = {
      id,
      name: String(name || `Pilot-${id}`).slice(0, 16),
      token: Math.random().toString(36).slice(2) + id,
      klass,
      stats,
      state,
      input: { pitch: 0, roll: 0, yaw: 0, throttle: 0.7, afterburner: false, airbrake: false, fire: false, assist: 'assisted' },
      lastSeq: 0,
      appliedSeq: 0,
      fireCd: 0,
      respawnAt: 0,
      kills: 0,
      deaths: 0,
      connected: true,
      disconnectedAt: 0,
    };
    this.players.set(id, player);
    return player;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (p) { p.connected = false; p.disconnectedAt = this.time; }
  }

  resumePlayer(token, name) {
    for (const p of this.players.values()) {
      if (p.token === token && !p.connected) {
        p.connected = true;
        p.disconnectedAt = 0;
        p.lastSeq = 0;
        p.appliedSeq = 0;
        if (name) p.name = String(name).slice(0, 16);
        return p;
      }
    }
    return null;
  }

  applyInput(id, msg) {
    const p = this.players.get(id);
    if (!p) return;
    const seq = Number.isFinite(msg.seq) ? Math.max(0, Math.floor(msg.seq)) : null;
    if (seq != null && seq < p.lastSeq) return;
    // Only intent is accepted. Any client-authored p/q/v/health/score fields are ignored.
    p.input.pitch = clampNum(msg.pitch, -1, 1);
    p.input.roll = clampNum(msg.roll, -1, 1);
    p.input.yaw = clampNum(msg.yaw, -1, 1);
    p.input.throttle = clampNum(msg.throttle, 0, 1);
    p.input.afterburner = !!msg.afterburner;
    p.input.airbrake = !!msg.airbrake;
    p.input.fire = !!msg.fire;
    p.input.assist = ASSISTS.has(msg.assist) ? msg.assist : 'assisted';
    if (seq != null) p.lastSeq = seq;
  }

  step(dt = DT) {
    this.time += dt;
    for (const [id, p] of this.players) {
      if (!p.connected && this.time - p.disconnectedAt > 15) this.players.delete(id);
    }

    for (const p of this.players.values()) {
      if (!p.connected) continue;
      const st = p.state;
      if (st.status === 'alive') {
        p.appliedSeq = p.lastSeq;
        step(st, p.input, dt, p.stats);
        p.fireCd -= dt;
        if (p.input.fire && p.fireCd <= 0) {
          p.fireCd = BULLET.cooldown;
          this._spawnBullet(p);
        }
        const ground = heightAt(st.p.x, st.p.z) + 6;
        const outside = Math.abs(st.p.x) > WORLD.halfSize || Math.abs(st.p.z) > WORLD.halfSize;
        if (st.p.y < ground || outside) this._destroy(p, null, outside ? 'boundary' : 'crash');
      } else {
        step(st, p.input, dt, p.stats);
        if (this.time >= p.respawnAt) this._respawn(p);
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const previous = copyVector(pr.p);
      pr.p.x += pr.v.x * dt; pr.p.y += pr.v.y * dt; pr.p.z += pr.v.z * dt;
      pr.life -= dt; pr.arm -= dt;
      const segment = { x: pr.p.x - previous.x, y: pr.p.y - previous.y, z: pr.p.z - previous.z };
      const segmentLengthSq = segment.x * segment.x + segment.y * segment.y + segment.z * segment.z;
      let consumed = pr.life <= 0;
      if (!consumed) {
        for (const p of this.players.values()) {
          if (!p.connected || p.state.status !== 'alive' || pr.owner === p.id) continue;
          // Swept segment-sphere test prevents tunnelling at muzzle velocity.
          const toCenter = { x: p.state.p.x - previous.x, y: p.state.p.y - previous.y, z: p.state.p.z - previous.z };
          const t = segmentLengthSq > 1e-9
            ? Math.max(0, Math.min(1, (toCenter.x * segment.x + toCenter.y * segment.y + toCenter.z * segment.z) / segmentLengthSq))
            : 0;
          const closest = { x: previous.x + segment.x * t, y: previous.y + segment.y * t, z: previous.z + segment.z * t };
          const dx = closest.x - p.state.p.x, dy = closest.y - p.state.p.y, dz = closest.z - p.state.p.z;
          const rr = p.stats.radius + BULLET.radius;
          if (dx * dx + dy * dy + dz * dz <= rr * rr) {
            p.state.health -= BULLET.damage;
            this.events.push({ type: 'hit', target: p.id, attacker: pr.owner, x: closest.x, y: closest.y, z: closest.z, dmg: BULLET.damage });
            if (p.state.health <= 0) this._destroy(p, this.players.get(pr.owner) || null, 'kill');
            consumed = true;
            break;
          }
        }
      }
      if (!consumed && pr.p.y < heightAt(pr.p.x, pr.p.z)) consumed = true;
      if (consumed) this.projectiles.splice(i, 1);
    }
  }

  _spawnBullet(p) {
    const st = p.state;
    const fwd = qRotate(st.q, { x: 0, y: 0, z: 1 });
    const muzzle = { x: st.p.x + fwd.x * 9, y: st.p.y + fwd.y * 9, z: st.p.z + fwd.z * 9 };
    this.projectiles.push({
      id: this.nextProjId++, owner: p.id, p: muzzle,
      v: { x: st.v.x + fwd.x * BULLET.muzzleSpeed, y: st.v.y + fwd.y * BULLET.muzzleSpeed, z: st.v.z + fwd.z * BULLET.muzzleSpeed },
      life: BULLET.life, arm: BULLET.armTime,
    });
  }

  _destroy(p, attacker, kind) {
    if (p.state.status !== 'alive') return;
    p.state.status = 'dead';
    p.state.health = 0;
    p.deaths++;
    if (attacker && attacker !== p) attacker.kills++;
    this.events.push({ type: 'explosion', x: p.state.p.x, y: p.state.p.y, z: p.state.p.z, big: true });
    this.events.push({ type: 'kill', victim: p.id, attacker: attacker ? attacker.id : null, x: p.state.p.x, y: p.state.p.y, z: p.state.p.z, kind });
    p.respawnAt = this.time + WORLD.respawnDelay;
  }

  requestRespawn(id) {
    const p = this.players.get(id);
    if (!p || !p.connected || p.state.status !== 'dead') return false;
    p.respawnAt = this.time;
    return true;
  }

  _respawn(p) {
    const spawn = this.spawns[this.spawnCursor % this.spawns.length];
    this.spawnCursor++;
    p.state = this._newPlayerState(spawn);
    p.state.health = p.stats.health;
    p.fireCd = 0;
    this.events.push({ type: 'respawn', id: p.id });
  }

  getSnapshot(recipientId) {
    const players = [];
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      players.push({
        id: p.id, name: p.name, klass: p.klass,
        status: p.state.status, health: Math.max(0, Math.round(p.state.health)),
        kills: p.kills, deaths: p.deaths,
        p: copyVector(p.state.p), q: copyQuat(p.state.q), v: copyVector(p.state.v),
        throttle: p.state.throttle, afterburner: p.state.afterburner,
        alpha: p.state.alpha || 0, sideslip: p.state.sideslip || 0,
        mach: p.state.mach || 0, stall: p.state.stall || 0,
        gForce: p.state.gForce || 1, controlAuthority: p.state.controlAuthority || 0,
        assist: p.input.assist || 'assisted',
        angularVelocity: copyVector(p.state.angularVelocity || { x: 0, y: 0, z: 0 }),
        control: copyControl(p.state.control),
        respawnIn: Math.max(0, p.respawnAt - this.time),
        ci: { pitch: p.input.pitch, roll: p.input.roll, yaw: p.input.yaw, assist: p.input.assist },
      });
    }
    const projectiles = this.projectiles.map((pr) => ({ id: pr.id, p: copyVector(pr.p), v: copyVector(pr.v) }));
    return {
      t: this.time,
      youSeq: recipientId != null ? (this.players.get(recipientId)?.appliedSeq || 0) : 0,
      players, projectiles, events: this.events.slice(),
    };
  }

  drainEvents() { this.events.length = 0; }
}

function clampNum(x, lo, hi) {
  x = Number(x);
  if (!Number.isFinite(x)) return lo;
  return x < lo ? lo : x > hi ? hi : x;
}
