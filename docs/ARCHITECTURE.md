# Architecture — SKYFRONT

*Single primary engine: Three.js (client) + Node.js (authoritative server). See `ENGINE_SELECTION.md`.*

## 1. Top-level topology

```
                        ┌─────────────────────────────┐
   Browser Client  ───► │  Authoritative Game Server  │ ◄─── Browser Client
   (Three.js render,    │  (Node.js, pure JS sim)     │
    prediction, input)  │  - fixed 60Hz simulation    │
        ▲               │  - combat validation        │
        │               │  - session/reconnect        │
        └───────────────│  - snapshot broadcast       │
           (20Hz)       └─────────────────────────────┘
```

- Clients send **intent only**: pitch, roll, yaw, throttle, afterburner, airbrake, fire, assistance mode, and sequence number.
- The server simulates every aircraft and is the only source of truth for position, orientation, health, projectiles, damage, score, and match state.
- The server broadcasts immutable snapshots; clients predict self and interpolate other aircraft.

## 2. Repository / module layout

```
skyfront/
  shared/
    constants.js       # rates, world bounds, aircraft and weapon tunables
    protocol.js        # wire message names/schema documentation
    mathx.js           # engine-agnostic vector/quaternion helpers
    flightmodel.js     # shared deterministic flight integration
    terrain.js         # deterministic heightfield used by server + client
  server/
    index.js           # HTTP static server + WebSocket upgrade, one port
    simulation.js      # authoritative flight, projectiles, combat, respawn
    net.js             # sessions, intent routing, snapshot broadcast
    netsim.js          # latency/jitter/loss link model
  client/
    index.html         # menu, HUD, import map
    style.css          # aviation interface
    src/
      main.js          # game orchestration, prediction, interpolation, input
      net/NetChannel.js# WebSocket transport, reconnect, ping, input sender
      config.js        # local/runtime WebSocket backend configuration
      net/ClientState.js# pure intent normalization and snapshot interpolation
      render/Renderer.js# scene, cameras, aircraft/projectile synchronization
      render/GraphicsSettings.js# presets, custom normalization, preferences
      render/PostFX.js # optional composer, bloom, grading, and speed blur
      render/Environment.js# budgeted terrain chunks, water, sky, clouds, airbase
      render/Effects.js# particles, explosions, hit sparks, vortices
      aircraft/AircraftModel.js# procedural PBR jet and control surfaces
      audio/AudioEngine.js# synthesized engine/wind/weapons/explosions
      ui/HUD.js        # instruments, target, scoreboard, kill feed
  test/
    flight_test.js     # deterministic handling and graphics tests
    client_test.js     # pure client-state and preference tests
    net_channel_test.js# transport behavior with a controlled socket
    vercel_build_test.js# static deployment entrypoint and backend configuration
    net_test.js        # headless real-client acceptance + measured RTT
  docs/                # design, asset, test, and performance records
```

## 3. Shared deterministic core

`shared/flightmodel.js` is imported by both the server and client prediction. Given the same state, input, dt, and aircraft stats, it produces the same next state. It uses plain math and has no Three.js dependency, so the headless server test does not need WebGL.

The model includes quaternion attitude, smoothed control demands and angular rates, thrust, drag, lift, gravity, air density, AoA/stall falloff, G-force, control authority, assistance modes, and velocity-alignment grip. `shared/terrain.js` supplies the same heightfield to client rendering and server ground collision.

## 4. Networking model (spec §10)

- **Transport:** `ws` WebSocket in this prototype; `NetChannel` is the browser transport boundary for a future WebRTC DataChannel implementation.
- **Tick:** simulation 60 Hz fixed; input send 30 Hz; snapshot send 20 Hz.
- **Prediction:** the client integrates its own aircraft between snapshots.
- **Reconciliation:** each snapshot restores the server state and replays unacknowledged input intents. Input sequence numbers reject stale/delayed intent; acknowledgement refers to intent used by the server tick.
- **Remote interpolation:** remote aircraft render from a snapshot buffer delayed by 100 ms. `ClientState.js` keeps this logic pure and testable.
- **Interest management:** the small prototype arena sends all connected players. Spatial interest management is deferred to the open-world phase.
- **Reconnect:** session tokens are kept in `sessionStorage`; the server retains a disconnected pilot for 15 seconds and resumes the same ID. A new transport starts a new input sequence epoch. Socket events are identity-checked so an old socket cannot close a replacement session.
- **Lag compensation:** not implemented in this milestone. Hit tests use current authoritative transforms; a historical-transform system is deferred.

## 5. Combat validation

- Fire intent → server checks cooldown → spawns a server-side projectile with authoritative origin and velocity.
- Projectiles integrate on the server and collide with terrain or other aircraft using server transforms. The owner is excluded from hits in this prototype. Swept segment-sphere tests reduce tunnelling at muzzle velocity.
- The server applies damage, destruction, explosion/kill events, and score. Clients only render those outcomes.
- Missiles, lock-on, countermeasures, subsystem damage, assists, and historical lag compensation remain later phases.

## 6. Render / VFX scope

Three.js WebGL renderer with PBR procedural aircraft, articulated control surfaces, custom sky gradient/sun, deterministic chunked terrain, animated water, clouds, airbase lighting, engine flames/shock diamonds, conditional vapor cone, wingtip vapor particles, and explosion/hit particles.

The graphics lab adds Low/Medium/High/Ultra/Custom settings, live custom values, local preference persistence, shadow and terrain controls, instancing, capped particles, budgeted terrain generation, and optional post-processing (bloom, color grading, grain, vignette, and speed-driven radial blur). These are prototype implementations; rendered browser QA and performance profiling remain open.

This is not a claim of full Rayleigh scattering, physical Gerstner ocean simulation, volumetric clouds, IBL, cascaded shadows, or finished cinematic rendering. Those techniques remain evaluated/deferred in later world and visual-polish phases.

## 7. Build & run

- One Node process serves `client/` and the WebSocket game server on **one port**, bound to `0.0.0.0:8080`.
- The browser uses an ES-module import map mapping `three` → `/vendor/three/build/three.module.js` and `three/addons/` → `/vendor/three/examples/jsm/`, served from `node_modules`.
- Missing asset requests return 404; extensionless client navigation may use the HTML fallback.
- `npm start` runs the preview server. `npm test` runs the headless acceptance suite.
- `npm run build` creates the static Vercel frontend in `dist/`; see `DEPLOYMENT.md`. Vercel hosting requires a separate WebSocket-capable backend for multiplayer.

## 8. System boundaries

Input → `NetChannel` → shared flight model → server simulation → snapshots → client prediction/interpolation → renderer/HUD/audio. Graphics settings are render-only and never enter the authoritative simulation. Account management, persistent progression, matchmaking, monetization, and live match simulation are separate future systems; they are not hidden inside this prototype.
