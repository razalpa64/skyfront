# Testing — SKYFRONT (framework §17, spec §18)

**Rule:** Build, run, test, fix, repeat. Distinguish completed vs planned. Never fake.

## 1. Automated acceptance tests — completed

Run:

```bash
npm test
```

The suite is headless Node and does not require WebGL. It currently verifies:

- **Flight model:** identical state/input produces identical dynamics; positive pitch pulls up; assistance changes handling; sustained pull produces stall feedback; neutral input recovers; airbrake increases drag; afterburner adds thrust; all aircraft classes remain finite and airborne in a hands-off soak.
- **Graphics settings:** Low/Medium/High/Ultra/Custom values are normalized and bounded; custom preferences survive a storage round trip and malformed data falls back safely.
- **Client state:** outgoing intent retains the selected assistance mode during replay; remote interpolation includes telemetry and cloned nested state without undefined-variable errors; cockpit/exterior visibility and destroyed-aircraft hiding are checked without a WebGL context.
- **Transport:** assistance is serialized, failed sends do not enter the prediction queue, and stale socket close events cannot disconnect a replacement session.
- **Vercel build:** the static root entrypoint, required vendor modules, and `SKYFRONT_WS_URL` backend injection are checked by `test/vercel_build_test.js`.
- **Authoritative combat simulation:** projectile hit, damage, destruction, explosion event, kill/death score, and respawn with class health restored.
- **Two real players:** two WebSocket clients receive distinct IDs and validated aircraft classes.
- **Server authority:** fabricated client position, health, and score fields are ignored; throttle is clamped; assistance intent reaches the server; accepted flight intent changes the server-simulated attitude.
- **Server cooldown:** a 12-message fire burst produces only the server-validated number of projectiles.
- **Disconnect recovery:** closing a client marks it disconnected; reconnecting with its token resumes the same player ID.
- **Real-client network dogfight:** one WebSocket client sends fire intent; the server projectile destroys the other client, awards score, and processes a respawn request.
- **Measured impaired-link RTT:** 30 ms one-way latency + 8 ms jitter + 5% loss. The last recorded run was 12 successful samples / 13 attempts, **67.3 ms average**, **64.1–73.1 ms** range. Fresh numbers print on every run; see `PERFORMANCE_LOG.md`.

Individual commands are available as `npm run test:flight`, `npm run test:client`, `npm run test:net-channel`, `npm run test:vercel`, and `npm run test:net`.

## 2. Client smoke — manual Live Preview checklist

- [ ] Load the preview and confirm WebGL renders without console errors.
- [ ] Inspect the menu showcase and aircraft selection; enter the dogfight.
- [ ] Aircraft spawns at the airbase; HUD shows speed, altitude, heading, throttle, health, G, AoA, Mach, and target information.
- [ ] WASD/arrows fly; control surfaces animate; C switches chase/cockpit cameras.
- [ ] F/Shift afterburner, shock diamonds, vortices, synthesized engine/wind, and gun audio respond to state.
- [ ] Exercise Low/Medium/High/Ultra/Custom, custom sliders, and graphics persistence after reload.
- [ ] Change Arcade/Assisted/Advanced in both menu and HUD and confirm handling/telemetry changes.
- [ ] Open a **second browser window** → two real aircraft appear and move through server snapshots.
- [ ] Fire with Space → server-created tracers; a hit produces damage feedback; destruction produces explosion, score, and respawn.
- [ ] R requests respawn only while destroyed; disconnect/reconnect UI recovers with the session token.
- [ ] Record actual browser FPS, draw calls, console errors, and server step time for each quality tier.

These browser items are **not marked complete** by the headless test. No rendered WebGL, two-window, audio, or browser-performance validation is claimed in this repository yet.

## 3. Physics sanity

- `shared/flightmodel.js` is imported by both server simulation and client prediction; it contains no Three.js dependency.
- Fixed dt is `1/60`; attitude uses quaternions and smoothed body rates.
- Lift/drag/thrust/gravity, air density, AoA stall falloff, G-force, assistance, and velocity-alignment grip are implemented.
- A longer rigid-body inertia/spin model remains deferred.

## 4. Performance checks

- Network RTT is measured by the automated harness and recorded in `PERFORMANCE_LOG.md`.
- Browser FPS, draw calls, memory, and server frame-time measurements are still pending; no numeric claims are made for them.

## 5. Quality gate status

- [x] Deterministic flight and handling regressions verified
- [x] Client intent/interpolation and graphics preference tests verified
- [x] Two real WebSocket clients verified
- [x] Server-authoritative movement, assistance, and cheat rejection verified
- [x] Server-authoritative combat/destruction/respawn verified
- [x] Latency/jitter/loss harness produced real measured results
- [x] Disconnect/token recovery verified
- [ ] Manual two-window WebGL/browser QA and console review
- [ ] Browser performance measurements and transport decision for production
