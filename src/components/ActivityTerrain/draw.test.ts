// The painter and its colours: the legend's classes and the canvas's mixes
// describe the same colours, those colours are visible on the card in both
// themes, and a frame is painted back to front.
import { readFileSync } from 'node:fs';

import { describe, expect, test, vi } from 'vitest';

import { contrast, parseColor, resolve, themes, UI } from '../../../scripts/check-theme';
import {
  drawFrame,
  faceColors,
  type Frame,
  LEVEL_STYLES,
  levelColors,
  mixRgb,
  type Palette,
  type Rgb,
} from './draw';
import { buildGrid, depthOrder, MAX_LEVEL } from './terrain';

describe('level colours', () => {
  test('there is one style per level, and each legend class matches its canvas mix', () => {
    expect(LEVEL_STYLES).toHaveLength(MAX_LEVEL + 1);
    for (const { mix, swatch } of LEVEL_STYLES) {
      const expected = mix === 0 ? 'bg-muted' : mix === 100 ? 'bg-primary' : `bg-primary/${mix}`;
      expect(swatch).toBe(expected);
    }
    const mixes = LEVEL_STYLES.map((level) => level.mix);
    expect(mixes).toEqual([...mixes].sort((a, b) => a - b));
  });

  test('mixing is linear in sRGB, like a translucent swatch over the card', () => {
    expect(mixRgb([255, 255, 255], [0, 0, 0], 0.5)).toEqual([127.5, 127.5, 127.5]);
    const [muted, , , , full] = levelColors([255, 255, 255], [240, 240, 240], [20, 20, 20]);
    expect(muted).toEqual([240, 240, 240]);
    expect(full).toEqual([20, 20, 20]);
  });

  const css = readFileSync('src/styles/theme.css', 'utf8');
  test.each(Object.entries(themes(css)))(
    '%s theme: every non-empty level and the active colour reach 3:1 on the card',
    (_name, theme) => {
      const rgb = (name: string): Rgb => {
        const [r, g, b] = parseColor(resolve(theme, name)!)!;
        return [r * 255, g * 255, b * 255];
      };
      const unit = ([r, g, b]: Rgb) =>
        [r / 255, g / 255, b / 255, 1] as [number, number, number, number];
      const card = rgb('--card');
      const levels = levelColors(card, rgb('--muted'), rgb('--primary'));
      const ratios = [...levels.slice(1), rgb('--success')].map((color) =>
        contrast(unit(color), unit(card), unit(card)),
      );
      for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(UI);
      // Each step is also further from the card than the one before.
      const steps = ratios.slice(0, MAX_LEVEL);
      expect(steps).toEqual([...steps].sort((a, b) => a - b));
    },
  );

  test('the front and side faces fade towards the card: darker on dark, lighter on light', () => {
    expect(faceColors([200, 100, 50], [0, 0, 0])).toEqual({
      top: 'rgb(200 100 50)',
      front: 'rgb(160 80 40)',
      side: 'rgb(124 62 31)',
    });
    expect(faceColors([20, 20, 20], [255, 255, 255])).toEqual({
      top: 'rgb(20 20 20)',
      front: 'rgb(67 67 67)',
      side: 'rgb(109 109 109)',
    });
  });
});

describe('drawFrame', () => {
  const palette: Palette = {
    levels: [0, 1, 2, 3, 4].map((level) => ({
      top: `top${level}`,
      front: `front${level}`,
      side: `side${level}`,
    })),
    active: { top: 'active-top', front: 'active-front', side: 'active-side' },
    label: 'label',
    font: '12px sans-serif',
  };

  /** A stand-in for a 2D context that records what was filled, in order. */
  function fakeContext() {
    const fills: string[] = [];
    const texts: string[] = [];
    const ctx = {
      fillStyle: '',
      globalAlpha: 1,
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(() => fills.push(ctx.fillStyle)),
      fillText: vi.fn((text: string) => texts.push(text)),
    };
    return { ctx: ctx as unknown as CanvasRenderingContext2D, raw: ctx, fills, texts };
  }

  const grid = buildGrid([0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 0, 0, 0, 8], '2026-03-08');
  const frame = (overrides: Partial<Frame> = {}): Frame => ({
    width: 400,
    height: 200,
    dpr: 2,
    grid,
    view: { yaw: 0, pitch: 0, cell: 20, x: 200, y: 100 },
    heights: grid.cells.map((c) => c.height),
    active: -1,
    weekdays: [{ at: 0, text: 'Mon' }],
    months: [{ at: 0, text: 'Mar' }],
    ...overrides,
  });

  test('flat view: one top face per day in its level colour, plus the labels', () => {
    const { ctx, raw, fills, texts } = fakeContext();
    drawFrame(ctx, frame(), palette);
    expect(raw.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
    expect(raw.clearRect).toHaveBeenCalledWith(0, 0, 400, 200);
    expect(texts).toEqual(['Mon', 'Mar']);
    expect(fills).toEqual(depthOrder(grid, 0).map((i) => `top${grid.cells[i]!.level}`));
  });

  test('terrain view: columns get a side and a front, labels fade out, the active day is accented', () => {
    const { ctx, fills, texts } = fakeContext();
    drawFrame(
      ctx,
      frame({ view: { yaw: 18, pitch: 56, cell: 20, x: 200, y: 100 }, active: 13 }),
      palette,
    );
    expect(texts).toEqual([]);
    // The nearest column (last painted) is the active one: side, front, then top.
    expect(fills.slice(-3)).toEqual(['active-side', 'active-front', 'active-top']);
    // Empty days stay flat tiles.
    expect(fills.filter((f) => f === 'top0')).toHaveLength(5);
    expect(fills).not.toContain('front0');
  });

  test('draws nothing but a clear canvas for empty data or no room', () => {
    for (const overrides of [
      { grid: buildGrid([]), heights: [] },
      { view: { yaw: 0, pitch: 0, cell: 0, x: 0, y: 0 } },
    ]) {
      const { ctx, raw, fills } = fakeContext();
      drawFrame(ctx, frame(overrides), palette);
      expect(raw.clearRect).toHaveBeenCalled();
      expect(fills).toEqual([]);
    }
  });
});
