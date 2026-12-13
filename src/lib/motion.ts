/*
 * Motion helpers: the maths behind springs, momentum and overscroll, as small
 * pure functions. No framework, no DOM, no clock: the caller owns the state
 * and the frame loop, and passes in how much time went by (`dt`, in seconds).
 *
 *   let pitch: Spring = { value: 0, velocity: 0 };
 *   const config = spring(140);                    // stiffness 140, critically damped
 *   function frame(dt: number) {
 *     pitch = stepSpring(pitch, 56, config, dt);   // move towards 56
 *     if (isAtRest(pitch, 56)) stop();
 *   }
 *
 * Conventions:
 * - Time is in seconds, velocity in units per second. The unit of `value` is
 *   whatever the caller animates (degrees, pixels, grid cells).
 * - Functions never mutate their arguments; they return the next state.
 * - Every function is exact for any `dt`, so a slow or uneven frame rate
 *   changes how often the animation is sampled, never where it ends up.
 *
 * Animation is an enhancement (see AGENTS.md, Motion): callers skip these
 * helpers and jump to the target when the visitor prefers reduced motion.
 */

/** A value in motion: where it is and how fast it is moving (per second). */
export interface Spring {
  value: number;
  velocity: number;
}

/** How a spring behaves, for a mass of 1. Build one with `spring()`. */
export interface SpringConfig {
  /** Pull towards the target per unit of distance. Higher is faster. */
  stiffness: number;
  /** Friction per unit of velocity. `2 * sqrt(stiffness)` is critical damping. */
  damping: number;
}

/**
 * A spring config from a stiffness and a damping ratio, which is easier to
 * reason about than a raw damping number:
 * - 1 (default) is critically damped: the fastest approach with no overshoot;
 * - below 1 is underdamped: it overshoots and settles (0.7 is a soft bounce);
 * - above 1 is overdamped: slower, no overshoot.
 */
export function spring(stiffness: number, dampingRatio = 1): SpringConfig {
  return { stiffness, damping: 2 * Math.sqrt(stiffness) * dampingRatio };
}

/**
 * Advances a spring by `dt` seconds towards `target`.
 *
 * Uses the exact solution of the damped spring equation rather than
 * integrating step by step, so it is stable and accurate for any `dt`: a
 * dropped frame or a 30 Hz screen can't make it blow up or drift.
 */
export function stepSpring(
  state: Spring,
  target: number,
  config: SpringConfig,
  dt: number,
): Spring {
  if (dt <= 0 || config.stiffness <= 0) return { value: state.value, velocity: state.velocity };
  const w0 = Math.sqrt(config.stiffness); // natural frequency
  const zeta = config.damping / (2 * w0); // damping ratio
  const x0 = state.value - target; // displacement from the target
  const v0 = state.velocity;

  let x: number;
  let v: number;
  if (Math.abs(zeta - 1) < 1e-6) {
    // Critically damped: x(t) = e^(-w0·t) · (x0 + (v0 + w0·x0)·t)
    const decayed = Math.exp(-w0 * dt);
    const b = v0 + w0 * x0;
    x = decayed * (x0 + b * dt);
    v = decayed * (v0 - w0 * b * dt);
  } else if (zeta < 1) {
    // Underdamped: a decaying oscillation at the damped frequency wd.
    const a = zeta * w0;
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const c2 = (v0 + a * x0) / wd;
    const decayed = Math.exp(-a * dt);
    const cos = Math.cos(wd * dt);
    const sin = Math.sin(wd * dt);
    x = decayed * (x0 * cos + c2 * sin);
    v = decayed * ((c2 * wd - a * x0) * cos - (x0 * wd + a * c2) * sin);
  } else {
    // Overdamped: the sum of two decaying exponentials.
    const root = w0 * Math.sqrt(zeta * zeta - 1);
    const r1 = -zeta * w0 + root;
    const r2 = -zeta * w0 - root;
    const b = (v0 - r1 * x0) / (r2 - r1);
    const a = x0 - b;
    const e1 = Math.exp(r1 * dt);
    const e2 = Math.exp(r2 * dt);
    x = a * e1 + b * e2;
    v = a * r1 * e1 + b * r2 * e2;
  }
  return { value: target + x, velocity: v };
}

/**
 * True when a spring is close enough to its target, and slow enough, to stop
 * animating. `tolerance` is in the value's own unit (and unit per second for
 * the velocity): pass something below what a viewer could see, e.g. 0.01 for
 * degrees or 0.5 for pixels. Callers usually snap to the target once at rest.
 */
export function isAtRest(state: Spring, target: number, tolerance = 0.001): boolean {
  return Math.abs(state.value - target) < tolerance && Math.abs(state.velocity) < tolerance;
}

/**
 * Exponential decay: what is left of `value` after `dt` seconds if it halves
 * every `halfLife` seconds. Use it on a velocity for momentum after a drag.
 */
export function decay(value: number, halfLife: number, dt: number): number {
  if (halfLife <= 0) return 0;
  return value * Math.pow(0.5, dt / halfLife);
}

/**
 * One step of a glide: momentum that fades by half every `halfLife` seconds.
 * Returns the distance covered in `dt` and the velocity left afterwards.
 * (The distance is the exact integral of the decaying velocity.)
 */
export function glide(
  velocity: number,
  halfLife: number,
  dt: number,
): { distance: number; velocity: number } {
  const next = decay(velocity, halfLife, dt);
  return { distance: glideDistance(velocity - next, halfLife), velocity: next };
}

/**
 * How far a glide travels in total before it stops, given its starting
 * velocity. Lets a caller decide where a gesture is heading at the moment of
 * release (e.g. which of two positions to settle on).
 */
export function glideDistance(velocity: number, halfLife: number): number {
  return halfLife <= 0 ? 0 : (velocity * halfLife) / Math.LN2;
}

/**
 * Rubber-banding, as in iOS overscroll: inside `min`–`max` the value passes
 * through unchanged; beyond a limit it keeps moving, ever more slowly, and
 * never gets further than `stretch` past it. Monotonic, so dragging further
 * always moves a little further, and continuous at the limits.
 */
export function rubberBand(value: number, min: number, max: number, stretch: number): number {
  if (value > max) return max + resist(value - max, stretch);
  if (value < min) return min - resist(min - value, stretch);
  return value;
}

/** Maps an overshoot of 0…∞ to 0…stretch, starting at about half speed. */
function resist(overshoot: number, stretch: number): number {
  if (stretch <= 0) return 0;
  return stretch * (1 - 1 / ((overshoot * 0.55) / stretch + 1));
}

/**
 * An easing curve that runs past 1 and comes back: 0 at t = 0, 1 at t = 1,
 * peaking a little above 1 on the way. `overshoot` sets how far (1.70158 is
 * the classic 10%; 1.4 is gentler). `t` is clamped to 0–1.
 */
export function easeOutBack(t: number, overshoot = 1.70158): number {
  const u = clamp(t, 0, 1) - 1;
  return 1 + (overshoot + 1) * u * u * u + overshoot * u * u;
}

/** `value` limited to the range `min`–`max`. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
