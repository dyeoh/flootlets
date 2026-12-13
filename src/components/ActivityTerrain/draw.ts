/*
 * ActivityTerrain's painter: draws one frame to a 2D canvas from a plain
 * description of what to show (`Frame`) and the colours to use (`Palette`).
 * It keeps no state and knows nothing about Solid, pointers or time; call it
 * again with a new frame to animate.
 *
 * Colours come from the theme's CSS variables. LEVEL_STYLES is the single
 * list of level colours: the component's legend uses its `swatch` classes and
 * the canvas uses its `mix` percentages, and a test checks the two agree.
 */
import {
  columnFaces,
  createProjector,
  depthOrder,
  type Grid,
  type Mark,
  type Point,
  type View,
} from './terrain';

/**
 * The colour of each level, 0 (nothing) to 4 (most).
 *
 * `mix` is how much of `--primary` is mixed into the card background, in
 * percent; level 0 is `--muted` instead. `swatch` is the Tailwind class that
 * paints the same colour in the legend: `bg-primary/50` is primary at 50%
 * opacity, which over the card is the same sRGB mix the canvas computes.
 * Tailwind needs the class names written out whole, so they can't be built
 * from `mix`; draw.test.ts fails if a pair drifts apart.
 *
 * The lowest step is 50% because a column needs about 46% to reach 3:1
 * contrast against the card in the light theme (WCAG 1.4.11; dark needs less);
 * draw.test.ts checks every step in both themes. Level 0 is deliberately
 * faint: it marks an empty day, and the numbers are always available in the
 * readout and the table.
 */
export const LEVEL_STYLES = [
  { mix: 0, swatch: 'bg-muted' },
  { mix: 50, swatch: 'bg-primary/50' },
  { mix: 65, swatch: 'bg-primary/65' },
  { mix: 80, swatch: 'bg-primary/80' },
  { mix: 100, swatch: 'bg-primary' },
] as const;

/** Labels are fully faded out by this pitch (degrees). */
const LABEL_FADE_PITCH = 24;
/**
 * How far the front and side faces fade from the top's colour towards the
 * card behind them: simple fixed lighting from above. Fading towards the card
 * (darker in a dark theme, lighter in a light one) keeps the faces apart even
 * when the top is the theme's darkest or lightest colour, where shading
 * towards black or white would have nowhere to go.
 */
const FRONT_SHADE = 0.2;
const SIDE_SHADE = 0.38;

/** Red, green and blue, 0–255. */
export type Rgb = [r: number, g: number, b: number];

/** CSS colours for the three visible faces of a column. */
export interface FaceColors {
  top: string;
  front: string;
  side: string;
}

/** Everything the painter needs to know about colour and type. */
export interface Palette {
  /** Face colours for levels 0–4. */
  levels: FaceColors[];
  /** Face colours for the active (hovered or keyboard-selected) column. */
  active: FaceColors;
  /** Colour of the weekday and month labels. */
  label: string;
  /** CSS font shorthand for the labels, e.g. "12px system-ui". */
  font: string;
}

/** What to draw. All sizes are CSS pixels; `dpr` scales them to device pixels. */
export interface Frame {
  width: number;
  height: number;
  /** Device pixels per CSS pixel the canvas was sized with. */
  dpr: number;
  grid: Grid;
  view: View;
  /** Current height of each column, in cells, by cell index. */
  heights: ArrayLike<number>;
  /** Index of the active cell, or -1. */
  active: number;
  /** Weekday names down the left side. */
  weekdays: readonly Mark[];
  /** Month names along the top. */
  months: readonly Mark[];
}

