# Performance Budget — SKYFRONT (framework §13, spec §18)

These are **design targets and configured limits**, not measured results unless `PERFORMANCE_LOG.md` explicitly says so. The prototype has not completed browser CPU/GPU profiling.

## Client target (mid-range GPU, 1080p)

| Metric | Budget | Current verification |
|---|---|---|
| Frame time | ≤ 16.6 ms (60 FPS) | FPS diagnostic exists; no validated browser result |
| Draw calls | ≤ 300 | Instancing and shared materials implemented; draw calls not measured |
| Triangles on screen | ≤ 2.5M | No browser measurement yet |
| Texture memory | ≤ 2 GB | Procedural textures are small; no GPU memory measurement yet |
| JS heap | ≤ 512 MB | No heap measurement yet |

## Server target (authoritative, per arena)

| Metric | Budget | Current verification |
|---|---|---|
| Sim step | ≤ 4 ms @ 60 Hz, N≤32 | No server CPU benchmark yet |
| Snapshot bandwidth | ≤ 4 KB/s/player | No bandwidth measurement yet |
| CPU | ≤ 1 core per ~4 arenas | Single prototype arena only |

## Network target feel

| Condition | Target feel |
|---|---|
| RTT < 50 ms | Excellent |
| RTT 50–120 ms | Good with interpolation |
| RTT 120–250 ms | Acceptable with 100 ms interpolation, subject to testing |
| Loss ≤ 2% | Expected to be manageable; not universally guaranteed |
| Loss > 5% | Degraded; warn user and test recovery |

Actual impaired-link results are recorded in `PERFORMANCE_LOG.md`; they are sandbox measurements, not production guarantees.

## Configured graphics tiers

| Preset | Render scale | Shadows | Terrain radius / segments | Clouds | Water segments | Post-processing |
|---|---:|---|---|---:|---:|---|
| Low | 0.75 | off | 1 / 8 | 6 | 12 | off |
| Medium | 1.0 | off | 2 / 12 | 16 | 20 | off |
| High | 1.25 | 1024 map | 2 / 16 | 32 | 32 | composer on; bloom off |
| Ultra | 1.5 | 2048 map | 3 / 22 | 52 | 48 | composer, bloom, speed blur on |
| Custom | 0.5–2.0 | optional | 0–4 / 6–28 | 0–64 | 4–64 | independently selectable |

These values are knobs for hardware-appropriate testing, not claims that every tier meets the budget. Terrain generation is nearest-first and frame-budgeted; repeated airbase markings/lights are instanced; particle counts are capped. Browser profiling is still required before optimization claims.

## Future optimizations

Spatial collision hashing, terrain clipmap/LOD refinement, texture compression/streaming, object pooling, asynchronous asset loading, WebRTC transport comparison, and browser CPU/GPU/memory profiling remain open.
