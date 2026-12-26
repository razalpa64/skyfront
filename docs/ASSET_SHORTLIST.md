# Asset Shortlist — SKYFRONT (spec §13)

A representative set should be selected first; bulk downloads are avoided (framework §14). **No external aircraft, environment, texture, HDRI, or audio assets have been downloaded or integrated in this prototype.**

## Current procedural inventory (original code)

- `client/src/aircraft/AircraftModel.js`: procedural fuselage, swept wings, stabilators, vertical fin, cockpit, articulated control surfaces, navigation lights, afterburner flames, shock diamonds, and vapor cone.
- `shared/terrain.js` + `client/src/render/Environment.js`: deterministic heightfield, canyon, terrain chunks, sky, simple water, sprite clouds, and original airbase geometry.
- `client/src/render/Effects.js` + `client/src/audio/AudioEngine.js`: procedural particles and synthesized WebAudio effects. No sampled sound assets are used.

These are prototype assets, not finished production models or a claim of Blender integration.

## Candidate sources for a later, separately approved asset phase

The following are research candidates only. Each individual asset must be opened and its license, attribution, commercial-use, and redistribution terms verified before download or use:

- Poly Haven models/textures/HDRIs.
- ambientCG PBR textures.
- Kenney asset kits (license varies by pack).
- Original aircraft candidates from aircraft-model marketplaces or independently commissioned artists.

Do not infer that a listing is CC0 or commercially reusable merely because it is free. Restricted, proprietary, non-commercial, or unclear-license repositories/assets are excluded from copying.

## Tooling status

- Blender is **not installed** in the current environment.
- No `.blend`, `.glb`, or `.gltf` source files were found in the repository.
- `ahujasid/mcp-for-blender` was researched as a GPL-3.0 community integration; it was **not installed, run, or integrated**.
- Future pipeline: original `.blend` source, UVs, PBR materials, rigging/animation, collision/LOD exports, optimized GLB, and engine integration. Large model weights or generation workloads require explicit approval.
