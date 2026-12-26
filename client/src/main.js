import { Renderer } from './render/Renderer.js';
import { NetChannel } from './net/NetChannel.js';
import { HUD } from './ui/HUD.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { AIRCRAFT, DT, INTERP_DELAY_MS } from '../../shared/constants.js';
import { step } from '../../shared/flightmodel.js';
import { qRotate, qSlerp, vdot, vlen, vnorm, vsub, clamp } from '../../shared/mathx.js';

const $ = (id) => document.getElementById(id);
const nameInput = $('pilot-name');
const launchButton = $('launch-button');
const hud = new HUD();
const audio = new AudioEngine();
const keys = new Set();

let renderer = null;
let net = null;
let selectedClass = 'FALCON';
let ownId = null;
let ownKlass = selectedClass;
let ownName = 'Pilot';
let ownToken = null;
let inGame = false;
let connected = false;
let predicted = null;
let pendingInputs = [];
let snapshots = [];
let lastSnapshot = null;
let ping = 0;
let accumulator = 0;
let lastFrame = performance.now();
let lastShotSound = 0;
let lastVortex = 0;
let lastSmoke = 0;
let lastFlyby = 0;
let currentInput = { pitch: 0, roll: 0, yaw: 0, throttle: 0.7, afterburner: false, airbrake: false, fire: false };

function storageGet(key) { try { return sessionStorage.getItem(key); } catch { return null; } }
function storageSet(key, value) { try { sessionStorage.setItem(key, value); } catch { /* private mode */ } }

function cloneState(s) {
  return {
    ...s,
    p: { ...s.p }, v: { ...s.v }, q: { ...s.q },
    ci: s.ci ? { ...s.ci } : undefined,
  };
}

function localState(s) {
  const out = cloneState(s);
  out.id = ownId;
  out.klass = ownKlass;
  out.name = ownName;
  out.kills = s.kills || 0;
  out.deaths = s.deaths || 0;
  out.maxHealth = AIRCRAFT[ownKlass].health;
  return out;
}

function inputFromMessage(msg) {
  return {
    pitch: clamp(Number(msg.pitch) || 0, -1, 1),
    roll: clamp(Number(msg.roll) || 0, -1, 1),
    yaw: clamp(Number(msg.yaw) || 0, -1, 1),
    throttle: clamp(Number(msg.throttle) || 0, 0, 1),
    afterburner: !!msg.afterburner,
    airbrake: !!msg.airbrake,
    fire: !!msg.fire,
  };
}

function ensureRenderer() {
  if (renderer) return true;
  try {
    renderer = new Renderer($('viewport'));
    renderer.setQuality($('quality-select').value);
    return true;
  } catch (err) {
    console.error(err);
    $('menu-message').textContent = 'WebGL could not start in this browser. Enable hardware acceleration and try again.';
    launchButton.disabled = false;
    return false;
  }
}

function startGame() {
  if (!ensureRenderer()) return;
  const name = (nameInput.value || 'Pilot').trim().slice(0, 16) || 'Pilot';
  ownName = name;
  ownToken = storageGet('skyfront.token');
  ownKlass = selectedClass;
  inGame = false; connected = false; predicted = null; pendingInputs = []; snapshots = []; lastSnapshot = null;
  launchButton.disabled = true;
  $('menu-message').textContent = 'Connecting to the authoritative arena…';
  hud.setStatus('CONNECTING');
  audio.init().catch(() => {});
  if (net) net.disconnect();
  net = new NetChannel({
    name, klass: ownKlass, token: ownToken,
    onWelcome: handleWelcome,
    onSnapshot: handleSnapshot,
    onStatus: handleStatus,
    onPong: (value) => { ping = value; },
    onInputSent: (msg) => {
      pendingInputs.push({ seq: msg.seq, input: inputFromMessage(msg) });
      if (pendingInputs.length > 180) pendingInputs.shift();
    },
  });
  net.connect();
}

