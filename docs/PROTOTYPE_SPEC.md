# Prototype Specification — Phase 3/4 Milestone (spec §20 first task)

**Goal:** the smallest *complete, cohesive* slice that proves the foundation before world-scale work. One cohesive dogfight, not disconnected demos. The current increment adds flight handling and graphics controls without claiming the full game is complete.

## Acceptance criteria and status

1. **Detailed fighter aircraft** — implemented as a procedural PBR jet with fuselage, swept wings, stabilators, vertical fin, animated ailerons/elevators/rudder, cockpit glazing, navigation lights, and afterburner nozzle. A licensed GLB upgrade is deferred to Phase 6.
2. **Smooth three-dimensional flight** — implemented shared fixed-step quaternion flight model with smoothed body rates, lift/drag/thrust/gravity, air density, AoA/stall falloff, G-force, control authority, assistance modes, and velocity alignment. Automated determinism, handling, stall/recovery, energy-control, and spawn-soak checks pass.
3. **Working control surfaces** — implemented and driven by local or replicated control intent.
4. **Believable prototype camera** — implemented smoothed chase and cockpit cameras with speed-dependent FOV. Rendered camera QA remains a manual checklist item.
5. **Representative environment** — implemented deterministic chunked terrain, carved canyon/simple water, sky/sun, clouds, and a lit airbase. Full erosion/clipmap/six-region streaming is deferred.
6. **Engine effects and audio** — implemented procedural afterburner flames, shock diamonds, conditional vapor cone, wingtip vapor particles, explosions, and synthesized WebAudio engine/wind/guns/explosions. Browser audio still requires the manual preview checklist.
7. **Two or more actual networked players** — implemented real WebSocket clients; automated two-client join and reconnect tests pass. Manual two-window visual verification remains open.
8. **Server-authoritative movement and combat** — implemented and tested: clients send intent only; fabricated position/health/score and stale input are rejected; server validates cooldowns, projectiles, damage, destruction, and scores. Assistance intent is included in the validated input.
9. **Complete testable dogfight slice** — implemented guns/projectiles, target HUD, damage, destruction + explosion, respawn, scoreboard, and kill feed. Automated combat simulation and real-client transport/dogfight tests pass.
10. **Flight and graphics lab** — implemented Arcade/Assisted/Advanced handling, G/AoA/Mach/stall telemetry, Low/Medium/High/Ultra/Custom graphics, custom sliders and persistence, optional post-processing, and an FPS diagnostic. Browser rendering and performance QA remain open.

## Explicitly deferred

Open-world streaming beyond the representative chunks, all 12 modes, licensed GLB aircraft, missiles/lock/flares, squadrons/ranked/leaderboards, full water/volumetric fidelity, production WebRTC, persistent accounts/progression, monetization, and historical lag compensation.

## Controls

- **Pitch:** S / ↓ pulls up; W / ↑ pushes down
- **Roll:** A/D or ←/→
- **Yaw:** Q/E
- **Throttle:** Shift/Ctrl
- **Afterburner:** hold F; Shift also engages once throttle is above 90%
- **Airbrake:** B
- **Fire:** Space
- **Camera:** C
- **Respawn:** R (request only while destroyed; automatic respawn also occurs)
- **Graphics:** menu/HUD preset selectors and Custom settings panel
- **Assistance:** menu/HUD Arcade, Assisted, or Advanced selector

## How to run

```bash
npm install
npm start          # HTTP client + authoritative WebSocket server on 0.0.0.0:8080
# Open the Arena Live Preview; open a second window for a second pilot.
npm test           # headless flight + client/transport + two-player authority + combat + RTT tests
```

## Verification boundary

The automated headless suite passes. Browser/WebGL rendering, audio, graphics persistence in a real browser, and two-window visual behavior **must be manually checked in Live Preview and remain open**. They are not claimed as tested by the Node suite. See `TESTING.md` for the checklist and `PERFORMANCE_LOG.md` for measured network results.
