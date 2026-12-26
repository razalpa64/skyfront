# Game Design Document — SKYFRONT (Working Title)

*Owner: Game Director / Lead Designer. Source of truth for "what" we build. See ARCHITECTURE.md for "how".*

## 1. Core identity

- **Title:** SKYFRONT — "The sky is the battlefield. The entire world is your arena."
- **Genre:** Open-world aerial combat · flight simulation · competitive multiplayer · military aviation action.
- **Promise:** A persistent living world where you own aircraft, form squadrons, capture airbases, fight massive battles, and climb competitive ranks. Aircraft feel like powerful machines; the world feels enormous and alive; multiplayer feels like real people sharing the same sky.

## 2. Core gameplay loop

1. Enter world / lobby → select & customize aircraft.
2. Spawn at an airbase or carrier (Open World) or in a match (Dogfight / TAW).
3. Fly, explore, engage, complete objectives.
4. Combat resolves via server-authoritative weapons; score, assists, captures accrue.
5. Destroyed → respawn (with brief timeout) or return to hangar.
6. Earn progression: unlocks, economy, squadron standing, ranked points.
7. Long-term: territory control changes the world state.

## 3. Player & aircraft progression

- **Pilot profile:** persistent identity, stats, match history, leaderboard rank.
- **Aircraft progression:** unlock tiers, customization (paint, squadron liveries, stats mods), mastery.
- **Aircraft classes:** lightweight fighter, multirole, heavy air-superiority, stealth, interceptor, carrier-based, experimental. Each has distinct geometry, engine, handling, weight, stability, fuel, VFX, sound.

## 4. Flight mechanics (spec §7)

Fixed-timestep simulation. Pitch/roll/yaw, lift, drag, thrust, gravity, air density, angle of attack, stall, G-force telemetry, energy management, afterburner, control-surface animation, airbrakes, and high-speed handling are implemented in the prototype. Gear, takeoff/landing, and full rigid-body handling are planned. Three assist levels: **Arcade / Assisted / Advanced**. Aircraft have distinct handling curves.

## 5. Combat system (spec §8)

Fictionalized competitive air combat: targeting, lock indicators, weapon cooldowns, projectile simulation, missile warning, countermeasures/flares, aircraft & subsystem damage, destruction, hit feedback, score & assists. **All outcomes validated by the authoritative server.**

## 6. Game modes (spec §3, §18)

Priority order (do not build all at once):
1. **Dogfight Arena** (Phase 4 — first complete testable milestone).
2. **Open World** (Phase 7) — streamed regions, airbases, dynamic missions, AI aircraft, weather, territorial control.
3. **Total Air War** — large-scale multi-squadron objective battles.
4. **Squadron Warfare**, **Airbase Capture**, **Escort**, **Ground Strike**, **Survival**, **Co-op Ops**, **Ranked Arena**, **Training**, **Custom Matches**.

## 7. World design (spec §4)

Seamless-feeling world of streamed regions, each with a distinct identity:
- **North** snowy mountains · **West** desert & canyons · **East** modern coastal city · **South** tropical islands/ocean · **Central** industrial/military · **Offshore** carriers/naval.
- Built from streamed regions, terrain LOD, distance sim culling. **No single enormous mesh.**

## 8. Cinematic VFX priority (spec §9, §5)

Current prototype: PBR procedural materials, deterministic terrain/simple water, emissive lighting, particles, wingtip vortices, optional color grading/grain/vignette/speed blur, shock diamonds, Mach cone, and quaternion rotation. Hydraulic erosion, advanced water, volumetric smoke/light, and finished cinematic effects are planned and must be profiled before claims.

## 9. Multiplayer & social (spec §10, §11)

Authoritative servers; client prediction + reconciliation + interpolation; interest management; matchmaking; parties; squadrons; regional servers; persistent profiles; leaderboards; reports/moderation; anti-cheat. Account, progression, matchmaking, and live-sim are **separate systems**.

## 10. UI/UX (spec §15)

Aviation-inspired premium UI: main menu, hangar, aircraft select, customization, world map, lobby, squadron, matchmaking, briefing, cockpit HUD (radar, targeting, speed, altitude, heading, engine, damage), pause, settings, leaderboards. No fake buttons, no clutter.

## 11. Audio (spec §16)

Engine idle/accel/afterburner, wind, ambience, cockpit, radio, weapons, missile warning, explosions, flyby, distant battles — state- and perspective-reactive. Original/licensed only.

## 12. Honesty register (framework §19)

- **Implemented in this prototype (Phase 1–4 + flight/graphics increment):** procedural fighter variants, deterministic 3D flight with assistance and telemetry, animated control surfaces, prototype chase/cockpit cameras, representative environment (terrain+canyon+simple water+airbase+sky+clouds), afterburner/shock-diamond/vortex VFX, synthesized engine audio, **2+ real networked players**, server-authoritative movement **and** combat, testable dogfight (guns, projectiles, damage, destruction, respawn), and Low/Medium/High/Ultra/Custom graphics with persistence and optional post-processing.
- **Planned, not yet built:** full open world streaming, all 12 modes, GLB/Blender integration, missile lock/countermeasures, squadrons/ranked/leaderboards, advanced water fidelity, volumetric clouds/light, terrain erosion pipeline, persistent progression, monetization, and finished cinematic rendering.
- We do **not** claim the game is complete, browser-validated, or monetization-ready.
