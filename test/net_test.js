// Headless Phase 4 acceptance test. No WebGL or browser APIs are required.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import WebSocket from 'ws';
import { createServer } from '../server/index.js';
import { Simulation } from '../server/simulation.js';
import { makeState, step } from '../shared/flightmodel.js';
import { AIRCRAFT, DT } from '../shared/constants.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class TestClient {
  constructor(ws) {
    this.ws = ws;
    this.messages = [];
    this.waiters = [];
    ws.on('message', (raw) => {
      let msg; try { msg = JSON.parse(raw.toString()); } catch { return; }
      this.messages.push(msg);
      if (this.messages.length > 600) this.messages.shift();
      for (const waiter of [...this.waiters]) {
        if (waiter.predicate(msg)) {
          clearTimeout(waiter.timer);
          this.waiters.splice(this.waiters.indexOf(waiter), 1);
          waiter.resolve(msg);
        }
      }
    });
  }
  send(obj) { this.ws.send(JSON.stringify(obj)); }
  waitFor(predicate, timeout = 2500) {
    const existing = this.messages.find(predicate);
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve, reject) => {
      const waiter = { predicate, resolve };
      waiter.timer = setTimeout(() => {
        this.waiters.splice(this.waiters.indexOf(waiter), 1);
        reject(new Error('Timed out waiting for WebSocket message'));
      }, timeout);
      this.waiters.push(waiter);
    });
  }
  close() { if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) this.ws.close(); }
}

async function connectClient(url, name, klass, token = null) {
  const ws = new WebSocket(url);
  const client = new TestClient(ws);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WebSocket open timeout')), 3000);
    ws.once('open', () => { clearTimeout(timer); resolve(); });
    ws.once('error', (err) => { clearTimeout(timer); reject(err); });
  });
  const welcome = client.waitFor((m) => m.type === 'welcome', 3000);
  client.send({ type: 'join', name, klass, token });
  const msg = await welcome;
  return { client, welcome: msg };
}

function testFlightModel() {
  const stats = AIRCRAFT.FALCON;
  const initial = makeState();
  initial.p = { x: 0, y: 1400, z: 1500 };
  initial.v = { x: 0, y: 0, z: -170 };
  initial.q = { x: 0, y: 1, z: 0, w: 0 };
  initial.throttle = 0.8;
  const input = { pitch: -0.25, roll: 0.1, yaw: 0, throttle: 0.8, afterburner: false, airbrake: false, fire: false };
  const a = JSON.parse(JSON.stringify(initial));
  const b = JSON.parse(JSON.stringify(initial));
  for (let i = 0; i < 120; i++) { step(a, input, DT, stats); step(b, input, DT, stats); }
  assert.deepEqual(a, b, 'shared flight model must be deterministic for identical state and input');

  const sim = new Simulation();
  const pilot = sim.addPlayer('Spawn soak', 'FALCON');
  const startZ = pilot.state.p.z;
  for (let i = 0; i < 600; i++) sim.step(DT);
  assert.equal(pilot.state.status, 'alive', 'untouched spawn aircraft must not immediately dive into terrain');
  assert(pilot.state.p.z < startZ, 'spawn heading must point across the arena');
  console.log('✓ deterministic shared flight model and stable horizontal spawn soak');
}

async function testCombatSimulation() {
  const sim = new Simulation();
  const attacker = sim.addPlayer('Test attacker', 'FALCON');
  const victim = sim.addPlayer('Test victim', 'FALCON');
  for (const p of [attacker, victim]) {
    p.state.q = { x: 0, y: 0, z: 0, w: 1 };
    p.state.v = { x: 0, y: 0, z: 0 };
    p.input.throttle = 0;
    p.input.fire = false;
  }
  attacker.state.p = { x: 0, y: 1000, z: 0 };
  victim.state.p = { x: 0, y: 1000, z: 120 };
  victim.state.health = 7; // one validated hit is enough for this test setup
  attacker.input.fire = true;
  for (let i = 0; i < 180 && victim.state.status === 'alive'; i++) sim.step(DT);
  assert.equal(victim.state.status, 'dead', 'server projectile must destroy the victim');
  assert.equal(attacker.kills, 1, 'server must award the kill');
  assert.equal(victim.deaths, 1, 'server must record the death');
  assert(sim.events.some((e) => e.type === 'explosion'), 'destruction must emit an explosion event');
  assert(sim.requestRespawn(victim.id), 'dead player can request respawn');
  sim.step(DT);
  assert.equal(victim.state.status, 'alive', 'respawn must restore a live aircraft');
  assert.equal(victim.state.health, AIRCRAFT.FALCON.health, 'respawn must restore class health');
  console.log('✓ authoritative projectile damage, destruction, score, explosion and respawn');
}

