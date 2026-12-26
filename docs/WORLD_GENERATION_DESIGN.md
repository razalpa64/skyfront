# World Generation Design — SKYFRONT (spec §4, §5)

## 1. Current prototype versus future design

The current prototype is a **single representative arena**, not a streamed open world. The future design below is separated from what is actually implemented so planned techniques are not reported as finished work.

## 2. Terrain representation

### Implemented now

- `shared/terrain.js` provides a deterministic `heightAt(x,z)` heightfield using multi-octave value noise, a carved canyon, and a flattened central airbase plain.
- The client builds 1800 m terrain chunks around the local aircraft. Chunks are ordered nearest-first and generated with a per-frame budget; distant chunks are unloaded when they leave the selected radius.
- Graphics presets change chunk radius and mesh detail. The server and client use the same height function for ground collision and rendering.

### Planned, not implemented

- Clipmap/concentric-ring LOD refinement and multi-region streaming.
- Hydraulic/thermal erosion passes to carve valleys, rivers, and canyons.
- Slope/altitude/moisture texture splatting with PBR albedo, normal, and roughness maps.
- Seeded per-region generation and distant impostors.

## 3. Atmosphere & sky

### Implemented now

- A custom gradient sky shader with a sun highlight and horizon haze.
- A directional sun/hemisphere lighting setup and optional dynamic shadows.
- Canvas-generated sprite clouds whose count and opacity are quality-controlled.

### Planned, not implemented

- Full Rayleigh scattering, image-based lighting, crepuscular rays, and volumetric cloud rendering.

## 4. Water

### Implemented now

- A large plane with a small vertex-shader sine-wave displacement and a simple specular/color shader.
- Water mesh detail is controlled by the graphics preset.

### Planned, not implemented

- Gerstner-wave spectra, planar/screen-space reflections, physically based fresnel, shoreline interaction, and ocean fidelity.

## 5. Cities & structures

- The prototype airbase is original procedural geometry: runway, instanced markings/lights, hangars, tower, and windsock.
- Wave Function Collapse cities, interior mapping, modular licensed kits, and carrier structures are future content work.

## 6. Streaming & LOD

- Region manager loading/unloading, distance-based AI culling, and per-region memory budgets are deferred.
- The current chunk manager is intentionally small and arena-focused; it is not represented as a complete open-world streaming system.

## 7. Prototype scope

One deterministic mountainous/canyon arena with a flattened airbase, simple animated water, gradient sky, sprite clouds, and procedural structures. It demonstrates the shared-world foundation; erosion, clipmaps, advanced water, volumetrics, and six-region streaming remain later phases.
