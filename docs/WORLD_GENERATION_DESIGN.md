# World Generation Design — SKYFRONT (spec §4, §5)

## 1. Strategy

**No single enormous terrain mesh.** The world is a set of **streamed regions**, each a heightfield with its own LOD chain and distant impostor. The prototype (Phase 4/6) builds **one representative region** (mountains + canyon + river/lake + coastal strip + an airbase) to prove the pipeline; Phase 7 generalizes to the six biome regions.

## 2. Terrain representation

- Heightfield `H(x,z)` sampled on a grid. Base resolution ~1 m near camera, coarser with distance (clipmap-style concentric rings — spec §5.03).
- **Hydraulic erosion** (spec §5.02): run a GPU/CPU erosion pass on the heightfield to carve valleys, river channels, and canyons. Phase 4 uses a precomputed eroded heightfield for the demo region; Phase 7 makes it procedural per-region with a seed.
- **Texture splatting** (spec §5.03): blend grass/rock/snow/sand by slope + altitude + moisture into a splat map (or material weights), using PBR albedo/normal/rough from Poly Haven / ambientCG.

## 3. Atmosphere & sky

- **Rayleigh scattering** (spec §5.04): analytic sky model for realistic blue depth on distant mountains and a sun disk; cheap enough for realtime. Drives ambient + directional light color.
- **Image-based lighting** (spec §5.06): an environment map (Poly Haven HDRIs) lights aircraft metal/glass.
- **Crepuscular rays** (spec §5.05): radial blur from sun through clouds/dust (post pass, Phase 10).

## 4. Water (spec §5.11)

- Lakes/rivers/ocean: animated Gerstner-wave surface with reflections (planar or screen-space) and fresnel. Phase 4 uses a single plane with Gerstner displacement + fresnel; ocean fidelity in Phase 7.

## 5. Cities & structures (spec §5.09, §5.10)

- **Wave Function Collapse** for coherent city block layouts (Phase 7).
- **Interior mapping** for convincing lit windows without建模 interiors (Phase 7).
- Airbases/carriers/hangars: modular kits (Kenney + Poly Haven), placed via the region streaming system.

## 6. Streaming & LOD (spec §5 / §4)

- Region manager loads/unloads heightfields, meshes, and sim entities by camera position + interest radius.
- Distance sim culling: far entities stop simulating AI/collision; near ones fully simulate.
- Memory budget per region enforced (PERFORMANCE_BUDGET.md); unload on exit.

## 7. Prototype scope (what we build now)

One region: eroded mountainous terrain with a carved canyon and a river/lake, a coastal flat, a lit airbase (runway + hangars + control tower), sky dome with sun + scattered volumetric-ish clouds, and a Gerstner water plane. Demonstrates every technique at small scale before world-scale streaming.
