# Roadmap — SKYFRONT (spec §18)

Phased, incremental, testable. Each phase ends with a build+test gate.

- **Phase 1 — Discovery & Research** ✅ PDF + spec read, engine chosen, 13 planning deliverables, dependencies installed.
- **Phase 3/4 — Playable Flight + Authoritative Dogfight** ✅ automated implementation gate: procedural fighter, shared flight model, animated surfaces, cameras, representative environment, effects/audio, prediction/interpolation, **two real WebSocket clients**, authoritative movement/combat, destruction/score/respawn, and reconnect. `npm test` passes. **Manual two-window WebGL QA remains open.**
- **Phase 5 — Combat depth:** lock-on missiles, missile warning, flares/countermeasures, subsystem damage, score/assists.
- **Phase 6 — Environment & assets:** licensed GLB aircraft integration, eroded terrain pipeline, airbase landing/gear physics, water fidelity, sky/IBL, volumetric clouds.
- **Phase 7 — Open World:** streamed regions (six biomes), terrain clipmap LOD, AI aircraft, dynamic missions, weather, territorial control, interest management at scale.
- **Phase 8 — Game modes:** matchmaking, Total Air War, Squadron War, Airbase Capture, Escort, Ground Strike, Survival, Co-op, Ranked, Training, Custom.
- **Phase 9 — Progression & social:** profiles, unlocks, economy, squadrons, leaderboards, parties, persistent backend, anti-cheat, moderation.
- **Phase 10 — Visual polish:** Rayleigh/volumetric light, crepuscular rays, motion blur, color grading, destruction, audio mix.
- **Phase 11 — Optimization & QA:** profile CPU/GPU/net/memory/load; object pooling; LOD; browser and multi-client QA.
- **Phase 12 — Release prep:** builds, server deployment, documentation, deployment, monitoring.

## Transport gate (production decision still open)

The prototype uses WebSocket and has a real measured impaired-link RTT table in `PERFORMANCE_LOG.md`. Before production release, compare WebRTC DataChannels behind the `NetChannel` interface and re-measure. No transport benchmark or production readiness is invented here.
