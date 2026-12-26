# Dependencies & Tooling — SKYFRONT (framework §14)

Classification: **Required / Recommended / Optional / Dev-only / Asset-only / Incompatible / Unnecessary.**

## Runtime (installed)

| Package | Version | Class | Purpose |
|---|---|---|---|
| `three` | ^0.161 | **Required** | Client WebGL rendering, math, shaders, post-processing addons |
| `ws` | ^8.17 | **Required** | Authoritative server WebSocket transport |

No Blender, MCP, physics-engine, model-generation, or native WebRTC dependency is installed.

## Engine candidates evaluated (not all installed)

| Engine | Class | Decision |
|---|---|---|
| Three.js | Required (client) | Selected |
| Babylon.js | Optional | Fallback only if Three.js blocks a needed feature |
| Phaser | Incompatible for this 3D flight prototype | 2D-focused |
| Godot | Optional | Re-evaluate for native build |
| Unreal / Unity | Optional | Re-evaluate for console/standalone |

## Reference repositories (research only, NOT installed blindly)

| Repo | License / status | Value | Class |
|---|---|---|---|
| ScrambleSim/Scramble | AGPL-3.0 + CC BY-NC-SA 2.0 assets | MP flight reference; restricted asset reuse | Read-only; excluded from commercial copying |
| nickyvanurk/voidfall | Proprietary/reference-only README | Browser MP dogfight networking reference | Read-only; no code copied |
| cfaigle/dogfight | No detected license | Aircraft controls/features reference | Read-only; no code/assets copied |
| ahujasid/mcp-for-blender | GPL-3.0 | Blender asset automation research | Research only; not integrated |
| mrdoob/three.js | MIT | Client engine | Required dependency |
| BabylonJS/Babylon.js | Apache-2.0 | Alternative engine | Not selected |
| godotengine/godot | MIT | Alternative engine | Not selected |
| microsoft/TRELLIS.2 | Research; heavy weights/hardware | 3D generation | Unnecessary now; approval required |
| TokisanGames/Terrain3D | MIT | Godot terrain | Not applicable to current engine |
| RodZill4/material-maker | GPL | PBR material authoring | Optional future tool |
| JannisX11/blockbench | GPL | Low-poly modeling | Optional future tool |
| Auburn/FastNoiseLite | MIT | Noise/erosion research | Not installed |
| JoltPhysics / Rapier | MIT / dual MIT-Apache | Physics | Unnecessary for custom flight prototype |
| ozz-animation | MIT | Future skeletal animation | Optional Phase 6 |
| meshoptimizer | MIT | Future mesh LOD/compression | Recommended later; not installed |
| Wicked Engine | MIT | Render-tech reference | Optional research |

## Installation rules

- Official README + license inspected before any install.
- Versions pinned where practical (`package.json` / lockfile).
- Native addons (for example WebRTC `node-datachannel`) are deferred until the WebRTC transport phase; not installed now to keep the prototype dependency-light and testable.
- Large downloads (TRELLIS weights, hundreds of models) require explicit user approval per framework §14.
- Blender and MCP-for-Blender are not current dependencies or completed integrations.