function handleWelcome(msg) {
  ownId = msg.id;
  ownKlass = msg.klass;
  ownName = msg.name || ownName;
  ownToken = msg.token;
  storageSet('skyfront.token', ownToken);
  window.__skyfrontOwnId = ownId;
  predicted = localState(msg.you);
  pendingInputs = [];
  snapshots = [];
  lastSnapshot = null;
  inGame = true; connected = true;
  accumulator = 0;
  hud.showGame();
  hud.showDisconnect(false);
  hud.setStatus('CONNECTED');
  launchButton.disabled = false;
  renderer.addAircraft(ownId, ownKlass);
  net.sendInput(currentInput);
}

function handleStatus(status, detail) {
  if (status === 'connecting') {
    hud.setStatus('CONNECTING');
    if (!inGame) $('menu-message').textContent = 'Connecting to the authoritative arena…';
  } else if (status === 'connected') {
    hud.setStatus('CONNECTED');
  } else if (status === 'reconnecting') {
    connected = false;
    hud.setStatus('RECONNECTING');
    hud.showDisconnect(true);
  } else if (status === 'error') {
    hud.setStatus('CONNECTION ERROR', detail || '');
    if (!inGame) {
      $('menu-message').textContent = 'Could not reach the game server. Check the server and try again.';
      launchButton.disabled = false;
    }
  } else if (status === 'closed') {
    connected = false;
    hud.setStatus('DISCONNECTED');
  }
}

function handleSnapshot(msg) {
  if (!inGame) return;
  const recvAt = performance.now();
  snapshots.push({ recvAt, data: msg });
  if (snapshots.length > 14) snapshots.shift();
  lastSnapshot = msg;
  const ownSnapshot = msg.players.find((p) => p.id === ownId);
  if (ownSnapshot) {
    // Reconcile to the server state, then replay intents not acknowledged by it.
    const ack = Number.isFinite(msg.youSeq) ? msg.youSeq : 0;
    pendingInputs = pendingInputs.filter((item) => item.seq > ack);
    predicted = localState(ownSnapshot);
    const stats = AIRCRAFT[ownKlass];
    for (const item of pendingInputs) step(predicted, item.input, DT, stats);
    accumulator = 0;
  }
  renderer.syncAircraft(msg.players);
  handleEvents(msg.events || [], msg.players);
}

function handleEvents(events, players) {
  for (const original of events) {
    const evt = { ...original };
    const victim = players.find((p) => p.id === evt.victim);
    const attacker = players.find((p) => p.id === evt.attacker);
    evt.victimName = victim?.name;
    evt.attackerName = attacker?.name;
    hud.event(evt);
    if (evt.type === 'explosion') {
      renderer.effects.explosion(evt, !!evt.big);
      audio.explosion(!!evt.big);
    } else if (evt.type === 'hit') {
      renderer.effects.hit(evt);
      if (evt.target === ownId) audio.hit();
    }
  }
}

function interpolateState(a, b, t) {
  if (!a) return cloneState(b);
  if (!b) return cloneState(a);
  const out = cloneState(b);
  out.p = { x: a.p.x + (b.p.x - a.p.x) * t, y: a.p.y + (b.p.y - a.p.y) * t, z: a.p.z + (b.p.z - a.p.z) * t };
  out.v = { x: a.v.x + (b.v.x - a.v.x) * t, y: a.v.y + (b.v.y - a.v.y) * t, z: a.v.z + (b.v.z - a.v.z) * t };
  out.q = qSlerp(a.q, b.q, t);
  out.throttle = a.throttle + (b.throttle - a.throttle) * t;
  out.alpha = (a.alpha || 0) + ((b.alpha || 0) - (a.alpha || 0)) * t;
  out.gForce = (a.gForce || 1) + ((b.gForce || 1) - (a.gForce || 1)) * t;
  if (a.ci && b.ci) out.ci = { pitch: a.ci.pitch + (b.ci.pitch - a.ci.pitch) * t, roll: a.ci.roll + (b.ci.roll - a.ci.roll) * t, yaw: a.ci.yaw + (b.ci.yaw - a.ci.yaw) * t };
  return out;
}

