# Engine Selection & Justification — SKYFRONT

**Status:** Decided for Phase 1–4 prototype. Re-evaluated at each phase gate.
**Selected primary engine:** **Three.js** (client render + prediction) with a **Node.js authoritative server** (pure JS, `ws` WebSocket transport). No second complete engine is used.

---

## 1. Candidates considered (per master framework + spec §17)

| Engine | 3D open-world | Flight physics | Multiplayer (dedicated auth) | Terrain streaming | Cinematic render | Browser deploy | Native server | Verdict |
|---|---|---|---|---|---|---|---|---|
| **Three.js** (WebGL) | Good (manual) | Manual (we own model) | Yes via Node + ws/WebRTC | Manual, easy to control | Good (own shaders) | **Native** | Yes (Node) | **SELECTED** |
| Babylon.js (WebGL) | Good | Built-in physics | Yes (own netcode) | Built-in | Good | Native | Yes | Strong alt |
| Phaser | 2D-focused | Arcade | Yes | 2D only | 2D | Native | Yes | Rejected (not 3D) |
| Godot | Good | Built-in (Jolt) | Yes (ENet, high-level MP) | Built-in | Good | Export only | Yes | Strong alt |
| Unreal Engine | Excellent | Excellent | Excellent (dedicated) | Excellent | Excellent | Heavy, not browser | Yes | Over-scope for sandbox |
| Unity | Excellent | Excellent | Excellent (Netcode/Transport) | Excellent | Excellent | Heavy, not browser | Yes | Over-scope for sandbox |

## 2. Why Three.js + Node for THIS project, in THIS environment

1. **The sandbox runs headless Linux (Node 22, no GPU IDE).** Unreal/Unity/Godot editors cannot run or be tested here. A browser-deployable build is the only path that is *actually runnable and demonstrable* in this environment, which the framework demands ("build one small playable prototype", "test everything").
2. **We need a server we fully control for authority.** SKYFRONT's hard requirement (spec §10) is an authoritative dedicated server that validates flight state and combat. Node.js gives us that in the same language as tooling, with no engine lock-in on the server side.
3. **Flight physics must be our own anyway** (spec §7: angle of attack, stall, G-force, energy management, quaternion attitude). Three.js does not impose a physics model, which is exactly what we want — we implement one shared deterministic model used by both the server simulation and the client prediction (spec §10 client-side prediction + reconciliation).
4. **Cinematic techniques are shader/technique work** (Rayleigh scattering, clipmaps, splatting, volumetric light). These are implemented in GLSL/JS regardless of engine; Three.js exposes the raw hooks (custom materials, render targets, post-processing) without hiding them.
5. **Browser limitation (explicitly documented per spec §17):** A browser client cannot open raw UDP sockets. This forces the transport decision below. We are honest that this is a constraint of browser deployment, not of the design.

## 3. Transport decision (spec §10 hard requirement)

- **Prototype transport:** WebSocket (`ws`) over TCP. Reason: zero native addons, runs identically in Node and browser, trivially testable, and the framework warns *only* that WS must not be chosen "without proving its latency characteristics". We **prove** it (see TESTING.md + PERFORMANCE_LOG.md) with a built-in latency/jitter/loss simulator and measured RTT.
- **Production upgrade path (documented, not yet built):** Migrate the realtime combat channel to **WebRTC DataChannels** (UDP under the hood, true low-latency, unordered) behind the *same* `Transport` interface, keeping a minimal WebSocket signaling channel for session establishment. The server already isolates transport behind a `NetChannel` abstraction so the swap is localized.
- **Why not raw UDP on the server only:** The browser client still could not speak it; WebRTC is the correct browser-facing UDP. We will not claim UDP is in use until WebRTC is integrated and measured.

## 4. Re-evaluation gates

We re-open this decision at: (a) Phase 4 completion if measured WS latency fails the budget under simulated loss; (b) Phase 7 if terrain streaming needs engine-built systems we would reinvent poorly; (c) if a native build is required for console/standalone delivery. Until then, Three.js + Node is the single primary engine.

## 5. AI crew repository selection (framework §2)

We adopt **mcp-for-blender** (`ahujasid/mcp-for-blender`) as the single primary asset-production crew tool for the prototype's procedural aircraft and environment work, and defer Unity MCP / Godogen (Godot-only) until a native-engine decision is made. No crew repo is installed automatically; Blender-based asset work is out of scope for the Phase 1–4 prototype (procedural geometry is used instead, with GLB integration planned in Phase 6 — see ASSET_REGISTER.md).
