# Flight Physics Design — SKYFRONT (spec §7)

*The same model lives in `shared/flightmodel.js` and runs on the server (truth) and client (prediction). It is a deterministic prototype model, not a CFD or full rigid-body aircraft simulation.*

## 1. Representation

- **Position** `p` (world, meters). **Velocity** `v` (world, m/s).
- **Orientation** `q` (unit quaternion, body→world). Forward = `+Z` body, Up = `+Y` body, Right = `+X` body.
- **Angular rates** `angularVelocity` (body rad/s), smoothed toward control-derived targets. There is no separate inertia tensor or angular-momentum integration yet.
- **Control demand** `control` (smoothed pitch/roll/yaw in `[-1,1]`).
- **Throttle** `0..1`, afterburner flag, airbrake flag, fire intent, and `assist` (`arcade`, `assisted`, or `advanced`).
- Telemetry includes `alpha` (AoA), `sideslip`, `mach`, `stall`, `gForce`, and `controlAuthority`.

## 2. Integration (fixed dt = 1/60)

1. Validate `dt`; a destroyed airframe follows a simple ballistic wreck until respawn.
2. Spool throttle toward the requested lever position and smooth the three control demands.
3. Compute dynamic-pressure-based control authority, reduced at low speed and stall. Assistance changes authority, response, and velocity alignment.
4. Integrate one body-rate quaternion delta. Positive pitch input pulls the nose up; positive roll input rolls left.
5. Compute body axes, airspeed, AoA, and sideslip from the current velocity and orientation.
6. Compute lift coefficient. `ClTrim` provides a small hands-off trim; `ClAlpha * alpha` provides lift before the stall angle, followed by a smooth falloff.
7. Compute drag from parasite drag, induced drag, stall, and airbrake. Thrust follows body forward and loses some effectiveness with altitude; afterburner requires high throttle.
8. Apply thrust, drag, lift perpendicular to the flight path, and gravity. Integrate velocity and position.
9. Apply speed-dependent velocity alignment (grip) in body axes. Advanced mode retains more sideslip; arcade mode aligns more quickly.
10. Update telemetry. G-force is specific force excluding gravity; it is not yet a blackout/redout system.

## 3. Tuning per aircraft class

Stats in `shared/constants.js` include `mass`, `wingArea`, `milThrust`, `abThrust`, `ClTrim`, `ClAlpha`, `alphaStall`, `Cd0`, `inducedK`, `maxSpeed`, `turnPitch`, `turnRoll`, `turnYaw`, and `refSpeed`. The classes have distinct handling curves; no class is represented as a certified real-world aircraft.

## 4. Control assistance levels

| Mode | Implemented behavior |
| --- | --- |
| **Arcade** | Faster control response, higher authority, stronger velocity alignment, and a smaller stall authority penalty. |
| **Assisted** | Balanced response, authority, alignment, and stall behavior. |
| **Advanced** | Slower angular response, lower authority/alignment, and more retained sideslip/stall behavior. |

Assistance changes shared dynamics; it is not just a HUD label. Automatic leveling, spin departure, and G-induced control degradation are not implemented.

## 5. Determinism

- Pure math, no global state, and no `Math.random` inside `step()`.
- Same `(state, input, dt, stats)` → same result on Node and browser.
- The server still owns all state transitions; clients cannot author position, velocity, orientation, health, or score.

## 6. What is deferred

- Rigid-body angular momentum / inertia tensor.
- Spins, departed flight, and aerodynamic cross-coupling.
- Landing gear ground-contact physics.
- Wind/turbulence fields and weather.
- G-blackout/redout feedback and control degradation.
