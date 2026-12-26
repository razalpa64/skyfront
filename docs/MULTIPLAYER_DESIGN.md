# Multiplayer Design — SKYFRONT (spec §10, §11, §18)

## 1. Principles

- **Authoritative server, untrusted clients.** A client may send only *intent* (control inputs, throttle, fire) and a sequence number. It may never assert position, velocity, health, score, or match outcome.
- **Shared deterministic model.** The same `flightmodel.js` runs on server (truth) and client prediction. Reconciliation restores server state and replays unacknowledged intents; residual error is corrected by later snapshots.
- **Measured, not assumed.** Latency results come from the actual netsim/WebSocket harness. No production transport verdict is claimed from localhost alone.

## 2. Connection & session — implemented prototype behavior

- Client connects to a same-origin WebSocket (`ws` or `wss` depending on the page protocol).
- `join` carries callsign, optional aircraft class, and optional session token. The server assigns `playerId`, `token`, aircraft class, and spawn state.
- Reconnect sends the token in `join`; if the disconnected pilot is still retained, the server resumes the same ID and starts a new input sequence epoch.
- Disconnected pilots are retained for **15 seconds**, then removed. There is no persistent profile database in this milestone.
- Join is idempotent and the browser retries if a welcome packet is lost.

## 3. Tick rates — implemented configuration

| Channel | Rate | Notes |
|---|---|---|
| Simulation (server) | 60 Hz fixed | `dt = 1/60`; server interval loop |
| Input send (client→server) | 30 Hz | sequenced intent; stale sequences rejected |
| Snapshot (server→client) | 20 Hz | full small-arena snapshot, immutable at send time |
| Interpolation render delay | 100 ms | remote entities rendered from a receive-time buffer |

Delta encoding, input redundancy, packet prioritization, and interest-management scaling are not implemented yet.

## 4. Client-side prediction & reconciliation

1. Client captures input, sends it at 30 Hz, and keeps unacknowledged `{seq, input}` entries.
2. Client integrates its own aircraft with the shared fixed-step model between snapshots.
3. On snapshot, the client restores the authoritative state, discards entries acknowledged by the server tick, and replays remaining intents.
4. Later snapshots correct residual divergence. This is a prototype reconciler, not a claim of exact prediction under arbitrary packet loss.

## 5. Remote entity interpolation

- Each client keeps a bounded snapshot buffer with local receive timestamps.
- Render time is `now - 100 ms`; surrounding samples are found and position/velocity/control state are interpolated, with quaternion slerp for attitude.
- The server remains authoritative for every remote aircraft.

## 6. Interest management

- **Phase 3/4 arena:** all connected players are included (small N).
- **Phase 7 open world:** planned spatial hash/grid interest radius, plus always-relevant self/party/objective entities. Not implemented in this milestone.

## 7. Combat validation — implemented prototype behavior

- `fire` → server validates cooldown → spawns a server projectile.
- Projectiles integrate server-side; terrain and sphere-vs-aircraft hits are resolved server-side. The owner is excluded from hits in this prototype.
- Damage, destruction, explosion/kill events, and kill/death score are server-derived; clients render them.
- Ammo, assists, missiles, countermeasures, and historical lag compensation are deferred.

## 8. Anti-cheat stance

- Position, orientation, velocity, health, projectiles, and scores are server-derived; fabricated state fields are ignored.
- Inputs pass through the same flight model and are clamped server-side; stale sequence numbers cannot overwrite newer intent.
- Future: input replay audit, server-side sanity bounds, and native anti-cheat integrations.

## 9. Transport & latency plan

- **Now:** WebSocket (`ws`) with an injectable one-way link model for latency, jitter, and loss.
- **Measured prototype result:** see `PERFORMANCE_LOG.md`; the latest test prints actual RTT samples rather than assumed values.
- **Upgrade path:** WebRTC DataChannels behind the same `NetChannel` interface for production fast-aerial transport, with WebSocket retained for signaling if appropriate.
- **Budget:** prototype target RTT below 120 ms is a design target, not a proven universal result. A production WS-vs-WebRTC decision remains open and requires additional measurements.

## 10. Matchmaking / parties / squadrons

- **Phase 3/4:** manual join into one dogfight arena.
- **Phase 8+:** region selection, matchmaking, party invites, and squadron rosters as separate services.
- Accounts, persistent progression, moderation, and live operations are Phase 9+ systems, not part of this prototype.
