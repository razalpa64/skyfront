# Repository Compatibility Matrix — SKYFRONT (spec §5, framework §2/§14)

Research is read-only unless a dependency is explicitly listed as installed. No reference repository code or assets were copied into SKYFRONT.

| Repository | Type | License / status | Engine compat | Value to us | Decision |
|---|---|---|---|---|---|
| ScrambleSim/Scramble | MP flight sim | AGPL-3.0 code / CC BY-NC-SA 2.0 assets | Godot | Flight-simulator research | Read-only; excluded from commercial asset reuse |
| nickyvanurk/voidfall | Browser MP dogfight | Proprietary/reference-only README | Three.js/browser | Networking patterns only | Read-only; no code copied |
| cfaigle/dogfight | Godot dogfight | No detected license | Godot | Controls/features reference | Read-only; no code/assets copied |
| ahujasid/mcp-for-blender | Blender automation | GPL-3.0 | Blender | Asset-production research | Research only; not integrated |
| mrdoob/three.js | Engine | MIT | Browser | Client renderer and math | **Required npm dependency** |
| BabylonJS/Babylon.js | Engine | Apache-2.0 | Browser | Alternative engine | Not selected |
| godotengine/godot | Engine | MIT | Native | Alternative engine | Not selected for browser prototype |
| microsoft/TRELLIS.2 | 3D generation | Research; heavy weights/hardware | PyTorch | Future asset generation | Unnecessary now; approval required |
| TokisanGames/Terrain3D | Terrain | MIT | Godot | Terrain if Godot | Not applicable to current engine |
| RodZill4/material-maker | Materials | GPL | Godot/standalone | PBR authoring research | Optional future tool |
| JannisX11/blockbench | Modeling | GPL | Standalone | Low-poly modeling | Optional future tool |
| Auburn/FastNoiseLite | Noise/erosion | MIT | Any | Future terrain research | Not installed |
| jrouwe/JoltPhysics | Physics | MIT | Native | Rigid-body physics | Unnecessary for custom flight prototype |
| dimforge/rapier | Physics | MIT (dual) | Any/WASM | Rigid-body physics | Unnecessary for custom flight prototype |
| guillaumeblanc/ozz-animation | Animation | MIT | Any | Future skeletal animation | Optional Phase 6 |
| zeux/meshoptimizer | Mesh optimization | MIT | Any | Future LOD/compression | Recommended later; not installed |
| turanszkij/WickedEngine | Engine | MIT | Native/DX12 | Render-tech research | Not selected |

**Conclusion:** The prototype depends only on **three** (client) and **ws** (server). Reference repositories inform design but are not installed or combined as engines. The master prompt's Blender/MCP suggestions were evaluated, not blindly adopted; Blender tooling and source assets are unavailable in this environment.
