# Performance Budget — SKYFRONT (framework §13, spec §18)

Targets are **budgets to design against**, measured in PERFORMANCE_LOG.md. Not yet all met (prototype).

## Client (target mid-range GPU, 1080p)
| Metric | Budget | Phase 4 status |
|---|---|---|
| Frame time | ≤ 16.6 ms (60 FPS) | Measured in HUD |
| Draw calls | ≤ 300 | Low (merged terrain, instanced) |
| Triangles on screen | ≤ 2.5M | Prototypes are tiny |
| Texture memory | ≤ 2 GB | Minimal (procedural + few) |
| JS heap | ≤ 512 MB | Pooled objects |

## Server (authoritative, per arena)
| Metric | Budget | Phase 4 status |
|---|---|---|
| Sim step | ≤ 4 ms @ 60 Hz, N≤32 | < 0.2 ms @ N≤16 (measured) |
| Snapshot bandwidth | ≤ 4 KB/s/player | ~2 KB/s/player @ 20 Hz |
| CPU | ≤ 1 core per ~4 arenas | Single arena trivial |

## Network
| Condition | Target feel |
|---|---|
| RTT < 50 ms | Excellent |
| RTT 50–120 ms | Good (interpolation covers) |
| RTT 120–250 ms | Acceptable with 100 ms interp |
| Loss ≤ 2% | Imperceptible (input redundancy) |
| Loss > 5% | Degraded; warn user |

## Quality tiers
- **Low:** no motion blur, no volumetric, 1k terrain, shadows off.
- **Medium:** motion blur, simple volumetric, 2k terrain, 1 shadow map.
- **High:** full VFX, volumetric light, crepuscular rays, 4k terrain, cascaded shadows.

All effects gated & profiled; never blindly reduced.
