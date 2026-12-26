# Performance Log — SKYFRONT (framework §13, §17)

**Rule:** Measure before optimizing. Record real numbers. Never fabricate. Planned targets are labeled separately from measurements.

## Measured network result (2026-12-26 sandbox)

Command: `npm test` (`test/net_test.js`). The harness injects **30 ms one-way latency + 8 ms jitter + 5% packet loss** in both directions through `server/netsim.js` and measures actual WebSocket ping/pong round trips.

Last recorded run before the documentation update:

- Successful samples: **12**
- Attempts (including retries after loss): **15**
- Average RTT: **66.5 ms**
- Minimum RTT: **60.5 ms**
- Maximum RTT: **74.3 ms**

These numbers describe that run only. They are not a guarantee for other networks or browsers. The test prints fresh measurements on every run; update this record after subsequent runs rather than treating one sample as a benchmark.

## Implemented fixed rates (configuration, not benchmark claims)

- Authoritative simulation: **60 Hz** fixed timestep.
- Client input transmission: **30 Hz**.
- Server snapshot broadcast: **20 Hz**.
- Remote render interpolation delay: **100 ms**.

## Not yet measured — do not quote as results

- Browser FPS, frame-time distribution, draw calls, GPU memory, JS heap, and WebGL context performance.
- Server `step()` CPU time and snapshot payload bandwidth under load.
- Multi-client performance beyond the two-client acceptance test.
- WebRTC versus WebSocket transport comparison.
- Rendered visual quality or audio quality in a real browser.

The HUD includes an FPS counter as a diagnostic, but its presence is not a performance validation.

## Techniques implemented

- Fixed-timestep simulation and clamped client accumulator.
- Client prediction with server reconciliation and unacknowledged-input replay.
- Delayed remote snapshot interpolation through pure, tested client-state helpers.
- Deterministic terrain chunks streamed around the local aircraft with nearest-first, frame-budgeted generation.
- Shared geometry/materials, instanced repeated airbase details, and capped particle count.
- Low/Medium/High/Ultra/Custom render settings for render scale, shadows, terrain, clouds, water, particles, and optional post-processing.
- Identity-checked socket events and send acknowledgement for safer reconnect/replay behavior.

These are implementation techniques, not measured FPS improvements.

## Profiling method / next measurements

- Network: actual RTT samples from `npm test` (completed for the prototype harness).
- Server: add `process.hrtime` around `step()` and record a measured sample before optimization.
- Client: read `renderer.info`, frame times, and memory in a real browser; record the browser and hardware.
- Network transport: compare WebRTC DataChannels behind `NetChannel` before replacing the prototype transport.

## Open optimizations (tracked, not completed)

- [ ] Spatial hash for collision at large N.
- [ ] Terrain clipmap/LOD refinement.
- [ ] Texture compression and asynchronous asset streaming.
- [ ] WebRTC transport latency comparison.
- [ ] Browser CPU/GPU/memory profiling and quality tuning.
