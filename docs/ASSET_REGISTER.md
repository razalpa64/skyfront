# Asset Register — SKYFRONT (spec §13)

Tracks every asset we intend to use, its license, and integration status. **Free ≠ unrestricted — every license is checked.** Procedural geometry is used in the Phase 1–4 prototype; GLB aircraft integrate in Phase 6.

## Fighter aircraft (shortlist — spec §13)

| Asset | Source | License | Format | Status | Use |
|---|---|---|---|---|---|
| Stealth Fighter | tevy.dev/models/stealth-fighter | CC0 | GLB (3 LOD, moving surfaces) | Plan Phase 6 | Stealth class |
| F-15 Eagle | innerscene.com (library) | CC0 / public domain | GLB | Plan Phase 6 | Heavy air-superiority |
| F-16 Fighting Falcon | cgtrader.com (free listing) | Free, check license | Blender/GLTF/OBJ + PBR | Plan Phase 6 | Multirole |
| F/A-18 Super Hornet | motionmistry.pk | CC BY 4.0 (**attribution required**) | GLB | Plan Phase 6 | Carrier-based |
| Fighter Jet Collection (26) | mint.gg | CC0 | GLB + PBR | Plan Phase 6 | Multiple classes |

## Environments

| Asset | Source | License | Use |
|---|---|---|---|
| Models | polyhaven.com/models | CC0 | Structures, props |
| Textures | polyhaven.com/textures | CC0 | Splat/terrain/PBR |
| HDRIs | polyhaven.com/hdris | CC0 | IBL environment maps |
| Textures | ambientcg.com | CC0 | PBR materials |
| Kits | kenney.nl/assets | CC0 (some CC-BY) | Airbase/city kits |

## Tools

| Tool | Use | License |
|---|---|---|
| Blender | Primary 3D production | GPL (output usable) |
| mcp-for-blender | Asset crew automation | Per repo |

## Prototype assets (built now, no download)

- **Aircraft:** procedural jet mesh generated in `client/src/aircraft/AircraftModel.js` (fuselage, swept wings, stabilators, animated control surfaces, afterburner nozzle). Intended use: prototype only; licensed GLB integration is planned for Phase 6. Source format: code. Exported: runtime geometry.
- **Environment:** deterministic heightfield with a carved canyon, shader-animated water, sky dome, clouds, and simple airbase blocks. Source: code; no external assets downloaded.

## Required attribution notes

- F/A-18 (CC BY 4.0): must credit author + license in-game credits + ASSET_REGISTER entry.
- Kenney: some packs CC-BY — verify per pack.
- All "free" listings re-checked at integration time; do **not** assume commercial use.

## Process rules (spec §13, framework §14)

- Select a *representative* set first; do not bulk-download hundreds of models.
- Preserve original `.blend`/source where available; ship optimized GLB.
- Large model weights (e.g. TRELLIS.2) require explicit approval before download.
