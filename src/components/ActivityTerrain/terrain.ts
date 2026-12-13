/*
 * ActivityTerrain's data and geometry, as pure functions: no DOM, no Solid,
 * no state. Everything here can be unit-tested in Node and reused by another
 * renderer.
 *
 * Coordinates. The grid is measured in cells: x runs along the weeks (0 at
 * the oldest column), z down the weekdays (0 at Monday's top edge, 7 below
 * Sunday), and y is height above the ground. The camera is orthographic. At
 * pitch 0 it looks straight down, so the grid is the familiar flat heatmap and
 * heights are invisible; raising the pitch tilts the far edge away and shows
 * the columns. Yaw turns the grid about its centre. Angles are in degrees.
 *
 * Dates are handled as UTC midnights so that daylight-saving changes can never
 * shift a day; they are formatted with `timeZone: 'UTC'` for the same reason.
 */
import { clamp, easeOutBack } from '../../lib/motion';

/** Rows in the grid: Monday (0) to Sunday (6). */
export const ROWS = 7;
/** Height of the tallest column, in cells. */
export const MAX_HEIGHT = 4.2;
/** Heights are `norm ^ HEIGHT_EXPONENT`: below 1 lifts small counts so they still read as columns. */
export const HEIGHT_EXPONENT = 0.85;
/** The highest colour level; level 0 is "nothing that day". */
export const MAX_LEVEL = 4;
/** Each column's footprint is inset by this much on every side, leaving a gap between columns. */
export const INSET = 0.09;
/** Seconds one column takes to rise in the wave. */
export const RISE_TIME = 0.6;
/** The column furthest from the wave's origin starts this fraction of RISE_TIME late. */
export const WAVE_LAG = 0.7;
/** How far a rising column overshoots before settling (see easeOutBack). */
export const WAVE_OVERSHOOT = 1.4;
/** Rows that get a weekday label: Mon, Wed, Fri. */
export const WEEKDAY_LABEL_ROWS = [0, 2, 4];

const DAY_MS = 86_400_000;

/** One day in the grid. */
export interface Cell {
  /** Position in `data` (and in `grid.cells`). */
  index: number;
  /** Week column, 0 = oldest. */
  col: number;
  /** Weekday row, 0 = Monday. */
  row: number;
  /** The day's count; never negative. */
  count: number;
  /** Colour level, 0–4. */
  level: number;
  /** Full column height in cells, 0–MAX_HEIGHT. */
  height: number;
  /** The day, as a UTC midnight. */
  date: Date;
}

/** The days laid out as week columns. Padding slots before the first and after the last day have no cell. */
export interface Grid {
  /** One cell per value in `data`, oldest first. */
  cells: Cell[];
  /** Number of week columns. */
  cols: number;
  /** Empty slots before the first day, so that it lands on its weekday. */
  lead: number;
  /** The largest count. */
  max: number;
  /** The sum of all counts. */
  total: number;
}

/** A point on screen, in CSS pixels: [x, y]. */
export type Point = [x: number, y: number];

/** Where the camera is and how the grid sits on the canvas. */
export interface View {
  /** Rotation about the vertical axis, degrees. */
  yaw: number;
  /** Tilt, degrees: 0 looks straight down (flat), 90 would be side-on. */
  pitch: number;
  /** Size of one cell, CSS pixels. */
  cell: number;
  /** Where the grid's centre sits on the canvas, CSS pixels. */
  x: number;
  y: number;
}

/** Colour level for a count: 0 for nothing, otherwise 1–4 by quarter of the maximum. */
export const levelFor = (count: number, max: number): number => {
  if (!(count > 0) || !(max > 0)) return 0;
  return clamp(Math.ceil((count / max) * MAX_LEVEL), 1, MAX_LEVEL);
};

/** Column height in cells for a count: the largest count is MAX_HEIGHT tall. */
export const heightFor = (count: number, max: number): number => {
  if (!(count > 0) || !(max > 0)) return 0;
  return Math.pow(Math.min(1, count / max), HEIGHT_EXPONENT) * MAX_HEIGHT;
};

