# Performance Log — SKYFRONT (framework §13, §17)

**Rule:** Measure before optimizing. Record real numbers. Never fabricate. Planned targets are labeled separately from measurements.

## Measured network result (2026-12-26 sandbox)

Command: `npm test` (`test/net_test.js`). The harness injects **30 ms one-way latency + 8 ms jitter + 5% packet loss** in both directions through `server/netsim.js` and measures actual WebSocket ping/pong round trips.

- Successful samples: **12**
- Attempts (including retries after loss): **13**
- Average RTT: **66.9 ms**
- Minimum RTT: **61.9 ms**
- Maximum RTT: **70.1 ms**

These numbers describe this run only. They are not a guarantee for other networks or browsers. The test prints fresh measurements on every run.

## Implemented fixed rates (configuration, not benchmark claims)

- Authoritative simulation: **60 Hz** fixed timestep.
- Client input transmission: **30 Hz**.
- Server snapshot broadcast: **20 Hz**.
- Remote render interpolation delay: **100 ms**.

## Not yet measured — do not quote as results

- Browser FPS, frame-time distribution, draw calls, GPU memory, and WebGL context performance.
- Server `step()` CPU time and snapshot payload bandwidth under load.
- Multi-client performance beyond the two-client acceptance test.
- WebRTC versus WebSocket transport comparison.

## Techniques implemented

- Fixed-timestep simulation and clamped client accumulator.
- Client prediction with server reconciliation and unacknowledged-input replay.
- Delayed remote snapshot interpolation.
- Deterministic terrain chunks streamed around the local aircraft; shared geometry/materials and capped particle count.
- Quality tier reduces pixel ratio, terrain radius, and cloud rendering.

## Profiling method / next measurements

- Network: actual RTT samples from `npm test` (completed).
- Server: add `process.hrtime` around `step()` and record a measured sample before optimization.
- Client: read `renderer.info` and frame times in the browser; no FPS counter is currently claimed.
- Network transport: compare WebRTC DataChannels behind `NetChannel` before replacing the prototype transport.

## Open optimizations (tracked, not completed)

- [ ] Spatial hash for collision at large N.
- [ ] Terrain clipmap/LOD refinement.
- [ ] Texture compression and asynchronous asset streaming.
- [ ] WebRTC transport latency comparison.
- [ ] Browser CPU/GPU/memory profiling and quality tuning.
