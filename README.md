# SKYFRONT

Phase 3/4 playable foundation for **SKYFRONT**, an original open-world multiplayer aerial-combat game. This milestone is a cohesive flight + dogfight slice, not the complete game.

## Run

```bash
npm install
npm start
```

The Node process serves the browser client and the authoritative WebSocket server on **port 8080** (bound to `0.0.0.0`). Open the Arena Live Preview, then open a second browser window to fly with another real client.

```bash
npm test
```

The headless test uses real `ws` clients and does not require WebGL.

## Controls

| Input | Action |
| --- | --- |
| W / S or ↑ / ↓ | Pitch up / down |
| A / D or ← / → | Roll left / right |
| Q / E | Yaw left / right |
| Shift / Ctrl | Throttle up / down |
| F (hold) | Afterburner; Shift also engages above 90% throttle |
| Space | Fire cannon |
| B | Airbrake |
| C | Chase / cockpit camera |
| R | Request respawn after destruction |

## Implemented in this milestone

- Shared deterministic quaternion/vector math, aircraft constants, terrain, flight model, and wire protocol.
- Authoritative 60 Hz Node simulation with validated intent, server-side projectiles, cooldowns, damage, destruction, scoring, respawn, ground/boundary collisions, and token reconnection.
- Three.js client with prediction/reconciliation for the local aircraft and delayed interpolation for remote aircraft.
- Procedural fighter with articulated ailerons, elevators, rudder, PBR materials, navigation lights, afterburner flames, shock diamonds, and conditional transonic vapor cone.
- Chunked deterministic terrain, canyon/water, sky, clouds, and a lit airbase; chase/cockpit cameras; particles; synthesized WebAudio engine, wind, guns, and explosions.
- DOM flight HUD, target information, scoreboard, kill feed, damage feedback, quality selection, and reconnect UI.

## Verification

`npm test` currently covers two real WebSocket clients, anti-cheat rejection, server cooldowns, an end-to-end real-client dogfight with score/respawn, disconnect recovery, and measured RTT under injected latency/jitter/loss. See `docs/TESTING.md` and `docs/PERFORMANCE_LOG.md` for the latest measured results and the manual browser checklist.

## Deliberately deferred

Final GLB aircraft, the full six-region open world, all game modes, missiles/countermeasures, persistent accounts/progression, production WebRTC transport, and full cinematic/volumetric rendering remain later phases. Procedural assets are prototype foundations, not represented as finished production assets.
