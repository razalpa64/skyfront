import { Renderer } from './render/Renderer.js';
import { NetChannel } from './net/NetChannel.js';
import { LocalChannel } from './net/LocalChannel.js';
import { cloneState, inputFromMessage, interpolateState } from './net/ClientState.js';
import { SKYFRONT_STATIC_HOSTING, SKYFRONT_WS_URL } from './config.js';
import { HUD } from './ui/HUD.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { loadGraphicsPreference, saveGraphicsPreference, normalizeCustom } from './render/GraphicsSettings.js';
import { AIRCRAFT, DT, INTERP_DELAY_MS } from '../../shared/constants.js';
import { step } from '../../shared/flightmodel.js';
import { qRotate, vdot, vlen, vnorm, vsub, clamp } from '../../shared/mathx.js';

const $ = (id) => document.getElementById(id);
const nameInput = $('pilot-name');
const launchButton = $('launch-button');
const hud = new HUD();
const audio = new AudioEngine();
const keys = new Set();
function browserStorage(name) {
  try { return window[name]; } catch { return null; }
}
const graphicsPreference = loadGraphicsPreference(browserStorage('localStorage'));
let graphicsPreset = graphicsPreference.preset;
let customGraphics = graphicsPreference.custom;

let renderer = null;
let net = null;
let selectedClass = 'FALCON';
let selectedAssist = 'assisted';
let ownId = null;
let ownKlass = selectedClass;
let ownName = 'Pilot';
let ownToken = null;
let inGame = false;
let connected = false;
let gameMode = 'multiplayer';
let predicted = null;
let pendingInputs = [];
let snapshots = [];
let lastSnapshot = null;
let ping = 0;
let accumulator = 0;
let lastFrame = performance.now();
let lastShotSound = 0;
let wasSupersonic = false;
let lastVortex = 0;
let lastSmoke = 0;
let lastFlyby = 0;
let fpsFrames = 0;
let fpsWindowStart = performance.now();
let currentInput = { pitch: 0, roll: 0, yaw: 0, throttle: 0.7, afterburner: false, airbrake: false, fire: false, assist: 'assisted' };

function storageGet(key) { try { return sessionStorage.getItem(key); } catch { return null; } }
function storageSet(key, value) { try { sessionStorage.setItem(key, value); } catch { /* private mode */ } }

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

function readCustomGraphics() {
  return normalizeCustom({
    pixelRatio: Number($('custom-render-scale').value),
    shadows: $('custom-shadows').checked,
    shadowMapSize: Number($('custom-shadow-size').value),
    terrainRadius: Number($('custom-terrain-distance').value),
    terrainSegments: Number($('custom-terrain-detail').value),
    cloudCount: Number($('custom-clouds').value),
    waterSegments: Number($('custom-water').value),
    particleScale: Number($('custom-particles').value),
    vegetation: Number($('custom-vegetation').value),
    city: $('custom-city').checked,
    godRays: $('custom-god-rays').checked,
    vortices: $('custom-vortices').checked,
    postProcessing: $('custom-post').checked,
    bloom: $('custom-bloom').checked,
    motionBlur: $('custom-motion-blur').checked,
    fogDensity: customGraphics.fogDensity,
  });
}

function updateCustomOutputs() {
  $('custom-render-scale-value').textContent = Number($('custom-render-scale').value).toFixed(2);
  $('custom-terrain-distance-value').textContent = $('custom-terrain-distance').value;
  $('custom-terrain-detail-value').textContent = $('custom-terrain-detail').value;
  $('custom-clouds-value').textContent = $('custom-clouds').value;
  $('custom-water-value').textContent = $('custom-water').value;
  $('custom-particles-value').textContent = Number($('custom-particles').value).toFixed(2);
  $('custom-vegetation-value').textContent = Number($('custom-vegetation').value).toFixed(2);
}

