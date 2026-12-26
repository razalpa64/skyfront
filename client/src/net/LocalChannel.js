// Offline solo flight for static deployments where no WebSocket backend exists.
// This is deliberately a separate, clearly labelled mode: it never pretends to
// be an authoritative multiplayer session. The flight model is shared with the
// server, while this small local arena owns only the solo player and tracers.
import { MSG } from '../../../shared/protocol.js';
import { AIRCRAFT, BULLET, DT, SNAPSHOT_HZ, WORLD } from '../../../shared/constants.js';
import { makeState, step } from '../../../shared/flightmodel.js';
import { heightAt } from '../../../shared/terrain.js';
import { qFromAxisAngle, qRotate, vscale } from '../../../shared/mathx.js';

const CLASS_KEYS = Object.keys(AIRCRAFT);
const ASSISTS = new Set(['arcade', 'assisted', 'advanced']);
const copyVector = (v) => ({ x: v.x, y: v.y, z: v.z });
const copyQuat = (q) => ({ x: q.x, y: q.y, z: q.z, w: q.w });
const clamp = (value, min, max) => Math.max(min, Math.min(max, Number.isFinite(Number(value)) ? Number(value) : min));

function spawnState() {
  const state = makeState();
  // Solo starts on a scenic approach to the procedural city district. Network
  // matches keep their existing server-assigned spawn points.
  state.p = { x: 1200, y: WORLD.spawnAltitude, z: 2600 };
  const dx = -1200, dz = 2600;
  const length = Math.hypot(dx, dz);
  const forward = { x: dx / length, y: 0, z: dz / length };
  state.q = qFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.atan2(forward.x, forward.z));
  state.v = vscale(forward, WORLD.spawnSpeed);
  return state;
}

export class LocalChannel {
  constructor(opts = {}) {
    this.mode = 'local';
    this.isLocal = true;
    this.name = opts.name || 'Pilot';
    this.klass = CLASS_KEYS.includes(opts.klass) ? opts.klass : 'FALCON';
    this.onWelcome = opts.onWelcome || (() => {});
    this.onSnapshot = opts.onSnapshot || (() => {});
    this.onStatus = opts.onStatus || (() => {});
    this.onPong = opts.onPong || (() => {});
    this.onInputSent = opts.onInputSent || (() => {});
    this.id = null;
    this.token = null;
    this.latestInput = null;
    this.timer = null;
    this.snapshotTimer = null;
    this.manualClose = false;
    this.lastSnapshotSeq = 0;
    this._reset();
  }

  _reset() {
    this.id = 1;
    this.token = 'solo-flight';
    this.state = spawnState();
    this.state.health = AIRCRAFT[this.klass].health;
    this.input = { pitch: 0, roll: 0, yaw: 0, throttle: 0.7, afterburner: false, airbrake: false, fire: false, assist: 'assisted' };
    this.time = 0;
    this.fireCd = 0;
    this.respawnAt = 0;
    this.kills = 0;
    this.deaths = 0;
    this.projectiles = [];
    this.events = [];
    this.nextProjId = 1;
    this.lastSnapshotSeq = 0;
  }

  connect() {
    if (this.timer) return;
    this.manualClose = false;
    this.onStatus('connecting');
    this.onStatus('connected');
    this.onWelcome({
      type: MSG.WELCOME,
      id: this.id,
      token: this.token,
      name: this.name,
      klass: this.klass,
      you: this._player(),
      world: { mode: 'solo' },
    });
    this.onPong(0);
    // A fixed local tick keeps flight behavior independent of render FPS. The
    // snapshot timer is intentionally lower rate, just like the network path.
    this.timer = setInterval(() => this._tick(DT), 1000 * DT);
    this.snapshotTimer = setInterval(() => this._emitSnapshot(), 1000 / SNAPSHOT_HZ);
    this._emitSnapshot();
  }

  sendInput(input) {
    if (!input) return;
    this.input = {
      pitch: clamp(input.pitch, -1, 1),
      roll: clamp(input.roll, -1, 1),
      yaw: clamp(input.yaw, -1, 1),
      throttle: clamp(input.throttle, 0, 1),
      afterburner: !!input.afterburner,
      airbrake: !!input.airbrake,
      fire: !!input.fire,
      assist: ASSISTS.has(input.assist) ? input.assist : 'assisted',
    };
    this.latestInput = this.input;
  }