const css = ([r, g, b]: Rgb): string => `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;

/** A colour moved `amount` (0–1) of the way from `from` to `to`, in sRGB. */
export const mixRgb = (from: Rgb, to: Rgb, amount: number): Rgb => [
  from[0] + (to[0] - from[0]) * amount,
  from[1] + (to[1] - from[1]) * amount,
  from[2] + (to[2] - from[2]) * amount,
];

/** The colours of a column's faces: the top as given, the front and side faded towards the card. */
export const faceColors = (top: Rgb, card: Rgb): FaceColors => ({
  top: css(top),
  front: css(mixRgb(top, card, FRONT_SHADE)),
  side: css(mixRgb(top, card, SIDE_SHADE)),
});

/** The level colours as RGB, from the theme colours they are mixed from. */
export const levelColors = (card: Rgb, muted: Rgb, primary: Rgb): Rgb[] =>
  LEVEL_STYLES.map(({ mix }) => (mix === 0 ? muted : mixRgb(card, primary, mix / 100)));

/**
 * Reads the palette from the theme variables in effect on `element`.
 *
 * Theme values can be in any CSS colour syntax (`oklch(…)`, `color-mix(…)`,
 * hex), and shading needs plain RGB numbers. Rather than parse CSS, each
 * colour is painted onto a 1×1 canvas and the pixel is read back: the browser
 * does the conversion, including any syntax it learns in future. Translucent
 * colours are painted over the card colour, as they appear on the page.
 *
 * Returns undefined where there is no 2D canvas (jsdom, very old browsers).
 */
export const readPalette = (element: Element): Palette | undefined => {
  const probe = element.ownerDocument.createElement('canvas');
  probe.width = probe.height = 1;
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  if (!ctx) return undefined;

  const style = getComputedStyle(element);
  /** Paints `--name` over what is already on the probe and reads the result. */
  const read = (name: string, fallback: string): Rgb => {
    const value = style.getPropertyValue(name).trim();
    // An unknown colour leaves fillStyle unchanged, so set the fallback first.
    ctx.fillStyle = fallback;
    if (value) ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return [r ?? 0, g ?? 0, b ?? 0];
  };
  // Fallbacks are CSS system colours, for a page that hasn't loaded the theme.
  const card = read('--card', 'Canvas');
  const over = (name: string, fallback: string): Rgb => {
    ctx.fillStyle = css(card);
    ctx.fillRect(0, 0, 1, 1);
    return read(name, fallback);
  };
  const muted = over('--muted', 'ButtonFace');
  const primary = over('--primary', 'CanvasText');

  return {
    levels: levelColors(card, muted, primary).map((top) => faceColors(top, card)),
    active: faceColors(over('--success', 'Highlight'), card),
    label: css(over('--muted-foreground', 'GrayText')),
    font: `${style.fontSize || '12px'} ${style.fontFamily || 'sans-serif'}`,
  };
};

const fillPolygon = (ctx: CanvasRenderingContext2D, points: readonly Point[], color: string) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0]![0], points[0]![1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i]![0], points[i]![1]);
  ctx.closePath();
  ctx.fill();
};

/**
 * Paints one frame: labels first (they fade as the terrain tilts up), then
 * every column from the furthest to the nearest, so nearer ones cover those
 * behind (painter's algorithm). Each column is up to three flat-shaded faces.
 */
export const drawFrame = (ctx: CanvasRenderingContext2D, frame: Frame, palette: Palette): void => {
  const { grid, view } = frame;
  ctx.setTransform(frame.dpr, 0, 0, frame.dpr, 0, 0);
  ctx.clearRect(0, 0, frame.width, frame.height);
  if (grid.cells.length === 0 || view.cell <= 0) return;

  const project = createProjector(view, grid.cols);

  const labelAlpha = 1 - Math.min(1, Math.max(0, view.pitch / LABEL_FADE_PITCH));
  if (labelAlpha > 0) {
    ctx.globalAlpha = labelAlpha;
    ctx.fillStyle = palette.label;
    ctx.font = palette.font;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const mark of frame.weekdays) {
      const [x, y] = project(0, 0, mark.at + 0.5);
      ctx.fillText(mark.text, x - 6, y);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    for (const mark of frame.months) {
      const [x, y] = project(mark.at, 0, 0);
      ctx.fillText(mark.text, x + 1, y - 4);
    }
    ctx.globalAlpha = 1;
  }

  for (const index of depthOrder(grid, view.yaw)) {
    const cell = grid.cells[index]!;
    const colors = index === frame.active ? palette.active : palette.levels[cell.level]!;
    const faces = columnFaces(project, cell, frame.heights[index] ?? 0, view);
    if (faces.side) fillPolygon(ctx, faces.side, colors.side);
    if (faces.front) fillPolygon(ctx, faces.front, colors.front);
    fillPolygon(ctx, faces.top, colors.top);
  }
};