async function waitUntil(predicate, timeout = 2500) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (predicate()) return;
    await delay(25);
  }
  throw new Error('Timed out waiting for authoritative simulation state');
}

async function measuredPing(client, sequence) {
  let attempts = 0;
  for (let attempt = 0; attempt < 5; attempt++) {
    attempts++;
    const t = sequence * 10 + attempt;
    const started = performance.now();
    client.send({ type: 'ping', t });
    try {
      await client.waitFor((m) => m.type === 'pong' && m.t === t, 800);
      return { rtt: performance.now() - started, attempts };
    } catch { /* packet loss: retry with a fresh ping id */ }
  }
  throw new Error(`Ping ${sequence} was lost too many times`);
}

async function main() {
  testFlightModel();
  await testCombatSimulation();

  const { server, gameNet, sim } = createServer({ linkOpts: { latency: 0, jitter: 0, loss: 0 } });
  const clients = [];
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const url = `ws://127.0.0.1:${server.address().port}`;
    let a = await connectClient(url, 'Alpha', 'FALCON');
    const b = await connectClient(url, 'Bravo', 'PHANTOM');
    clients.push(a.client, b.client);
    assert.notEqual(a.welcome.id, b.welcome.id, 'two real clients must receive distinct player ids');
    assert.equal(a.welcome.klass, 'FALCON');
    assert.equal(b.welcome.klass, 'PHANTOM', 'validated aircraft selection must reach the server');
    console.log(`✓ two real WebSocket clients joined (${a.welcome.id}, ${b.welcome.id})`);

    await delay(180);
    const before = sim.players.get(a.welcome.id).state.q;
    a.client.send({
      type: 'input', seq: 1, pitch: 0.5, roll: -0.25, yaw: 0.1, throttle: 99,
      afterburner: false, fire: false, assist: 'advanced',
      p: { x: 999999, y: 999999, z: 999999 }, q: { x: 0, y: 0, z: 0, w: 1 },
      health: 0, kills: 999, deaths: 999,
    });
    a.client.send({ type: 'snapshot', players: [{ id: a.welcome.id, p: { x: 999999, y: 0, z: 0 } }] });
    await delay(180);
    const authoritative = sim.players.get(a.welcome.id);
    assert.notEqual(authoritative.state.p.x, 999999, 'client position cheat must be rejected');
    assert.equal(authoritative.state.health, AIRCRAFT.FALCON.health, 'client health cheat must be rejected');
    assert.equal(authoritative.kills, 0, 'client score cheat must be rejected');
    assert.equal(authoritative.input.throttle, 1, 'throttle intent must be clamped server-side');
    assert.equal(authoritative.input.assist, 'advanced', 'assistance intent must reach the authoritative simulation');
    assert(Math.abs(authoritative.state.q.x - before.x) + Math.abs(authoritative.state.q.w - before.w) > 0.0001, 'server must simulate accepted flight intent');
    console.log('✓ client position/health/score cheats rejected; flight intent remains server-simulated');

    const shotsBefore = sim.nextProjId - 1;
    for (let i = 0; i < 12; i++) a.client.send({ type: 'input', seq: 10 + i, fire: true, throttle: 0.7 });
    await delay(130);
    a.client.send({ type: 'input', seq: 100, fire: false, throttle: 0.7 });
    const shots = sim.nextProjId - 1 - shotsBefore;
    assert(shots >= 1 && shots <= 5, `server cooldown must limit burst fire (observed ${shots})`);
    console.log(`✓ server-side fire cooldown limited a 12-message burst to ${shots} projectile(s)`);

    a.client.close();
    for (let i = 0; i < 20 && sim.players.get(a.welcome.id).connected; i++) await delay(50);
    assert.equal(sim.players.get(a.welcome.id).connected, false, 'disconnect must be visible to the server');
    const resumed = await connectClient(url, 'Alpha', 'FALCON', a.welcome.token);
    clients.push(resumed.client);
    assert.equal(resumed.welcome.id, a.welcome.id, 'token reconnect must resume the same pilot');
    a = resumed;
    console.log(`✓ disconnect recovery resumed pilot ${a.welcome.id} with the same token`);

    // Controlled authoritative setup for an end-to-end network dogfight. This
    // is test arrangement, not a client-supplied transform: the firing client
    // still sends only fire intent and the server resolves the projectile.
    const networkAttacker = sim.players.get(a.welcome.id);
    const networkVictim = sim.players.get(b.welcome.id);
    sim.projectiles.length = 0;
    for (const p of [networkAttacker, networkVictim]) {
      p.state.q = { x: 0, y: 0, z: 0, w: 1 };
      p.state.v = { x: 0, y: 0, z: 0 };
      p.state.status = 'alive';
      p.state.throttle = 0;
      p.input = { pitch: 0, roll: 0, yaw: 0, throttle: 0, afterburner: false, airbrake: false, fire: false };
      p.fireCd = 0; p.respawnAt = 0;
    }
    networkAttacker.state.p = { x: 0, y: 1000, z: 0 };
    networkVictim.state.p = { x: 0, y: 1000, z: 120 };
    networkAttacker.state.health = AIRCRAFT.FALCON.health;
    networkVictim.state.health = 7;
    networkAttacker.kills = 0; networkVictim.deaths = 0;
    a.client.send({ type: 'input', seq: 1000, pitch: 0, roll: 0, yaw: 0, throttle: 0, fire: true });
    await waitUntil(() => networkVictim.state.status === 'dead' && networkAttacker.kills === 1);
    assert.equal(networkVictim.deaths, 1);
    a.client.send({ type: 'input', seq: 1001, fire: false, throttle: 0 });
    b.client.send({ type: 'respawn' });
    await waitUntil(() => networkVictim.state.status === 'alive');
    assert.equal(networkVictim.state.health, AIRCRAFT.PHANTOM.health);
    console.log('✓ real-client network dogfight: server projectile, kill score, and respawn');

    // Establish the link cleanly first, then impair it so join/welcome are not
    // randomly lost. Both directions use the same measurable Link model.
    for (const rec of gameNet.clients.values()) {
      rec.link.latency = 30; rec.link.jitter = 8; rec.link.loss = 0.05;
    }
    const samples = [];
    let attempts = 0;
    for (let i = 1; i <= 12; i++) {
      const result = await measuredPing(a.client, i);
      samples.push(result.rtt); attempts += result.attempts;
    }
    const avg = samples.reduce((sum, n) => sum + n, 0) / samples.length;
    const min = Math.min(...samples), max = Math.max(...samples);
    assert(avg >= 45, `injected 30 ms one-way latency should produce measurable RTT (observed ${avg.toFixed(1)} ms)`);
    console.log('Measured WebSocket RTT with 30 ms one-way latency + 8 ms jitter + 5% loss:');
    console.log(`  successful samples=${samples.length} attempts=${attempts} avg=${avg.toFixed(1)} ms min=${min.toFixed(1)} ms max=${max.toFixed(1)} ms`);
    console.log('✓ latency/jitter/loss harness produced real measured network results');
  } finally {
    for (const client of clients) client.close();
    gameNet.close();
    if (server.listening) await new Promise((resolve) => server.close(resolve));
  }
  console.log('\nAll SKYFRONT prototype network tests passed.');
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
