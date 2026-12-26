# Flight Physics Design — SKYFRONT (spec §7)

*The same model lives in `shared/flightmodel.js` and runs identically on server (truth) and client (prediction).*

## 1. Representation

- **Position** `p` (world, meters). **Velocity** `v` (world, m/s).
- **Orientation** `q` (unit quaternion, body→world). Forward = `+Z` body, Up = `+Y` body, Right = `+X` body.
- **Angular rates** derived from control inputs each step (no separate rigid-body angular momentum in the prototype; stable & predictable).
- **Throttle** `0..1` (+ afterburner flag). **Control inputs** `pitch, roll, yaw ∈ [-1,1]`, `airbrake`, `gear`, `fire`, `cm`.

## 2. Integration (fixed dt = 1/60)

1. **Body axes** from `q`: `f,b,r,u`.
2. **Airspeed** `s = |v|`; **angle of attack** `α` from projection of `v` onto body `f`/`u` plane.
3. **Thrust** `T = throttle * maxThrust * (afterburner? 1.6 : 1)`, vector along `f`.
4. **Drag** `D = 0.5 * ρ * s² * Cd(AoA) * A` opposite `v̂`.
5. **Lift** coefficient `Cl(α)` rises linearly then stalls past `α_stall` (smooth falloff). Lift vector perpendicular to `v` in the `f`/`u` plane, magnitude `L = 0.5 * ρ * s² * Cl * A`.
6. **Gravity** `g = (0,-9.81,0) * m`.
7. **Resulting acceleration** `a = (T + D + L)/m + g`. `v += a*dt; p += v*dt`.
8. **Attitude update:** angular rates from inputs scaled by *control authority* `ca(s)` (low at stall/very low speed, capped at high speed). `q = normalize(q * deltaQuat(rates*dt))`.
9. **Velocity alignment (grip):** at speed, the velocity direction is gently steered toward `f` (banked turn produces lift-based centripetal turn). Factor `k(s)` grows with `s` so slow flight feels mushy and fast flight tracks the nose. This yields believable, non-CFD turning without instability.
10. **Stall:** when `α > α_stall`, `Cl` collapses → lift drops → nose drops; recovery by lowering AoA.
11. **G-force:** `n = |a - g| / 9.81`. Exceeding `n_max` (e.g. 9) triggers blackout/redout feedback (UI) and eventually control degradation (Phase 5+).

## 3. Tuning per aircraft class

Stats in `shared/constants.js` per class: `maxThrust, mass, wingArea, Cd0, ClAlpha, alphaStall, maxSpeed, turnRate, controlAuthority, fuel`. **No two classes share a curve** — lightweight fighters turn harder but are fragile; heavy fighters are fast and stable but sluggish.

## 4. Control assistance levels (spec §7)

- **Arcade:** high `k(s)`, strong auto-leveling, generous stall protection.
- **Assisted:** moderate `k(s)`, mild help.
- **Advanced:** low `k(s)` (you must fly the nose), real stall, full G penalty.

## 5. Determinism

- Pure math, no global state, no `Math.random` inside `step()`. Same `(state, input, dt)` → same result on Node and browser. This is what makes prediction == server.

## 6. What is deferred

- Rigid-body angular momentum / inertia tensor (Phase 5).
- Spins, departed flight, cross-coupling (Phase 5).
- Landing gear ground contact physics (Phase 6 airbase).
- Wind/turbulence fields (Phase 7 weather).
