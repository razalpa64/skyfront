# Testing — SKYFRONT (framework §17, spec §18)

**Rule:** Build, run, test, fix, repeat. Distinguish completed vs planned. Never fake.

## 1. Automated acceptance test — completed

Run:

```bash
npm test
```

`test/net_test.js` is headless Node + real `ws` clients; it does not import WebGL or browser code. The current suite verifies:

- **Authoritative combat simulation:** projectile hit, damage, destruction, explosion event, kill/death score, and respawn with class health restored.
- **Two real players:** two WebSocket clients receive distinct IDs and validated aircraft classes.
- **Server authority:** fabricated client position, health, and score fields are ignored; throttle is clamped; accepted flight intent changes the server-simulated attitude.
- **Server cooldown:** a 12-message fire burst produces only the server-validated number of projectiles (observed 2 in the latest run).
- **Disconnect recovery:** closing a client marks it disconnected; reconnecting with its token resumes the same player ID.
- **Real-client network dogfight:** one WebSocket client sends fire intent; the server projectile destroys the other client, awards score, and processes a respawn request.
- **Measured impaired-link RTT:** 30 ms one-way latency + 8 ms jitter + 5% loss; latest run: 12 successful samples / 13 attempts, **66.9 ms average**, **61.9–70.1 ms** range. Fresh numbers print on every run.
- **Flight sanity:** shared flight-model determinism and a spawn soak are checked separately in the test setup; the spawn faces across the arena rather than into the ground.

## 2. Client smoke — manual Live Preview checklist

- [ ] Load the preview and confirm WebGL renders without console errors.
- [ ] Aircraft spawns at the airbase; HUD shows speed, altitude, heading, throttle, health, and target information.
- [ ] WASD/arrows fly; control surfaces animate; C switches chase/cockpit cameras.
- [ ] F/Shift afterburner, shock diamonds, vortices, synthesized engine/wind, and gun audio respond to state.
- [ ] Open a **second browser window** → two real aircraft appear and move through server snapshots.
- [ ] Fire with Space → server-created tracers; a hit produces damage feedback; destruction produces explosion, score, and respawn.
- [ ] R requests respawn only while destroyed; disconnect/reconnect UI recovers with the session token.
- [ ] Performance/quality selector changes rendering without breaking the simulation.

These browser items are **not marked complete** by the headless test.

## 3. Physics sanity

- `shared/flightmodel.js` is imported by both server simulation and client prediction; it contains no Three.js dependency.
- Fixed dt is `1/60`; attitude uses quaternions.
- Lift/drag/thrust/gravity, AoA stall falloff, G-force, and velocity-alignment grip are implemented.
- A longer rigid-body inertia/spin model remains deferred.

## 4. Performance checks

- Network RTT is measured by the automated harness and recorded in `PERFORMANCE_LOG.md`.
- Browser FPS, draw calls, memory, and server frame-time measurements are still pending; no numeric claims are made for them.

## 5. Quality gate status

- [x] Two real WebSocket clients verified
- [x] Server-authoritative movement and cheat rejection verified
- [x] Server-authoritative combat/destruction/respawn verified
- [x] Latency/jitter/loss harness produced real measured results
- [x] Disconnect/token recovery verified
- [ ] Manual two-window WebGL/browser QA and console review
- [ ] Browser performance measurements and transport decision for production
