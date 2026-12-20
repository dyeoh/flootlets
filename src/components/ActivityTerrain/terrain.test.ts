// The grid, camera and hit testing are pure functions, tested without a DOM.
import { describe, expect, test } from 'vitest';

import {
  buildGrid,
  cellAt,
  columnFaces,
  createDateLabels,
  createProjector,
  depthOf,
  depthOrder,
  fitView,
  heightFor,
  hitTest,
  levelFor,
  MAX_HEIGHT,
  monthMarks,
  parseEndDate,
  riseAmount,
  type View,
  visibleSide,
  WAVE_DURATION,
  waveDelays,
  weekdayMarks,
  weekdayRow,
  weekStart,
} from './terrain';

const iso = (date: Date) => date.toISOString().slice(0, 10);
const days = (n: number, value: (i: number) => number = (i) => i + 1) =>
  Array.from({ length: n }, (_, i) => value(i));

describe('buildGrid', () => {
  test('two full weeks ending on a Sunday fill two columns', () => {
    const grid = buildGrid(days(14), '2026-03-08');
    expect(grid.cols).toBe(2);
    expect(grid.lead).toBe(0);
    expect(grid.cells[0]).toMatchObject({ col: 0, row: 0, count: 1 });
    expect(iso(grid.cells[0]!.date)).toBe('2026-02-23');
    expect(grid.cells[13]).toMatchObject({ col: 1, row: 6, count: 14 });
    expect(iso(grid.cells[13]!.date)).toBe('2026-03-08');
  });

  test('data that starts and ends mid-week is padded at both ends', () => {
    // 12 days ending Wednesday 4 March 2026 start on Saturday 21 February.
    const grid = buildGrid(days(12), '2026-03-04');
    expect(grid.cols).toBe(3);
    expect(grid.lead).toBe(5);
    expect(grid.cells[0]).toMatchObject({ col: 0, row: 5 });
    expect(iso(grid.cells[0]!.date)).toBe('2026-02-21');
    expect(grid.cells[11]).toMatchObject({ col: 2, row: 2 });
    for (const cell of grid.cells) expect(weekdayRow(cell.date)).toBe(cell.row);
    // Padding has no cell; real slots map back to their cell.
    expect(cellAt(grid, 0, 4)).toBeUndefined();
    expect(cellAt(grid, 2, 3)).toBeUndefined();
    expect(cellAt(grid, 0, 5)).toBe(grid.cells[0]);
    expect(cellAt(grid, 1, 0)).toBe(grid.cells[2]);
    expect(cellAt(grid, 3, 0)).toBeUndefined();
    expect(cellAt(grid, 0, 7)).toBeUndefined();
    expect(iso(weekStart(grid, 0)!)).toBe('2026-02-16');
    expect(iso(weekStart(grid, 2)!)).toBe('2026-03-02');
  });

  test('days stay one apart across a daylight-saving change', () => {
    const grid = buildGrid(days(10), '2026-04-01');
    expect(grid.cells.map((c) => iso(c.date)).slice(0, 4)).toEqual([
      '2026-03-23',
      '2026-03-24',
      '2026-03-25',
      '2026-03-26',
    ]);
  });

  test('totals, maximum and bad values', () => {
    const grid = buildGrid([3, -2, Number.NaN, 5, Infinity], '2026-03-08');
    expect(grid.cells.map((c) => c.count)).toEqual([3, 0, 0, 5, 0]);
    expect(grid.total).toBe(8);
    expect(grid.max).toBe(5);
  });

  test('all-zero data is flat and level 0', () => {
    const grid = buildGrid(
      days(14, () => 0),
      '2026-03-08',
    );
    expect(grid.max).toBe(0);
    expect(grid.total).toBe(0);
    expect(grid.cells.every((c) => c.level === 0 && c.height === 0)).toBe(true);
  });

  test('empty data gives an empty grid', () => {
    const grid = buildGrid([], '2026-03-08');
    expect(grid).toMatchObject({ cells: [], cols: 0, total: 0, max: 0 });
    expect(depthOrder(grid, 18)).toEqual([]);
    expect(hitTest(grid, { yaw: 0, pitch: 0, cell: 20, x: 0, y: 0 }, [], 0, 0)).toBe(-1);
    expect(monthMarks(grid, createDateLabels('en-GB'))).toEqual([]);
    expect(weekStart(grid, 0)).toBeUndefined();
  });

  test('endDate defaults to today in local time, and ignores anything malformed', () => {
    const today = new Date(2026, 11, 13, 23, 30);
    expect(iso(parseEndDate(undefined, today))).toBe('2026-12-13');
    expect(iso(parseEndDate('13/12/2026', today))).toBe('2026-12-13');
    expect(iso(parseEndDate('2026-03-04', today))).toBe('2026-03-04');
    const grid = buildGrid([1], undefined, today);
    expect(iso(grid.cells[0]!.date)).toBe('2026-12-13');
  });
});

