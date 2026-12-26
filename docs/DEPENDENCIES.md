# Dependencies & Tooling — SKYFRONT (framework §14)

Classification: **Required / Recommended / Optional / Dev-only / Asset-only / Incompatible / Unnecessary.**

## Runtime (installed)

| Package | Version | Class | Purpose |
|---|---|---|---|
| `three` | ^0.161 | **Required** | Client WebGL rendering, math, shaders |
| `ws` | ^8.17 | **Required** | Authoritative server WebSocket transport |

## Engine candidates evaluated (not all installed)

| Engine | Class | Decision |
|---|---|---|
| Three.js | Required (client) | Selected |
| Babylon.js | Optional | Fallback if Three.js blocks a needed feature |
| Phaser | Incompatible | 2D-only, not for 3D flight |
| Godot | Optional | Re-evaluate for native build |
| Unreal / Unity | Optional | Re-evaluate for console/standalone |

## Reference repositories (spec §5, framework §2) — research only, NOT installed blindly

| Repo | License | Value | Class |
|---|---|---|---|
| ScrambleSim/Scramble | AGPL + CC BY-NC-SA assets | MP flight ref; **asset license restricts commercial use** | Recommended (read) |
| nickyvanurk/voidfall | OSS | Browser MP dogfight networking ref (space) | Recommended (read) |
| cfaigle/dogfight | OSS (Godot) | Aircraft controls/weapons/AI/effects ref | Recommended (read) |
| harfang3d/dogfight-sandbox-hg2 | OSS | Air-to-air sim ref | Optional (read) |
| ahujasid/mcp-for-blender | OSS | Asset crew tool | Asset-only |
| mrdoob/three.js | MIT | Our engine | Required |
| BabylonJS/Babylon.js | Apache-2.0 | Alt engine | Optional |
| godotengine/godot | MIT | Alt engine | Optional |
| microsoft/TRELLIS.2 | Research | 3D gen — **heavy weights, needs approval** | Unnecessary (prototype) |
| TokisanGames/Terrain3D | MIT | Godot terrain (if Godot) | Optional |
| Auburn/FastNoiseLite | MIT | Noise/erosion | Recommended (Phase 7) |
| JoltPhysics / dimforge/rapier | MIT | Physics — we use custom flight model instead | Unnecessary (prototype) |
| guillaumeblanc/ozz-animation | MIT | Skeletal anim (if GLB rigs) | Optional (Phase 6) |
| zeux/meshoptimizer | MIT | LOD/compression | Recommended (Phase 7) |
| turanszkij/WickedEngine | MIT | Render tech ref | Optional |

## Installation rules

- Official README + license inspected before any install.
- Versions pinned where practical (`package.json`).
- Native addons (e.g. WebRTC `node-datachannel`) deferred until the WebRTC transport phase; not installed now to keep the prototype dependency-light and testable.
- Large downloads (TRELLIS weights, hundreds of models) require explicit user approval per framework §14.