function populateGraphicsControls() {
  const c = customGraphics;
  $('custom-render-scale').value = c.pixelRatio;
  $('custom-shadows').checked = c.shadows;
  $('custom-shadow-size').value = c.shadowMapSize;
  $('custom-terrain-distance').value = c.terrainRadius;
  $('custom-terrain-detail').value = c.terrainSegments;
  $('custom-clouds').value = c.cloudCount;
  $('custom-water').value = c.waterSegments;
  $('custom-particles').value = c.particleScale;
  $('custom-vegetation').value = c.vegetation;
  $('custom-city').checked = c.city;
  $('custom-god-rays').checked = c.godRays;
  $('custom-vortices').checked = c.vortices;
  $('custom-post').checked = c.postProcessing;
  $('custom-bloom').checked = c.bloom;
  $('custom-motion-blur').checked = c.motionBlur;
  updateCustomOutputs();
}

function syncGraphicsSelects() {
  $('menu-quality-select').value = graphicsPreset;
  $('quality-select').value = graphicsPreset;
}

function saveAndApplyGraphics() {
  saveGraphicsPreference(browserStorage('localStorage'), graphicsPreset, customGraphics);
  syncGraphicsSelects();
  if (renderer) renderer.setQuality(graphicsPreset, customGraphics);
}

function applyGraphicsPreset(preset) {
  graphicsPreset = preset;
  if (preset === 'custom') {
    populateGraphicsControls();
    customGraphics = readCustomGraphics();
  }
  saveAndApplyGraphics();
}

function openGraphicsPanel() {
  populateGraphicsControls();
  $('graphics-panel').classList.remove('hidden');
}

function closeGraphicsPanel() { $('graphics-panel').classList.add('hidden'); }

function ensureRenderer() {
  if (renderer) return true;
  try {
    renderer = new Renderer($('viewport'), graphicsPreset, customGraphics);
    return true;
  } catch (err) {
    console.error(err);
    $('menu-message').textContent = 'WebGL could not start in this browser. Enable hardware acceleration and try again.';
    launchButton.disabled = false;
    return false;
  }
}

function shouldUseSoloAutomatically() {
  // Vercel's static output cannot provide a persistent WebSocket endpoint.
  // Keep an explicit solo path for that deployment, and for the older deployed
  // build which predates the generated static-hosting flag.
  return !SKYFRONT_WS_URL && (SKYFRONT_STATIC_HOSTING || /(^|\.)vercel\.app$/i.test(location.hostname));
}

function updateLaunchMode() {
  const automaticSolo = shouldUseSoloAutomatically();
  launchButton.innerHTML = automaticSolo ? 'ENTER SOLO FLIGHT <span>→</span>' : 'ENTER DOGFIGHT <span>→</span>';
  $('solo-button').classList.toggle('hidden', automaticSolo);
  if (!inGame) {
    $('menu-message').textContent = automaticSolo
      ? 'Solo flight is ready on this static deployment. Multiplayer needs a WebSocket backend.'
      : 'Two or more browser windows can join the same arena. Solo flight is always available.';
  }
}