/**
 * A `YYYY-MM-DD` date as a UTC midnight. Anything else (including undefined)
 * gives today's date in local time, which is what "the last value is today"
 * means to the person looking at the chart.
 */
export const parseEndDate = (endDate?: string, today = new Date()): Date => {
  const match = endDate?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const time = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (!Number.isNaN(time)) return new Date(time);
  }
  return new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
};

/** Weekday row of a date: 0 = Monday … 6 = Sunday. */
export const weekdayRow = (date: Date): number => (date.getUTCDay() + 6) % 7;

/**
 * Lays `data` (one count per day, oldest first, the last one on `endDate`)
 * out as week columns with Monday on top. The last value lands on its real
 * weekday, so the first and last columns may be partly empty.
 */
export const buildGrid = (data: readonly number[], endDate?: string, today?: Date): Grid => {
  const end = parseEndDate(endDate, today);
  const length = data.length;
  if (length === 0) return { cells: [], cols: 0, lead: 0, max: 0, total: 0 };

  const trailing = ROWS - 1 - weekdayRow(end);
  const cols = Math.ceil((length + trailing) / ROWS);
  const lead = cols * ROWS - length - trailing;

  const counts = data.map((value) => (value > 0 && Number.isFinite(value) ? value : 0));
  const max = counts.reduce((a, b) => Math.max(a, b), 0);
  const cells = counts.map((count, index): Cell => {
    const slot = lead + index;
    return {
      index,
      col: Math.floor(slot / ROWS),
      row: slot % ROWS,
      count,
      level: levelFor(count, max),
      height: heightFor(count, max),
      date: new Date(end.getTime() - (length - 1 - index) * DAY_MS),
    };
  });
  return { cells, cols, lead, max, total: counts.reduce((a, b) => a + b, 0) };
};

/** The cell at a column and row, or undefined for padding and anything outside the grid. */
export const cellAt = (grid: Grid, col: number, row: number): Cell | undefined => {
  if (col < 0 || col >= grid.cols || row < 0 || row >= ROWS) return undefined;
  return grid.cells[col * ROWS + row - grid.lead];
};

/** The Monday that starts a column's week, as a UTC midnight. */
export const weekStart = (grid: Grid, col: number): Date | undefined => {
  const first = grid.cells[0];
  if (!first || col < 0 || col >= grid.cols) return undefined;
  return new Date(first.date.getTime() + (col * ROWS - grid.lead) * DAY_MS);
};

/* ── Camera ─────────────────────────────────────────────────────────────── */

/**
 * Sizes and places the grid on a canvas of `width` × `height` CSS pixels,
 * leaving room for the weekday labels on the left and month names on top
 * (`fontSize` is the label text size), and a margin for the turned terrain.
 */
export const fitView = (
  cols: number,
  width: number,
  height: number,
  fontSize = 12,
): Pick<View, 'cell' | 'x' | 'y'> => {
  const left = fontSize * 2.8;
  const top = fontSize * 1.8;
  const cell = Math.max(
    0,
    Math.min((width - left - 8) / (Math.max(cols, 1) + 1.5), (height - top - 8) / (ROWS + 1.5)),
  );
  return { cell, x: left + (width - left) / 2, y: top + (height - top) / 2 };
};

/** Turns grid coordinates (x along weeks, y up, z down the weekdays) into a screen point. */
export type Projector = (x: number, y: number, z: number) => Point;

/**
 * The projection for a view: yaw about the grid's centre, then tilt by the
 * pitch. Orthographic, so there is no perspective division. As the pitch
 * rises the grid is nudged down the canvas, because columns grow upwards.
 */
export const createProjector = (view: View, cols: number): Projector => {
  const yaw = (view.yaw * Math.PI) / 180;
  const pitch = (view.pitch * Math.PI) / 180;
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch);
  const cosPitch = Math.cos(pitch);
  const centreY = view.y + MAX_HEIGHT * 0.35 * sinPitch * view.cell;
  return (x, y, z) => {
    const wx = x - cols / 2;
    const wz = z - ROWS / 2;
    const depth = wx * sinYaw + wz * cosYaw;
    return [
      view.x + (wx * cosYaw - wz * sinYaw) * view.cell,
      centreY + (depth * cosPitch - y * sinPitch) * view.cell,
    ];
  };
};