function playerInSnapshot(snapshot, id) { return snapshot?.data.players.find((p) => p.id === id); }

function getRemoteStates() {
  if (!snapshots.length) return [];
  const targetTime = performance.now() - INTERP_DELAY_MS;
  let a = snapshots[0], b = snapshots[snapshots.length - 1];
  if (targetTime <= snapshots[0].recvAt) { a = b = snapshots[0]; }
  else {
    for (let i = 0; i < snapshots.length - 1; i++) {
      if (snapshots[i].recvAt <= targetTime && snapshots[i + 1].recvAt >= targetTime) { a = snapshots[i]; b = snapshots[i + 1]; break; }
    }
    if (targetTime >= snapshots[snapshots.length - 1].recvAt) { a = b = snapshots[snapshots.length - 1]; }
  }
  const alpha = a === b ? 1 : clamp((targetTime - a.recvAt) / Math.max(1, b.recvAt - a.recvAt), 0, 1);
  const ids = new Set();
  for (const snap of [a, b]) for (const p of snap.data.players) if (p.id !== ownId) ids.add(p.id);
  const result = [];
  for (const id of ids) {
    const pa = playerInSnapshot(a, id), pb = playerInSnapshot(b, id);
    const state = interpolateState(pa, pb, alpha);
    state.id = id;
    state.klass = (pb || pa).klass;
    result.push({ id, klass: state.klass, state });
  }
  return result;
}

function chooseTarget(players, own) {
  if (!own || own.status !== 'alive') return null;
  const forward = qRotate(own.q, { x: 0, y: 0, z: 1 });
  let best = null;
  for (const p of players) {
    if (p.id === own.id || p.status !== 'alive') continue;
    const delta = vsub(p.p, own.p);
    const distance = vlen(delta);
    if (distance < 1 || distance > 6500) continue;
    const alignment = vdot(vnorm(delta), forward);
    if (alignment < 0.15) continue;
    const score = distance * (1.4 - alignment);
    if (!best || score < best.score) best = { ...p, distance, score };
  }
  return best;
}

function updateInput(dt) {
  const down = (...codes) => codes.some((code) => keys.has(code));
  currentInput.pitch = (down('KeyS', 'ArrowDown') ? 1 : 0) - (down('KeyW', 'ArrowUp') ? 1 : 0);
  currentInput.roll = (down('KeyA', 'ArrowLeft') ? 1 : 0) - (down('KeyD', 'ArrowRight') ? 1 : 0);
  currentInput.yaw = (down('KeyE') ? 1 : 0) - (down('KeyQ') ? 1 : 0);
  if (down('ShiftLeft', 'ShiftRight')) currentInput.throttle += dt * 0.62;
  if (down('ControlLeft', 'ControlRight')) currentInput.throttle -= dt * 0.62;
  if (down('KeyF')) currentInput.throttle += dt * 0.9;
  currentInput.throttle = clamp(currentInput.throttle, 0, 1);
  currentInput.afterburner = (down('KeyF', 'ShiftLeft', 'ShiftRight')) && currentInput.throttle > 0.9;
  currentInput.airbrake = down('KeyB');
  currentInput.fire = down('Space');
  if (net) net.sendInput(currentInput);
}