function startGame(requestedMode = 'multiplayer') {
  if (!ensureRenderer()) return;
  // The menu camera can be anywhere in the world. Force the first flight
  // frame to snap to the selected chase/cockpit eye point instead of lerping
  // through the airframe on slow devices.
  renderer.hasCameraTarget = false;
  const useSolo = requestedMode === 'solo' || shouldUseSoloAutomatically();
  gameMode = useSolo ? 'solo' : 'multiplayer';
  const name = (nameInput.value || 'Pilot').trim().slice(0, 16) || 'Pilot';
  ownName = name;
  ownToken = useSolo ? null : storageGet('skyfront.token');
  ownKlass = selectedClass;
  currentInput.assist = selectedAssist;
  inGame = false; connected = false; predicted = null; pendingInputs = []; snapshots = []; lastSnapshot = null;
  wasSupersonic = false;
  launchButton.disabled = true;
  hud.showDisconnect(false);
  $('menu-message').textContent = useSolo ? 'Preparing solo flight…' : 'Connecting to the authoritative arena…';
  hud.setStatus(useSolo ? 'SOLO' : 'CONNECTING');
  audio.init().catch(() => {});
  if (net) net.disconnect();
  const Channel = useSolo ? LocalChannel : NetChannel;
  net = new Channel({
    name, klass: ownKlass, token: ownToken,
    onWelcome: handleWelcome,
    onSnapshot: handleSnapshot,
    onStatus: handleStatus,
    onPong: (value) => { ping = value; },
    onInputSent: (msg) => {
      if (net?.isLocal) return;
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
  if (!net?.isLocal) storageSet('skyfront.token', ownToken);
  predicted = localState(msg.you);
  pendingInputs = [];
  snapshots = [];
  lastSnapshot = null;
  inGame = true; connected = true;
  accumulator = 0;
  hud.showGame();
  hud.showDisconnect(false);
  hud.setStatus(net?.isLocal ? 'SOLO FLIGHT' : 'CONNECTED');
  $('mode-label').textContent = net?.isLocal ? 'SOLO FLIGHT · LOCAL SIMULATION' : 'DOGFIGHT ARENA';
  launchButton.disabled = false;
  renderer.addAircraft(ownId, ownKlass);
  net.sendInput(currentInput);
}

function handleStatus(status, detail) {
  if (status === 'connecting') {
    hud.setStatus(gameMode === 'solo' ? 'SOLO' : 'CONNECTING');
    if (!inGame) $('menu-message').textContent = gameMode === 'solo' ? 'Preparing solo flight…' : 'Connecting to the authoritative arena…';
  } else if (status === 'connected') {
    if (!inGame) hud.setStatus(gameMode === 'solo' ? 'SOLO FLIGHT' : 'CONNECTED');
  } else if (status === 'reconnecting') {
    connected = false;
    if (inGame) {
      hud.setStatus('RECONNECTING');
      hud.showDisconnect(true, 'Multiplayer connection lost. Reconnecting, or return to solo flight.');
    } else {
      hud.showDisconnect(false);
      hud.setStatus('MULTIPLAYER UNAVAILABLE');
      $('menu-message').textContent = 'Multiplayer is unavailable. Choose FLY SOLO to enter immediately.';
      launchButton.disabled = false;
    }
  } else if (status === 'error') {
    hud.setStatus('CONNECTION ERROR', detail || '');
    if (!inGame) {
      hud.showDisconnect(false);
      $('menu-message').textContent = 'Multiplayer could not be reached. Choose FLY SOLO to enter immediately.';
      launchButton.disabled = false;
    }
  } else if (status === 'closed') {
    connected = false;
    hud.setStatus('DISCONNECTED');
    if (!inGame) hud.showDisconnect(false);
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
    if (net?.isLocal) {
      // LocalChannel already ticks the shared flight model at a fixed rate.
      // Do not run a second prediction step on every rendered frame.
      predicted = localState(ownSnapshot);
      pendingInputs = [];
    } else {
      // Reconcile to the server state, then replay intents not acknowledged by it.
      const ack = Number.isFinite(msg.youSeq) ? msg.youSeq : 0;
      pendingInputs = pendingInputs.filter((item) => item.seq > ack);
      predicted = localState(ownSnapshot);
      const stats = AIRCRAFT[ownKlass];
      for (const item of pendingInputs) step(predicted, item.input, DT, stats);
    }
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
  currentInput.assist = selectedAssist;
  if (net) net.sendInput(currentInput);
}

function emitLocalEffects(own, now) {
  const speed = vlen(own.v);
  if (own.status === 'alive' && renderer.settings.vortices !== false && renderer.settings.preset !== 'low'
      && (own.gForce > 2.2 || Math.abs(own.alpha || 0) > 0.2) && speed > 120 && now - lastVortex > 70) {
    lastVortex = now;
    const right = qRotate(own.q, { x: 1, y: 0, z: 0 });
    const up = qRotate(own.q, { x: 0, y: 1, z: 0 });
    const back = qRotate(own.q, { x: 0, y: 0, z: -1 });
    for (const side of [-1, 1]) {
      const pos = {
        x: own.p.x + right.x * 7.1 * side + back.x * 1.4 + up.x * 0.12,
        y: own.p.y + right.y * 7.1 * side + back.y * 1.4 + up.y * 0.12,
        z: own.p.z + right.z * 7.1 * side + back.z * 1.4 + up.z * 0.12,
      };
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
  // Keep simulation and presentation in real time on slow devices. The cap
  // prevents a background tab from triggering a large catch-up spiral; the
  // fixed physics step remains unchanged and deterministic.
  const elapsed = Math.min(0.25, Math.max(0, (now - lastFrame) / 1000));
  const dt = elapsed;
  lastFrame = now;
  fpsFrames++;
  if (now - fpsWindowStart >= 1000) {
    const fps = Math.round(fpsFrames * 1000 / (now - fpsWindowStart));
    $('fps-value').textContent = `${fps} FPS`;
    fpsFrames = 0;
    fpsWindowStart = now;
  }
  if (!renderer) return;
  if (inGame && predicted) {
    if (connected) updateInput(dt);
    if (connected && !net?.isLocal) {
      accumulator += dt;
      let count = 0;
      const maxSteps = Math.ceil(0.25 / DT);
      while (accumulator >= DT && count < maxSteps) {
        step(predicted, currentInput, DT, AIRCRAFT[ownKlass]);
        accumulator -= DT; count++;
      }
      if (count === maxSteps) accumulator = 0;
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
    const mach = own.mach || speed / 340.3;
    const supersonic = mach >= 1;
    if (connected && supersonic && !wasSupersonic) audio.sonicBoom();
    wasSupersonic = connected && supersonic;
    audio.update(speed, currentInput.throttle, own.afterburner, connected, {
      mach, stall: own.stall, gForce: own.gForce,
    });
    if (connected && currentInput.fire && own.status === 'alive' && now - lastShotSound > 72) {
      lastShotSound = now; audio.shot();
    }
    if (connected) emitLocalEffects(own, now);
  } else if (!inGame) {
    renderer.renderMenu(now / 1000);
  }
}

// Menu and HUD controls.
document.querySelectorAll('.aircraft-card').forEach((button) => {
  button.addEventListener('click', () => {
    selectedClass = button.dataset.class;
    document.querySelectorAll('.aircraft-card').forEach((b) => b.classList.toggle('selected', b === button));
    if (!inGame) renderer?.setShowcaseAircraft(selectedClass);
  });
});
launchButton.addEventListener('click', () => startGame());
$('solo-button').addEventListener('click', () => startGame('solo'));
$('camera-button').addEventListener('click', () => { if (renderer) renderer.toggleCamera(); });
$('audio-button').addEventListener('click', async () => {
  await audio.init().catch(() => {});
  const muted = audio.toggle();
  $('audio-button').textContent = muted ? 'AUDIO OFF' : 'AUDIO ON';
});
for (const id of ['menu-quality-select', 'quality-select']) {
  $(id).addEventListener('change', (event) => applyGraphicsPreset(event.target.value));
}
for (const id of ['graphics-settings-button', 'graphics-button']) $(id).addEventListener('click', openGraphicsPanel);
for (const id of ['graphics-close', 'graphics-done']) $(id).addEventListener('click', closeGraphicsPanel);
const onCustomInput = () => {
  customGraphics = readCustomGraphics();
  graphicsPreset = 'custom';
  updateCustomOutputs();
  saveAndApplyGraphics();
};
for (const id of ['custom-render-scale', 'custom-terrain-distance', 'custom-terrain-detail', 'custom-clouds', 'custom-water', 'custom-particles', 'custom-vegetation']) {
  $(id).addEventListener('input', onCustomInput);
}
for (const id of ['custom-shadows', 'custom-post', 'custom-bloom', 'custom-motion-blur', 'custom-city', 'custom-god-rays', 'custom-vortices', 'custom-shadow-size']) {
  $(id).addEventListener('change', onCustomInput);
}
for (const id of ['assist-select', 'hud-assist-select']) {
  $(id).addEventListener('change', (event) => {
    selectedAssist = event.target.value;
    currentInput.assist = selectedAssist;
    $('assist-select').value = selectedAssist;
    $('hud-assist-select').value = selectedAssist;
    if (net) net.sendInput(currentInput);
  });
}
syncGraphicsSelects();
populateGraphicsControls();
updateLaunchMode();
for (const id of ['respawn-button', 'dead-respawn-button']) $(id).addEventListener('click', () => net?.requestRespawn());
$('reconnect-button').addEventListener('click', () => {
  if (net?.isLocal) startGame('solo');
  else if (net) { net.manualClose = false; net.connect(); }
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

ensureRenderer();
requestAnimationFrame(frame);