/**
 * How near a cell is to the viewer once the grid is turned: larger is nearer.
 * Only the yaw matters, since tilting keeps the order of things on the ground.
 */
export const depthOf = (cell: Cell, cols: number, yaw: number): number => {
  const angle = (yaw * Math.PI) / 180;
  return (
    (cell.col + 0.5 - cols / 2) * Math.sin(angle) + (cell.row + 0.5 - ROWS / 2) * Math.cos(angle)
  );
};

/**
 * Cell indexes from the furthest to the nearest (painter's algorithm): drawn
 * in this order, nearer columns cover the ones behind them.
 */
export const depthOrder = (grid: Grid, yaw: number): number[] => {
  const depths = grid.cells.map((cell) => depthOf(cell, grid.cols, yaw));
  return grid.cells.map((cell) => cell.index).sort((a, b) => depths[a]! - depths[b]! || a - b);
};

/**
 * Which of a column's two side faces can be seen: the one turned towards the
 * viewer. Neither when the grid isn't turned. (The top is always visible and
 * the front, the Sunday-side face, is whenever the view is tilted.)
 */
export const visibleSide = (yaw: number): 'left' | 'right' | null =>
  yaw > 0 ? 'right' : yaw < 0 ? 'left' : null;

/** The faces of one column that face the viewer, each as four screen points. */
export interface ColumnFaces {
  top: Point[];
  /** The Sunday-side face; null in flat view or for a column with no height. */
  front: Point[] | null;
  /** The left or right face, whichever is turned towards the viewer. */
  side: Point[] | null;
}

/** Projects the visible faces of the column standing on `cell`, `height` cells tall. */
export const columnFaces = (
  project: Projector,
  cell: Pick<Cell, 'col' | 'row'>,
  height: number,
  view: Pick<View, 'yaw' | 'pitch'>,
): ColumnFaces => {
  const x0 = cell.col + INSET;
  const x1 = cell.col + 1 - INSET;
  const z0 = cell.row + INSET;
  const z1 = cell.row + 1 - INSET;
  const h = Math.max(0, height);
  const top = [project(x0, h, z0), project(x1, h, z0), project(x1, h, z1), project(x0, h, z1)];
  if (h <= 0 || view.pitch <= 0) return { top, front: null, side: null };

  const front = [top[3]!, top[2]!, project(x1, 0, z1), project(x0, 0, z1)];
  const which = visibleSide(view.yaw);
  const side =
    which === 'right'
      ? [top[1]!, top[2]!, project(x1, 0, z1), project(x1, 0, z0)]
      : which === 'left'
        ? [top[0]!, top[3]!, project(x0, 0, z1), project(x0, 0, z0)]
        : null;
  return { top, front, side };
};