describe('levels and heights', () => {
  test('level is 0 for nothing, else the quarter of the maximum, rounded up', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map((count) => levelFor(count, 8))).toEqual([
      0, 1, 1, 2, 2, 3, 3, 4, 4,
    ]);
    expect(levelFor(0.01, 100)).toBe(1);
    expect(levelFor(5, 0)).toBe(0);
    expect(levelFor(-1, 8)).toBe(0);
  });

  test('the largest count is the tallest column; smaller ones are lifted by the exponent', () => {
    expect(heightFor(8, 8)).toBeCloseTo(MAX_HEIGHT);
    expect(heightFor(0, 8)).toBe(0);
    expect(heightFor(4, 8)).toBeCloseTo(MAX_HEIGHT * 0.5 ** 0.85);
    expect(heightFor(4, 8)).toBeGreaterThan(MAX_HEIGHT / 2);
    expect(heightFor(1, 0)).toBe(0);
  });
});

describe('camera', () => {
  const grid = buildGrid(days(14), '2026-03-08');
  const flat: View = { yaw: 0, pitch: 0, cell: 20, x: 200, y: 100 };
  const terrain: View = { ...flat, yaw: 18, pitch: 56 };
  const heights = grid.cells.map((c) => c.height);

  test('in flat view the grid is centred and height is invisible', () => {
    const project = createProjector(flat, grid.cols);
    expect(project(1, 0, 3.5)).toEqual([200, 100]);
    expect(project(0, 0, 0)).toEqual([180, 30]);
    expect(project(2, 3, 7)).toEqual([220, 170]);
  });

  test('tilting lifts higher points up the screen', () => {
    const project = createProjector(terrain, grid.cols);
    expect(project(1, 2, 3.5)[1]).toBeLessThan(project(1, 0, 3.5)[1]);
  });

  test('hit test finds the column under a point in flat view', () => {
    const target = cellAt(grid, 1, 3)!;
    expect(hitTest(grid, flat, heights, 210, 100)).toBe(target.index);
    expect(hitTest(grid, flat, heights, 181, 31)).toBe(-1); // inside the inset gap
    expect(hitTest(grid, flat, heights, 185, 35)).toBe(0);
    expect(hitTest(grid, flat, heights, 200, 100)).toBe(-1); // between the two columns
    expect(hitTest(grid, flat, heights, 500, 100)).toBe(-1);
  });

  test('hit test in terrain view finds a column by its raised top and prefers the nearer one', () => {
    const project = createProjector(terrain, grid.cols);
    const tall = grid.cells[13]!;
    const [x, y] = project(tall.col + 0.5, tall.height, tall.row + 0.5);
    expect(hitTest(grid, terrain, heights, x, y)).toBe(13);
    // Its front face hides the ground behind it.
    const [fx, fy] = project(tall.col + 0.5, tall.height / 2, tall.row + 0.9);
    expect(hitTest(grid, terrain, heights, fx, fy)).toBe(13);
  });

  test('depth order is back to front', () => {
    for (const yaw of [0, 18, -30]) {
      const order = depthOrder(grid, yaw);
      expect([...order].sort((a, b) => a - b)).toEqual(grid.cells.map((c) => c.index));
      const depths = order.map((i) => depthOf(grid.cells[i]!, grid.cols, yaw));
      for (let i = 1; i < depths.length; i++) {
        expect(depths[i]!).toBeGreaterThanOrEqual(depths[i - 1]!);
      }
    }
    const order = depthOrder(grid, 0);
    expect(grid.cells[order[0]!]!.row).toBe(0);
    expect(grid.cells[order[order.length - 1]!]!.row).toBe(6);
  });

  test('three faces at most: the top, the front when tilted, and the side turned to the viewer', () => {
    expect(visibleSide(18)).toBe('right');
    expect(visibleSide(-18)).toBe('left');
    expect(visibleSide(0)).toBeNull();
    const cell = { col: 0, row: 0 };
    const at = (view: View, height: number) =>
      columnFaces(createProjector(view, grid.cols), cell, height, view);
    expect(at(flat, 2)).toMatchObject({ front: null, side: null });
    expect(at(terrain, 0)).toMatchObject({ front: null, side: null });
    expect(at({ ...terrain, yaw: 0 }, 2).side).toBeNull();
    const faces = at(terrain, 2);
    expect(faces.top).toHaveLength(4);
    expect(faces.front).toHaveLength(4);
    expect(faces.side).toHaveLength(4);
    // The right side is to the right of the left side.
    const left = at({ ...terrain, yaw: -18 }, 2).side!;
    expect(Math.max(...faces.side!.map((p) => p[0]))).toBeGreaterThan(
      Math.max(...left.map((p) => p[0])),
    );
  });

  test('fitView keeps the whole grid on the canvas, clear of the labels', () => {
    const view = { yaw: 0, pitch: 0, ...fitView(26, 600, 288) };
    const project = createProjector(view, 26);
    const [left, top] = project(0, 0, 0);
    const [right, bottom] = project(26, 0, 7);
    expect(left).toBeGreaterThan(30);
    expect(top).toBeGreaterThan(18);
    expect(right).toBeLessThan(600);
    expect(bottom).toBeLessThan(288);
    expect(fitView(26, 0, 0).cell).toBe(0);
  });
});

