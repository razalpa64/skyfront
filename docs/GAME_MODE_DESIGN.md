# Game Mode Design — SKYFRONT (spec §3, §18)

**Purpose:** define the mode portfolio without building the whole game at once. The Phase 3/4 prototype implements only the Dogfight Arena slice; every other mode below is planned unless explicitly marked implemented.

## Priority and shared rules

1. **Dogfight Arena** — first complete playable core (Phase 3/4).
2. **Open World** — persistent exploration and dynamic encounters (Phase 7).
3. **Total Air War / Squadron Warfare / Airbase Capture** — large-scale objective play (Phases 7–8).
4. **Escort / Ground Strike / Survival / Co-op** — coordinated PvE and mission play (Phase 8).
5. **Ranked Arena / Training / Custom Matches** — competitive and private experiences (Phases 8–9).

All modes use the same authoritative flight, damage, projectile, score, and respawn rules. Clients never decide positions, damage, cooldowns, scores, or match outcomes. Matchmaking, persistent profiles, parties, and rankings are separate backend systems, not hidden in the arena prototype.

## Mode cards

### A. Open World — planned Phase 7
- Persistent streamed regions: snowy north, desert/canyon west, coastal city east, tropical south, industrial/military center, offshore carriers.
- Free exploration, random encounters, dynamic missions, weather, AI aircraft, airbase discovery, and changing territorial control.
- Players may leave combat and continue flying; large battles can alter world state.

### B. Dogfight Arena — implemented prototype
- Individual or team formats, leaderboards and tournaments in the full design.
- Prototype: two or more real clients in one arena, guns, server-validated damage/destruction, score, and respawn.
- Future: matchmaking, ranked formats, assists, missiles, and persistent leaderboards.

### C. Total Air War — planned Phase 8
- Large team battles with multiple squadrons, strategic objectives, airbases, and territory control.
- Server-driven objective ticks and faction scores; interest management scales with player count.

### D. Squadron Warfare — planned Phase 8/9
- Organized squadrons compete for air superiority and territory.
- Squadron rosters, liveries, shared events, and persistent standing are separate progression systems.

### E. Airbase Capture — planned Phase 8
- Teams contest strategic airfields; capture progress and ownership are server-authoritative.
- Captures provide spawn/airspace advantages without trusting client capture messages.

### F. Escort Operations — planned Phase 8
- Protect friendly aircraft while completing coordinated objectives against AI or opposing pilots.
- Escort health, route progress, and failure conditions resolve on the server.

### G. Ground Strike — planned Phase 8
- Attack fictionalized ground objectives while defending against aerial opposition.
- Ground targets, weapon roles, and damage are validated by the authoritative simulation.

### H. Survival — planned Phase 8
- Increasingly difficult AI aircraft waves, environmental hazards, and challenging encounters.
- Wave difficulty and rewards are server-driven; no client-reported survival state.

### I. Cooperative Operations — planned Phase 8/9
- Players cooperate against challenging AI enemies and environmental threats.
- Shared mission state, friendly fire policy, and rewards are authoritative.

### J. Ranked Arena — planned Phase 8/9
- Matchmaking, rankings, seasons, leaderboards, and tournaments.
- Rating changes occur only after server-confirmed match results; persistent storage is Phase 9.

### K. Training — planned Phase 8
- Flight school, tutorials, test flights, and aircraft mastery.
- Uses the same flight model with scripted objectives and optional assistance settings.

### L. Custom Matches — planned Phase 8
- Private lobbies with adjustable rules and settings.
- Host settings are validated by the server; custom lobbies never weaken authority or anti-cheat rules.

## Prototype boundary

The playable milestone is a cohesive Dogfight Arena, not a collection of disconnected mode demos. The other modes remain design commitments for later phases and are not represented as implemented.
