# Development Log — SKYFRONT

Chronological record of decisions and builds (framework §17 maintain).

## 2026-12-26 — Phase 1: Discovery & Research
- Read the attached six-page `Universal_AI_Game_Development_Master_Prompt.pdf`: research first, select one primary engine, build incrementally, measure optimization, and keep completed/planned features distinct.
- Inspected the initial repository and researched engine/repository candidates. Three.js + Node was selected for the browser prototype; no second complete engine was added.
- Produced the engine, game design, architecture, multiplayer, flight, world, asset, licensing, dependency, performance, testing, and roadmap documents.
- Researched Scramble, Voidfall, Dogfight, and MCP-for-Blender. Restricted/proprietary/non-commercial code and assets were not copied. Blender was not installed and no `.blend`, `.glb`, or `.gltf` source files were found.
- Installed runtime dependencies `three` and `ws`.

## 2026-12-26 — Phase 3/4: Playable flight + authoritative dogfight prototype
- Built `shared/` deterministic core: constants, protocol, mathx, terrain, flight model.
- Built `server/`: HTTP static + WebSocket game server on one port, 60 Hz simulation, validated intent, combat/cooldowns/damage/destruction/score/respawn, token reconnect, and latency injector.
- Built `client/`: Three.js renderer, procedural aircraft with articulated surfaces and engine effects, chunked environment, particles, synthesized WebAudio, HUD, input, prediction/reconciliation, and remote interpolation.
- Built the initial real-client WebSocket acceptance suite. Automated tests passed; manual two-window WebGL/browser QA remained open.

## 2026-12-26 — Flight handling + graphics lab increment
- Expanded the shared flight model with smoothed control demands/angular rates, assistance modes, altitude-dependent thrust, stall/sideslip telemetry, and tuning for all three aircraft classes.
- Added authoritative telemetry and assistance intent while preserving intent-only client authority.
- Added Low/Medium/High/Ultra/Custom graphics presets, custom controls and persistence, shadow/terrain/cloud/water/particle controls, optional post-processing, and an FPS diagnostic.
- Added procedural cockpit/chase presentation, a live menu showcase, instanced airbase details, nearest-first frame-budgeted terrain streaming, and corrected remote telemetry interpolation.
- Fixed assist preservation in pending input replay, undefined interpolation variables, stale-socket reconnect races, failed-send replay accounting, and missing-asset HTML fallback behavior.
- Added `test/flight_test.js`, `test/client_test.js`, and `test/net_channel_test.js`; retained and expanded `test/net_test.js`.
- **Automated gate:** `npm test` passes. The last recorded impaired-link run measured 12 successful samples / 13 attempts, **67.3 ms average RTT** (64.1–73.1 ms) with 30 ms one-way latency, 8 ms jitter, and 5% loss. Fresh runs vary.
- **Manual gate:** Live Preview is served on port 8080. Rendered two-window WebGL, graphics/audio behavior, and browser performance QA remain open; they are not claimed as completed.

## Next
- Complete manual two-window browser QA and record actual browser FPS/draw-call/server-step measurements before optimization claims.
- Evaluate licensed original Blender/GLB assets only when actual tooling and source files are available; do not claim Blender integration now.
- Phase 5: weapons depth (missiles, lock, countermeasures, subsystem damage).
- Phase 6: licensed GLB aircraft integration, landing/gear physics, and higher-fidelity environment assets.
- Phase 7: six-region open-world streaming and world events.
- Monetization, accounts, and persistent progression are not implemented.
