# Repository Compatibility Matrix — SKYFRONT (spec §5, framework §2/§14)

| Repository | Type | License | Engine compat | Value to us | Decision |
|---|---|---|---|---|---|
| ScrambleSim/Scramble | MP flight sim | AGPL code / CC BY-NC-SA assets | Godot | Architecture & MP patterns; **asset license NC = not for commercial** | Read-only reference |
| nickyvanurk/voidfall | Browser MP dogfight | OSS | Three.js/browser | Proves browser MP networking approach | Read-only reference |
| cfaigle/dogfight | Godot aircraft | OSS | Godot | Controls/weapons/AI/effects patterns | Read-only reference |
| harfang3d/dogfight-sandbox-hg2 | Air-combat sim | OSS | Hg2/C++ | Air-to-air sim reference | Optional read |
| ahujasid/mcp-for-blender | Blender automation | OSS | Blender | Asset crew tool | Asset-only (Phase 6) |
| mrdoob/three.js | Engine | MIT | Browser | **Our client engine** | Required |
| BabylonJS/Babylon.js | Engine | Apache-2.0 | Browser | Alt engine | Optional |
| godotengine/godot | Engine | MIT | Native | Alt engine | Optional |
| microsoft/TRELLIS.2 | 3D gen | Research | PyTorch | Concept/asset gen; **heavy GPU + weights** | Unnecessary now; approval needed |
| TokisanGames/Terrain3D | Terrain | MIT | Godot | Terrain if Godot | Optional |
| RodZill4/material-maker | Materials | GPL | Godot/standalone | PBR material authoring | Optional |
| JannisX11/blockbench | Modeling | GPL | Standalone | Low-poly modeling | Optional |
| Auburn/FastNoiseLite | Noise/erosion | MIT | Any | Terrain/erosion | Recommended (Phase 7) |
| jrouwe/JoltPhysics | Physics | MIT | Any | Rigid-body physics | Unnecessary (custom flight) |
| dimforge/rapier | Physics | MIT (dual) | Any/WASM | Physics | Unnecessary (custom flight) |
| guillaumeblanc/ozz-animation | Animation | MIT | Any | Skeletal anim for GLB | Optional (Phase 6) |
| zeux/meshoptimizer | Mesh opt | MIT | Any | LOD/compression | Recommended (Phase 7) |
| turanszkij/WickedEngine | Engine | MIT | Native/DX12 | Render-tech reference | Optional |

**Conclusion:** For the prototype we depend only on **three** (client) + **ws** (server). Reference repos inform design but are **not** installed or combined as engines (framework: do not combine complete engines).
