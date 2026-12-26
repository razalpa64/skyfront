# Realism and rendering pass

This branch is an original, procedural WebGL upgrade of SKYFRONT. It does not use scanned aircraft, copyrighted city kits, or external audio recordings.

## Implemented

- **Shared terrain:** seeded domain-warped ridged noise, a cached 257×257 heightfield, and droplet-based hydraulic erosion. The client and authoritative server call the same `heightAt`/`normalAt` functions.
- **Terrain rendering:** distance-based chunk resolutions with skirts, a shared-grid horizon ring that meets the streamed chunks without overlap, complete ring streaming on center changes, and world-space procedural grass/rock/snow/shoreline splatting inside a Three.js PBR material.
- **Vegetation:** deterministic instanced broadleaf, conifer, and birch canopies with irregular merged lobes, branched trunks, vertex shading, and slope/altitude/airbase/city rejection. Density and shadows remain quality-controlled.
- **City:** a deterministic socket-based wave-function-collapse layout, instanced roads, buildings, roofs, parks, lights, and procedural interior-mapped window textures. These are visual window treatments, not walkable interior rooms.
- **Atmosphere:** Three.js Preetham `Sky`, cached PMREM environment lighting on Medium/High/Ultra/Custom, and a visibility-gated, HDR-thresholded screen-space sun-aligned crepuscular-ray pass.
- **Aircraft effects:** load/AoA-driven wingtip ribbons, transonic vapor cone, afterburner flames and shock diamonds, and pooled GPU particle points.
- **Audio:** original Web Audio engine harmonics, afterburner noise, wind, stall buffet, weapons, explosions, flybys, and a Mach-crossing sonic boom.
- **Flight:** deterministic transonic wave drag, altitude/Mach effects, speed-sensitive control authority, neutral-rate damping, ground effect, sideslip drag, and per-aircraft G limits. The server remains authoritative.
- **Quality controls:** Low/Medium/High/Ultra/Custom now include forest density, city, crepuscular rays, vortex trails, particles, shadows, water/terrain detail, bloom, motion blur, and render scale.

## Research references

- Three.js `Sky` (Preetham atmospheric scattering): https://threejs.org/docs/#examples/en/objects/Sky
- Three.js `PMREMGenerator`: https://threejs.org/docs/#api/en/extras/PMREMGenerator
- Hydraulic droplet erosion approach: https://github.com/ctkrug/erosion
- Wave Function Collapse: https://github.com/mxgmn/WaveFunctionCollapse
- Angle-of-attack and stall background: https://en.wikipedia.org/wiki/Angle_of_attack

## Deliberately not claimed yet

- Full six-degree-of-freedom rigid-body inertia, wing-drop autorotation, fuel modeling, or a certified aircraft flight envelope.
- True walkable building interiors, volumetric cloud ray marching, or multiple-scattering atmospheric transport.
- Photoreal scanned assets or a hardware-benchmarked AAA frame rate. Headless software WebGL numbers are not representative of a user GPU.
- Production multiplayer hosting by a static Vercel frontend; the authoritative WebSocket backend still needs a separate Node-capable host.

See `docs/TESTING.md` for the automated and manual validation gates.