/** True if the point is inside the polygon (ray casting; works for any simple polygon). */
export const pointInPolygon = (x: number, y: number, polygon: readonly Point[]): boolean => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]!;
    const [xj, yj] = polygon[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/**
 * The index of the column under a screen point, or -1. Columns are tested
 * nearest first, against the same faces that are drawn, so the answer is
 * always the column the pointer appears to touch. `heights` holds each
 * column's current height (they change while the terrain animates).
 */
export const hitTest = (
  grid: Grid,
  view: View,
  heights: ArrayLike<number>,
  x: number,
  y: number,
): number => {
  const project = createProjector(view, grid.cols);
  const order = depthOrder(grid, view.yaw);
  for (let i = order.length - 1; i >= 0; i--) {
    const index = order[i]!;
    const faces = columnFaces(project, grid.cells[index]!, heights[index] ?? 0, view);
    if (
      pointInPolygon(x, y, faces.top) ||
      (faces.front && pointInPolygon(x, y, faces.front)) ||
      (faces.side && pointInPolygon(x, y, faces.side))
    ) {
      return index;
    }
  }
  return -1;
};

/* ── The rising wave ────────────────────────────────────────────────────── */

/**
 * For each cell, how late it joins the wave that spreads from `origin`: 0 at
 * the origin, 1 at the cell furthest from it.
 */
export const waveDelays = (grid: Grid, origin: Pick<Cell, 'col' | 'row'>): Float32Array => {
  const distances = grid.cells.map((cell) =>
    Math.hypot(cell.col - origin.col, cell.row - origin.row),
  );
  const furthest = distances.reduce((a, b) => Math.max(a, b), 0) || 1;
  return Float32Array.from(distances, (distance) => distance / furthest);
};

/**
 * How far a column has risen, `elapsed` seconds into the wave: 0 before its
 * turn, a little over 1 as it overshoots, then exactly 1. `delay` comes from
 * waveDelays. A negative `elapsed` means the wave hasn't started.
 */
export const riseAmount = (delay: number, elapsed: number): number =>
  elapsed < 0
    ? 0
    : easeOutBack((elapsed - delay * WAVE_LAG * RISE_TIME) / RISE_TIME, WAVE_OVERSHOOT);

/** Seconds from the start of the wave until the last column has settled. */
export const WAVE_DURATION = RISE_TIME * (1 + WAVE_LAG);

/* ── Date labels ────────────────────────────────────────────────────────── */

/** Formats the grid's dates for one locale. */
export interface DateLabels {
  /** "Mon, 3 Mar": a day in the readout. */
  day: (date: Date) => string;
  /** "3 Mar 2026": the start of a week, in the data table. */
  week: (date: Date) => string;
  /** "Mar": a month name along the top. */
  month: (date: Date) => string;
  /** "Mon": a weekday row's name. */
  weekday: (row: number) => string;
  /** "Monday": a weekday row's full name, for the data table. */
  weekdayLong: (row: number) => string;
}

/**
 * Date formatters for a locale (the runtime's default when undefined or not
 * recognised). Create once and reuse: building an Intl.DateTimeFormat is slow.
 */
export const createDateLabels = (locale?: string): DateLabels => {
  const format = (options: Intl.DateTimeFormatOptions) => {
    const withZone: Intl.DateTimeFormatOptions = { ...options, timeZone: 'UTC' };
    try {
      return new Intl.DateTimeFormat(locale, withZone);
    } catch {
      return new Intl.DateTimeFormat(undefined, withZone);
    }
  };
  const day = format({ weekday: 'short', day: 'numeric', month: 'short' });
  const week = format({ day: 'numeric', month: 'short', year: 'numeric' });
  const month = format({ month: 'short' });
  const weekday = format({ weekday: 'short' });
  const weekdayLong = format({ weekday: 'long' });
  // 1 January 2024 was a Monday.
  const monday = Date.UTC(2024, 0, 1);
  return {
    day: (date) => day.format(date),
    week: (date) => week.format(date),
    month: (date) => month.format(date),
    weekday: (row) => weekday.format(monday + row * DAY_MS),
    weekdayLong: (row) => weekdayLong.format(monday + row * DAY_MS),
  };
};

/** A label drawn beside the grid. */
export interface Mark {
  /** The column (month names) or row (weekdays) it belongs to. */
  at: number;
  text: string;
}

/** "Mon", "Wed", "Fri" for the rows that get a label. */
export const weekdayMarks = (labels: DateLabels): Mark[] =>
  WEEKDAY_LABEL_ROWS.map((row) => ({ at: row, text: labels.weekday(row) }));

/**
 * A month name over each column whose Monday falls in a new month. The first
 * column is named too, unless the next month starts so soon that the names
 * would touch.
 */
export const monthMarks = (grid: Grid, labels: DateLabels): Mark[] => {
  const marks: Mark[] = [];
  let previous = -1;
  for (let col = 0; col < grid.cols; col++) {
    // The column's first day decides: a month is named over its first full week.
    const cell = cellAt(grid, col, 0) ?? grid.cells[0]!;
    const month = cell.date.getUTCFullYear() * 12 + cell.date.getUTCMonth();
    if (month !== previous) marks.push({ at: col, text: labels.month(cell.date) });
    previous = month;
  }
  if (marks.length > 1 && marks[1]!.at - marks[0]!.at < 3) marks.shift();
  return marks;
};