describe('the wave', () => {
  const grid = buildGrid(days(28), '2026-03-08');

  test('spreads from the origin: delay 0 there, 1 at the furthest cell', () => {
    const delays = waveDelays(grid, { col: 0, row: 0 });
    expect(delays[0]).toBe(0);
    expect(Math.max(...delays)).toBe(1);
    expect(delays[27]).toBe(1);
    expect(waveDelays(buildGrid([5], '2026-03-08'), { col: 0, row: 6 })).toEqual(
      Float32Array.from([0]),
    );
  });

  test('columns rise in turn, overshoot, and end exactly risen', () => {
    expect(riseAmount(0, -1)).toBe(0);
    expect(riseAmount(0, 0)).toBeCloseTo(0);
    expect(riseAmount(1, 0.2)).toBeCloseTo(0); // the far end hasn't started
    expect(riseAmount(0, 0.2)).toBeGreaterThan(0.5);
    const peak = Math.max(...Array.from({ length: 60 }, (_, i) => riseAmount(0, i / 100)));
    expect(peak).toBeGreaterThan(1);
    expect(riseAmount(0, WAVE_DURATION)).toBe(1);
    expect(riseAmount(1, WAVE_DURATION)).toBe(1);
  });
});

describe('labels', () => {
  const labels = createDateLabels('en-GB');

  test('formats days, weeks, months and weekdays for a locale', () => {
    const day = new Date(Date.UTC(2025, 2, 3));
    expect(labels.day(day)).toMatch(/^Mon,? 3 Mar$/);
    expect(labels.week(day)).toBe('3 Mar 2025');
    expect(labels.month(day)).toBe('Mar');
    expect(labels.weekdayLong(6)).toBe('Sunday');
    expect(weekdayMarks(labels)).toEqual([
      { at: 0, text: 'Mon' },
      { at: 2, text: 'Wed' },
      { at: 4, text: 'Fri' },
    ]);
    expect(createDateLabels('ms-MY').weekday(0)).toBe('Isn');
  });

  test('an unknown locale falls back instead of throwing', () => {
    expect(() => createDateLabels('not a locale').month(new Date(0))).not.toThrow();
  });

  test('month names sit over the column where each month begins', () => {
    // 12 weeks ending Sunday 8 March 2026: starts Monday 15 December 2025.
    const grid = buildGrid(days(84), '2026-03-08');
    expect(monthMarks(grid, labels)).toEqual([
      { at: 0, text: 'Dec' },
      { at: 3, text: 'Jan' },
      { at: 7, text: 'Feb' },
      { at: 11, text: 'Mar' },
    ]);
    // A first month with under three columns would collide with the next name.
    expect(monthMarks(buildGrid(days(70), '2026-03-08'), labels)[0]).toEqual({
      at: 1,
      text: 'Jan',
    });
  });
});