  requestRespawn() {
    if (this.state.status !== 'alive') {
      this.respawnAt = this.time;
      return true;
    }
    return false;
  }

  _tick(dt) {
    this.time += dt;
    if (this.state.status === 'alive') {
      step(this.state, this.input, dt, AIRCRAFT[this.klass]);
      this.fireCd -= dt;
      if (this.input.fire && this.fireCd <= 0) {
        this.fireCd = BULLET.cooldown;
        this._spawnBullet();
      }
      const ground = heightAt(this.state.p.x, this.state.p.z) + 6;
      const outside = Math.abs(this.state.p.x) > WORLD.halfSize || Math.abs(this.state.p.z) > WORLD.halfSize;
      if (this.state.p.y < ground || outside) this._destroy(outside ? 'boundary' : 'crash');
    } else {
      step(this.state, this.input, dt, AIRCRAFT[this.klass]);
      if (this.time >= this.respawnAt) this._respawn();
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const projectile = this.projectiles[i];
      projectile.p.x += projectile.v.x * dt;
      projectile.p.y += projectile.v.y * dt;
      projectile.p.z += projectile.v.z * dt;
      projectile.life -= dt;
      if (projectile.life <= 0 || projectile.p.y < heightAt(projectile.p.x, projectile.p.z)) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  _spawnBullet() {
    const forward = qRotate(this.state.q, { x: 0, y: 0, z: 1 });
    const muzzle = {
      x: this.state.p.x + forward.x * 9,
      y: this.state.p.y + forward.y * 9,
      z: this.state.p.z + forward.z * 9,
    };
    this.projectiles.push({
      id: this.nextProjId++, owner: this.id, p: muzzle,
      v: {
        x: this.state.v.x + forward.x * BULLET.muzzleSpeed,
        y: this.state.v.y + forward.y * BULLET.muzzleSpeed,
        z: this.state.v.z + forward.z * BULLET.muzzleSpeed,
      },
      life: BULLET.life,
    });
  }

  _destroy(kind) {
    if (this.state.status !== 'alive') return;
    this.state.status = 'dead';
    this.state.health = 0;
    this.deaths++;
    this.events.push({ type: 'explosion', x: this.state.p.x, y: this.state.p.y, z: this.state.p.z, big: true });
    this.events.push({ type: 'kill', victim: this.id, attacker: null, kind, x: this.state.p.x, y: this.state.p.y, z: this.state.p.z });
    this.respawnAt = this.time + WORLD.respawnDelay;
  }

  _respawn() {
    this.state = spawnState();
    this.state.health = AIRCRAFT[this.klass].health;
    this.fireCd = 0;
    this.respawnAt = 0;
    this.events.push({ type: 'respawn', id: this.id });
  }

  _player() {
    const s = this.state;
    return {
      id: this.id, name: this.name, klass: this.klass,
      status: s.status, health: Math.max(0, Math.round(s.health)),
      kills: this.kills, deaths: this.deaths,
      p: copyVector(s.p), q: copyQuat(s.q), v: copyVector(s.v),
      throttle: s.throttle, afterburner: s.afterburner,
      alpha: s.alpha || 0, sideslip: s.sideslip || 0,
      mach: s.mach || 0, stall: s.stall || 0, gForce: s.gForce || 1,
      controlAuthority: s.controlAuthority || 0, assist: this.input.assist,
      angularVelocity: copyVector(s.angularVelocity || { x: 0, y: 0, z: 0 }),
      control: { pitch: s.control?.pitch || 0, roll: s.control?.roll || 0, yaw: s.control?.yaw || 0 },
      respawnIn: Math.max(0, this.respawnAt - this.time),
      ci: { pitch: this.input.pitch, roll: this.input.roll, yaw: this.input.yaw, assist: this.input.assist },
    };
  }

  _emitSnapshot() {
    if (this.manualClose) return;
    const msg = {
      type: MSG.SNAPSHOT,
      seq: ++this.lastSnapshotSeq,
      t: this.time,
      youSeq: 0,
      players: [this._player()],
      projectiles: this.projectiles.map((p) => ({ id: p.id, p: copyVector(p.p), v: copyVector(p.v) })),
      events: this.events.splice(0),
    };
    this.onSnapshot(msg);
  }

  disconnect() {
    this.manualClose = true;
    clearInterval(this.timer);
    clearInterval(this.snapshotTimer);
    this.timer = null;
    this.snapshotTimer = null;
    this.projectiles.length = 0;
    this.events.length = 0;
  }
}
