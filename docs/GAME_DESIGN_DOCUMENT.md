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

Fixed-timestep simulation. Pitch/roll/yaw, lift, drag, thrust, gravity, air density, angle of attack, stall, G-force feedback, energy management, afterburner, control-surface animation, gear, takeoff/landing, airbrakes, high-speed handling. Three assist levels: **Arcade / Assisted / Advanced**. Aircraft must not handle identically.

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

PBR materials, hydraulic-erosion terrain, water sim, emissive lighting, volumetric smoke, particles, wingtip vortices, volumetric light, motion blur, color grading, shock diamonds, Mach cone, quaternion rotation. All configurable & profiled.

## 9. Multiplayer & social (spec §10, §11)

Authoritative servers; client prediction + reconciliation + interpolation; interest management; matchmaking; parties; squadrons; regional servers; persistent profiles; leaderboards; reports/moderation; anti-cheat. Account, progression, matchmaking, and live-sim are **separate systems**.

## 10. UI/UX (spec §15)

Aviation-inspired premium UI: main menu, hangar, aircraft select, customization, world map, lobby, squadron, matchmaking, briefing, cockpit HUD (radar, targeting, speed, altitude, heading, engine, damage), pause, settings, leaderboards. No fake buttons, no clutter.

## 11. Audio (spec §16)

Engine idle/accel/afterburner, wind, ambience, cockpit, radio, weapons, missile warning, explosions, flyby, distant battles — state- and perspective-reactive. Original/licensed only.

## 12. Honesty register (framework §19)

- **Implemented in this prototype (Phase 1–4):** one detailed procedural fighter, smooth 3D flight, animated control surfaces, believable chase/cockpit camera, representative environment (terrain+canyon+water+airbase+sky+clouds), afterburner/shock-diamond/vortex VFX, synthesized engine audio, **2+ real networked players**, server-authoritative movement **and** combat, complete testable dogfight (guns, projectiles, damage, destruction, respawn).
- **Planned, not yet built:** full open world streaming, all 12 modes, GLB aircraft integration, missile lock/countermeasures, squadrons/ranked/leaderboards, water sim fidelity, volumetric clouds, terrain erosion pipeline.
- We do **not** claim the game is complete.
