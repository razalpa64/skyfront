# SKYFRONT

Phase 3/4 playable foundation for **SKYFRONT**, an original aerial-combat game, with a flight-handling and graphics-lab increment. This is a cohesive flight + dogfight prototype, not a finished AAA game.

## Run

```bash
npm install
npm start
```

The Node process serves the browser client and the authoritative WebSocket server on **port 8080**, bound to `0.0.0.0`. Open the Arena Live Preview, then open a second browser window to fly with another real client.

```bash
npm test
```

The headless suite uses real `ws` clients and does not require WebGL. It covers flight/handling, client-state reconciliation helpers, transport behavior, graphics preferences, authoritative combat, reconnect, and measured impaired-link RTT.

## Controls

| Input | Action |
| --- | --- |
| S / ↓ | Pull up |
| W / ↑ | Push down |
| A / D or ← / → | Roll left / right |
| Q / E | Yaw left / right |
| Shift / Ctrl | Throttle up / down |
| F (hold) | Afterburner; Shift also engages above 90% throttle |
| Space | Fire cannon |
| B | Airbrake |
| C | Chase / cockpit camera |
| R | Request respawn after destruction |

The menu and HUD expose **Arcade / Assisted / Advanced** flight assistance and **Low / Medium / High / Ultra / Custom** graphics. Custom render settings are saved in browser local storage; they affect rendering only, never authoritative simulation.

## Implemented in this increment

- Shared deterministic quaternion/vector math, aircraft constants, terrain, flight model, and wire protocol.
- Smoothed control demands and body rates, altitude-dependent thrust, lift/drag/gravity, AoA/stall behavior, assistance modes, and G/AoA/Mach/stall telemetry.
- Authoritative 60 Hz Node simulation with intent-only client input, server-side projectiles, cooldowns, damage, destruction, scoring, respawn, ground/boundary collisions, and token reconnection.
- Three.js client with prediction/reconciliation for the local aircraft and delayed interpolation for remote aircraft.
- Procedural fighter with articulated surfaces, cockpit/chase cameras, navigation lights, afterburner effects, and conditional transonic vapor cone.
- Chunked deterministic terrain with nearest-first, frame-budgeted streaming; instanced airbase details; sky, clouds, water, and particles.
- Low/Medium/High/Ultra/Custom render presets, live custom controls, preference persistence, optional bloom/grading/grain/vignette/speed blur, and an FPS diagnostic display.
- DOM flight HUD, target information, scoreboard, kill feed, damage feedback, and reconnect UI.

## Vercel static frontend

`vercel.json` configures `npm run build` with `dist/` as the output directory. The build generates a root game entrypoint and copies the required client, shared, and Three.js files. See `docs/DEPLOYMENT.md` for setup.

Vercel static hosting does **not** run the persistent authoritative WebSocket server. For a deployed multiplayer game, host `server/index.js` on a WebSocket-capable Node provider and set the Vercel build variable `SKYFRONT_WS_URL` to its `wss://` URL before redeploying. Without a backend URL, the client uses the same-origin fallback and multiplayer will not work on static Vercel hosting alone.

## Verification boundary

`npm test` currently covers deterministic flight and handling regressions, client intent/interpolation helpers, transport stale-socket handling, graphics preference round trips, Vercel static-build output/backend configuration, two real WebSocket clients, anti-cheat rejection, server cooldowns, an end-to-end real-client dogfight with score/respawn, disconnect recovery, and measured RTT under injected latency/jitter/loss. See `docs/TESTING.md` and `docs/PERFORMANCE_LOG.md` for the latest recorded results and the manual browser checklist.

**Rendered WebGL, two-window visual behavior, audio, and browser performance remain manual QA items.** The headless tests do not claim browser validation. No Blender source files or Blender integration are present, and no monetization system is implemented.

## Deliberately deferred

Final GLB aircraft, the full six-region open world, all game modes, missiles/countermeasures, persistent accounts/progression, production WebRTC transport, full cinematic/volumetric rendering, and monetization remain later phases. Procedural assets are prototype foundations, not finished production assets.