function emitLocalEffects(own, now) {
  const speed = vlen(own.v);
  if (own.status === 'alive' && own.gForce > 4 && speed > 120 && now - lastVortex > 90) {
    lastVortex = now;
    const right = qRotate(own.q, { x: 1, y: 0, z: 0 });
    const back = qRotate(own.q, { x: 0, y: 0, z: -1 });
    for (const side of [-1, 1]) {
      const pos = { x: own.p.x + right.x * 7 * side + back.x * 2, y: own.p.y + right.y * 7 * side + back.y * 2, z: own.p.z + right.z * 7 * side + back.z * 2 };
      renderer.effects.vortex(pos, side);
    }
  }
  if (own.status === 'alive' && own.health < 35 && now - lastSmoke > 160) {
    lastSmoke = now;
    const back = qRotate(own.q, { x: 0, y: 0, z: -1 });
    renderer.effects._spawn({ x: own.p.x + back.x * 5, y: own.p.y + back.y * 5, z: own.p.z + back.z * 5 }, { x: back.x * 4, y: 3, z: back.z * 4 }, 1.2, 0x46515a, 4, false, 1);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (!renderer) return;
  if (inGame && predicted) {
    if (connected) {
      updateInput(dt);
      accumulator += dt;
      let count = 0;
      while (accumulator >= DT && count < 8) {
        step(predicted, currentInput, DT, AIRCRAFT[ownKlass]);
        accumulator -= DT; count++;
      }
      if (count === 8) accumulator = 0;
    }
    const own = { ...predicted, id: ownId, klass: ownKlass, maxHealth: AIRCRAFT[ownKlass].health };
    const remotes = getRemoteStates();
    if (connected && now - lastFlyby > 900) {
      for (const remote of remotes) {
        const distance = vlen(vsub(remote.state.p, own.p));
        if (distance < 180 && vlen(remote.state.v) > 80) {
          lastFlyby = now; audio.flyby(); break;
        }
      }
    }
    const players = [own, ...remotes.map((r) => r.state)];
    const target = chooseTarget(players, own);
    const targetScreen = target ? renderer.project(target.p) : null;
    renderer.renderFrame({ own, input: currentInput, remoteStates: remotes, projectiles: lastSnapshot?.projectiles || [], dt: connected ? dt : 0, time: now / 1000 });
    hud.update({
      own, players, forward: qRotate(own.q, { x: 0, y: 0, z: 1 }), input: currentInput,
      ping, cameraMode: renderer.cameraMode, target, targetScreen,
      respawnIn: own.respawnIn || 0, maxHealth: AIRCRAFT[ownKlass].health,
    });
    const speed = vlen(own.v);
    audio.update(speed, currentInput.throttle, own.afterburner, connected);
    if (connected && currentInput.fire && own.status === 'alive' && now - lastShotSound > 72) {
      lastShotSound = now; audio.shot();
    }
    if (connected) emitLocalEffects(own, now);
  } else if (!inGame) {
    // A quiet live backdrop while the server connection is being established.
    renderer.environment.update({ x: 0, y: 0, z: 0 }, renderer.quality);
    renderer.environment.updateTime(now / 1000, renderer.camera.position);
    renderer.renderer.render(renderer.scene, renderer.camera);
  }
}

// Menu and HUD controls.
document.querySelectorAll('.aircraft-card').forEach((button) => {
  button.addEventListener('click', () => {
    selectedClass = button.dataset.class;
    document.querySelectorAll('.aircraft-card').forEach((b) => b.classList.toggle('selected', b === button));
  });
});
launchButton.addEventListener('click', startGame);
$('camera-button').addEventListener('click', () => { if (renderer) renderer.toggleCamera(); });
$('audio-button').addEventListener('click', async () => {
  await audio.init().catch(() => {});
  const muted = audio.toggle();
  $('audio-button').textContent = muted ? 'AUDIO OFF' : 'AUDIO ON';
});
$('quality-select').addEventListener('change', (event) => { if (renderer) renderer.setQuality(event.target.value); });
for (const id of ['respawn-button', 'dead-respawn-button']) $(id).addEventListener('click', () => net?.requestRespawn());
$('reconnect-button').addEventListener('click', () => {
  if (net) { net.manualClose = false; net.connect(); }
  else startGame();
});

window.addEventListener('keydown', (event) => {
  if (document.activeElement === nameInput && event.code !== 'Enter') return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  keys.add(event.code);
  if (event.code === 'Enter' && !inGame && !event.repeat) startGame();
  if (event.code === 'KeyC' && inGame && !event.repeat && renderer) renderer.toggleCamera();
  if (event.code === 'KeyR' && inGame && !event.repeat) net?.requestRespawn();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => {
  keys.clear();
  currentInput.fire = false; currentInput.airbrake = false; currentInput.afterburner = false;
});

requestAnimationFrame(frame);
