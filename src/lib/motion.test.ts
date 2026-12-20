// The motion helpers are pure maths, so the tests run them over simulated
// frames and check the properties animations rely on.
import { describe, expect, test } from 'vitest';

import {
  clamp,
  decay,
  easeOutBack,
  glide,
  glideDistance,
  isAtRest,
  rubberBand,
  type Spring,
  spring,
  stepSpring,
} from './motion';

/** Runs a spring from 0 towards `target` and returns every value on the way. */
function run(config: ReturnType<typeof spring>, target: number, dt: number, seconds: number) {
  let state: Spring = { value: 0, velocity: 0 };
  const values: number[] = [];
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    state = stepSpring(state, target, config, dt);
    values.push(state.value);
  }
  return { state, values };
}

describe('stepSpring', () => {
  test.each([1 / 120, 1 / 60, 1 / 30])('settles on the target with dt = %f', (dt) => {
    for (const config of [spring(140), spring(400, 0.7), spring(180, 1.5)]) {
      const { state } = run(config, 56, dt, 3);
      expect(state.value).toBeCloseTo(56, 3);
      expect(isAtRest(state, 56, 0.01)).toBe(true);
    }
  });

  test('a critically damped spring never overshoots', () => {
    const { values } = run(spring(140), 56, 1 / 60, 3);
    expect(Math.max(...values)).toBeLessThanOrEqual(56);
    // …and only ever moves towards the target.
    values.reduce((previous, value) => {
      expect(value).toBeGreaterThanOrEqual(previous);
      return value;
    }, 0);
  });

  test('an overdamped spring never overshoots either', () => {
    expect(Math.max(...run(spring(180, 1.5), 10, 1 / 60, 3).values)).toBeLessThanOrEqual(10);
  });

  test('an underdamped spring overshoots, then settles', () => {
    const { values, state } = run(spring(400, 0.7), 1, 1 / 60, 3);
    expect(Math.max(...values)).toBeGreaterThan(1.01);
    expect(state.value).toBeCloseTo(1, 4);
  });

  test('the result does not depend on the frame rate', () => {
    const coarse = run(spring(400, 0.7), 1, 1 / 30, 0.5).state;
    const fine = run(spring(400, 0.7), 1, 1 / 240, 0.5).state;
    expect(coarse.value).toBeCloseTo(fine.value, 6);
    expect(coarse.velocity).toBeCloseTo(fine.velocity, 6);
  });

  test('stays finite for a very long frame, and does not mutate its input', () => {
    const start: Spring = { value: 0, velocity: 500 };
    const next = stepSpring(start, 10, spring(400, 0.7), 5);
    expect(next.value).toBeCloseTo(10, 3);
    expect(start).toEqual({ value: 0, velocity: 500 });
    expect(stepSpring(start, 10, spring(400), 0)).toEqual(start);
  });
});

describe('isAtRest', () => {
  test('needs both the position and the velocity to be within tolerance', () => {
    expect(isAtRest({ value: 10, velocity: 0 }, 10)).toBe(true);
    expect(isAtRest({ value: 10, velocity: 2 }, 10)).toBe(false);
    expect(isAtRest({ value: 9, velocity: 0 }, 10)).toBe(false);
    expect(isAtRest({ value: 9.95, velocity: 0.05 }, 10, 0.1)).toBe(true);
  });
});

describe('decay and glide', () => {
  test('halves in one half-life, whatever the step size', () => {
    expect(decay(100, 0.16, 0.16)).toBeCloseTo(50);
    expect(decay(100, 0.16, 0.32)).toBeCloseTo(25);
    let value = 100;
    for (let i = 0; i < 16; i++) value = decay(value, 0.16, 0.01);
    expect(value).toBeCloseTo(50);
    expect(decay(100, 0, 0.1)).toBe(0);
  });

  test('glide steps add up to the total glide distance', () => {
    let velocity = 300;
    let travelled = 0;
    for (let i = 0; i < 600; i++) {
      const step = glide(velocity, 0.16, 1 / 60);
      travelled += step.distance;
      velocity = step.velocity;
    }
    expect(velocity).toBeCloseTo(0, 3);
    expect(travelled).toBeCloseTo(glideDistance(300, 0.16), 3);
    expect(glideDistance(-300, 0.16)).toBeCloseTo(-glideDistance(300, 0.16));
  });
});

describe('rubberBand', () => {
  test('passes values inside the limits through unchanged', () => {
    expect(rubberBand(0, -38, 38, 20)).toBe(0);
    expect(rubberBand(38, -38, 38, 20)).toBe(38);
    expect(rubberBand(-38, -38, 38, 20)).toBe(-38);
  });

  test('is monotonic, continuous at the limits and bounded by the stretch', () => {
    let previous = rubberBand(-500, -38, 38, 20);
    for (let raw = -499; raw <= 500; raw++) {
      const value = rubberBand(raw, -38, 38, 20);
      expect(value).toBeGreaterThan(previous);
      expect(value - previous).toBeLessThanOrEqual(1 + 1e-9);
      expect(value).toBeGreaterThan(-58);
      expect(value).toBeLessThan(58);
      previous = value;
    }
    expect(rubberBand(1e9, -38, 38, 20)).toBeLessThanOrEqual(58);
    expect(rubberBand(38.001, -38, 38, 20)).toBeCloseTo(38, 2);
  });
});

describe('easeOutBack', () => {
  test('starts at 0, ends at 1 and overshoots in between', () => {
    expect(easeOutBack(0, 1.4)).toBeCloseTo(0);
    expect(easeOutBack(1, 1.4)).toBe(1);
    const peak = Math.max(...Array.from({ length: 101 }, (_, i) => easeOutBack(i / 100, 1.4)));
    expect(peak).toBeGreaterThan(1.02);
    expect(peak).toBeLessThan(1.15);
  });

  test('clamps time outside 0–1', () => {
    expect(easeOutBack(-1)).toBeCloseTo(0);
    expect(easeOutBack(2)).toBe(1);
  });
});

test('clamp limits a value to a range', () => {
  expect(clamp(5, 0, 3)).toBe(3);
  expect(clamp(-5, 0, 3)).toBe(0);
  expect(clamp(2, 0, 3)).toBe(2);
});
