# Asset Register — SKYFRONT (spec §13)

Tracks asset inventory, license, and integration status. **Free ≠ unrestricted — every license is checked.** The current prototype uses original procedural code and no downloaded media assets.

## Integrated prototype assets

| Asset | Source | License / provenance | Format | Status | Use |
|---|---|---|---|---|---|
| SF-16 Falcon / SF-15 Phantom / SF-X Wraith visual models | `client/src/aircraft/AircraftModel.js` | Original procedural code for this project | Runtime Three.js geometry/materials | Integrated prototype | Player and remote aircraft |
| Terrain, canyon, airbase, sky, water, clouds | `shared/terrain.js`, `client/src/render/Environment.js` | Original procedural code | Runtime geometry/shaders/canvas texture | Integrated prototype | Representative arena |
| Particles and synthesized audio | `client/src/render/Effects.js`, `client/src/audio/AudioEngine.js` | Original procedural code | Runtime effects/WebAudio | Integrated prototype | Feedback |

No external GLB/GLTF/Blender files are registered as integrated assets. No Blender executable or source asset files were found in the workspace.

## Candidate asset register — not approved for use

| Candidate source | Intended use | License status | Action |
|---|---|---|---|
| Poly Haven models/textures/HDRIs | Future structures, PBR materials, IBL | Verify each asset and license before download | Candidate only |
| ambientCG textures | Future PBR materials | Verify each asset and license before download | Candidate only |
| Kenney kits | Future airbase/city props | Verify per-pack license and attribution | Candidate only |
| Independent aircraft artists / marketplaces | Future GLB aircraft | Verify commercial, redistribution, attribution, and source-file terms | Candidate only |

## Required attribution and source rules

- Re-check every license at integration time; record author, source URL, license, modifications, and attribution location.
- CC BY items require the specified credit; NC/ND or unclear/restricted items are excluded from a commercial build.
- Preserve original `.blend`/source files where available and ship optimized exports separately.
- Large model weights and expensive generation/training workloads require explicit user approval.
- Do not copy code or assets from restricted, proprietary, or non-commercial repositories.

## Process rules (spec §13, framework §14)

- Select a representative set first; do not bulk-download hundreds of models.
- Keep original assets separate from optimized exports.
- Blender and MCP-for-Blender remain future tooling options, not completed integrations.
