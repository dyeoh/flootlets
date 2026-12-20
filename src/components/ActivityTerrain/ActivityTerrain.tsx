/*
 * ActivityTerrain: a contribution-style heatmap (one square per day, Monday to
 * Sunday down, weeks across) that tilts up into a 3D terrain of columns the
 * visitor can turn by dragging. Use it for "how busy was each day": orders,
 * sign-ups, messages.
 *
 * The design follows kokonutui's "Activity Terrain" (MIT,
 * https://kokonutui.com/docs/components/activity-terrain); the code is our own.
 *
 * How it is put together, in the order data flows:
 *   props → terrain.ts (pure: days into a grid, projection, hit testing)
 *         → a simulation object here (camera angles, column heights; plain
 *           mutable numbers, advanced once per frame with lib/motion.ts)
 *         → draw.ts (pure: paints one frame to the canvas).
 * Pointer and key events only ever write to signals or to the simulation; the
 * canvas is repainted from those, never read back.
 *
 * The card, total, toggle, legend and a visually hidden data table are plain
 * HTML and render on the server. The canvas is an enhancement drawn after
 * mount: without it (no JavaScript, no 2D canvas) the numbers are still there.
 *
 * Controlled or uncontrolled view: pass `flat` and the parent owns the view;
 * the component then only reports what the visitor asked for through
 * `onFlatChange` and shows whatever `flat` says. Leave `flat` out and the
 * component keeps the state itself, starting from `defaultFlat`.
 */
import type { JSX } from '@solidjs/web';
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  flush,
  For,
  omit,
  onSettled,
} from 'solid-js';

import {
  clamp,
  glide,
  glideDistance,
  isAtRest,
  rubberBand,
  type Spring,
  spring,
  stepSpring,
} from '../../lib/motion';
import { cn } from '../../lib/utils';
import { VisuallyHidden } from '../VisuallyHidden/VisuallyHidden';
import { drawFrame, LEVEL_STYLES, readPalette } from './draw';
import {
  buildGrid,
  type Cell,
  cellAt,
  createDateLabels,
  fitView,
  type Grid,
  hitTest,
  monthMarks,
  riseAmount,
  ROWS,
  type View,
  WAVE_DURATION,
  waveDelays,
  weekdayMarks,
  weekStart,
} from './terrain';

/* ── Text ───────────────────────────────────────────────────────────────── */

/**
 * The word for what is being counted, by plural category of the locale
 * (`Intl.PluralRules`). English needs `one` and `other`; other languages may
 * need `few`, `many` and so on, or only `other`.
 */
export interface ActivityTerrainUnit {
  other: string;
  zero?: string;
  one?: string;
  two?: string;
  few?: string;
  many?: string;
}

/** Every piece of text the component shows or announces, for translation. */
export interface ActivityTerrainLabels {
  /** The view buttons. */
  flat: string;
  terrain: string;
  /** Accessible name of the pair of view buttons. */
  view: string;
  /** The ends of the legend. */
  less: string;
  more: string;
  /** The readout with no day selected, e.g. "1,204 orders in the last 26 weeks". */
  total: (count: string, unit: string, weeks: number) => string;
  /** The readout for one day, e.g. "12 orders on Mon, 3 Mar". */
  day: (count: string, unit: string, date: string) => string;
  /** Accessible name of the canvas. */
  chart: (title: string) => string;
  /** How to use the canvas with a keyboard; read after its name. */
  hint: string;
  /** Caption of the data table for screen readers. */
  caption: (title: string, unit: string) => string;
  /** Header of the table column that holds each week's first day. */
  week: string;
}

const DEFAULT_LABELS: ActivityTerrainLabels = {
  flat: 'Flat',
  terrain: 'Terrain',
  view: 'View',
  less: 'Less',
  more: 'More',
  total: (count, unit, weeks) =>
    `${count} ${unit} in the last ${weeks} ${weeks === 1 ? 'week' : 'weeks'}`,
  day: (count, unit, date) => `${count} ${unit} on ${date}`,
  chart: (title) => `${title} chart`,
  hint: 'Use the arrow keys to read each day.',
  caption: (title, unit) => `${title}, ${unit} per day`,
  week: 'Week starting',
};

const DEFAULT_UNIT: ActivityTerrainUnit = { one: 'order', other: 'orders' };

/** Props for {@link ActivityTerrain}; anything else goes to its root `<div>`. */
export interface ActivityTerrainProps extends Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  'title' | 'children'
> {
  /** One count per day, oldest first. Negative and non-numeric values count as 0. */
  data: readonly number[];
  /**
   * The date of the last value, as `YYYY-MM-DD`. Pass it when rendering on a
   * server, whose "today" may differ from the visitor's.
   * @defaultValue today, in local time
   */
  endDate?: string;
  /**
   * Heading of the card.
   * @defaultValue `'Activity'`
   */
  title?: string;
  /**
   * What is counted, singular and plural.
   * @defaultValue `{ one: 'order', other: 'orders' }`
   */
  unit?: ActivityTerrainUnit;
  /**
   * BCP 47 locale for dates, numbers and plurals, such as `'en-MY'`.
   * @defaultValue the runtime's locale
   */
  locale?: string;
  /** Controlled view: true shows the flat heatmap, false the terrain. Use with `onFlatChange`. */
  flat?: boolean;
  /**
   * Uncontrolled starting view. When false, the terrain rises when scrolled
   * into view.
   * @defaultValue `false`
   */
  defaultFlat?: boolean;
  /** Called when the visitor picks a view, with a button or by dragging the terrain flat or up. */
  onFlatChange?: (flat: boolean) => void;
  /** Translations; anything left out keeps its English default. */
  labels?: Partial<ActivityTerrainLabels>;
}

/* ── Simulation ─────────────────────────────────────────────────────────── */

/** Where the camera rests in terrain view, degrees. */
const TERRAIN_PITCH = 56;
const TERRAIN_YAW = 18;
/** How far the terrain can be turned and tilted; beyond these it rubber-bands. */
const YAW_LIMIT = 38;
const PITCH_LIMIT = 66;
/** The furthest a drag can stretch past a limit, degrees. */
const STRETCH = 14;
/** Degrees turned per pixel dragged. */
const YAW_PER_PX = 0.32;
const PITCH_PER_PX = 0.36;
/** A drag released heading below this pitch settles flat; above, as terrain. */
const FLAT_BELOW = 28;
/** Momentum after a drag halves every this many seconds. */
const HALF_LIFE = 0.16;
/** A press that moves less than this many pixels is a tap, not a drag. */
const TAP_SLOP = 4;
/** A drag's release speed is measured over its last this many milliseconds. */
const TRAIL_MS = 80;
/** How far the active column lifts, in cells. */
const HOVER_LIFT = 0.45;
/** The columns start to rise once the terrain has tilted this far, degrees. */
const WAVE_START_PITCH = 12;
/** Longest time step, seconds: after a stall the animation continues, it doesn't jump. */
const MAX_STEP = 1 / 30;
/** Sharper than a screen can show, and expensive: cap the canvas resolution. */
const MAX_DPR = 2;
/** Below this distance and speed (degrees or cells, per second) a spring is treated as arrived. */
const REST = 0.02;

const PITCH_SPRING = spring(140);
const YAW_SPRING = spring(180);
const HOVER_SPRING = spring(400, 0.7);

/**
 * Everything that changes from frame to frame. Deliberately a plain mutable
 * object and not signals: these numbers change 60 times a second and only the
 * canvas depends on them. As signals, every frame would run Solid's
 * dependency tracking for values no DOM node reads, and physics would be
 * spread over effects. Kept here, one function (`advance`) moves time forward
 * and one (`drawFrame`) paints the result; Solid only hears about the things
 * the DOM shows (view, active day, dragging).
 */
interface Simulation {
  yaw: Spring;
  pitch: Spring;
  /** Where the pitch is heading: 0 or TERRAIN_PITCH. */
  pitchTarget: number;
  /** Where the yaw is heading; null lets it coast and rest anywhere inside the limits. */
  yawTarget: number | null;
  /** True while a drag owns the camera, so springs leave it alone. */
  held: boolean;
  /** Seconds since the columns began to rise; -1 before they have. */
  wave: number;
  /** The cell the wave spreads from. */
  origin: Pick<Cell, 'col' | 'row'>;
  /** The grid the arrays below were sized for. */
  grid: Grid | null;
  /** Per cell: its turn in the wave (0–1), its hover lift and that lift's velocity. */
  delays: Float32Array;
  lift: Float64Array;
  liftVelocity: Float64Array;
  /** Per cell: the height to draw this frame, in cells. Written by `advance`. */
  heights: Float64Array;
}

const still = (value: number): Spring => ({ value, velocity: 0 });

function createSimulation(): Simulation {
  return {
    yaw: still(0),
    pitch: still(0),
    pitchTarget: 0,
    yawTarget: 0,
    held: false,
    wave: -1,
    origin: { col: 0, row: 3 },
    grid: null,
    delays: new Float32Array(0),
    lift: new Float64Array(0),
    liftVelocity: new Float64Array(0),
    heights: new Float64Array(0),
  };
}

/** Points the camera at the flat or the terrain pose. Coming up from flat, the yaw swings out too. */
function aim(sim: Simulation, flat: boolean): void {
  sim.yawTarget = flat ? 0 : sim.pitchTarget === 0 ? TERRAIN_YAW : sim.yawTarget;
  sim.pitchTarget = flat ? 0 : TERRAIN_PITCH;
}

/** Restarts the rising wave from a cell. */
function startWave(sim: Simulation, grid: Grid, origin: Pick<Cell, 'col' | 'row'>): void {
  sim.origin = { col: origin.col, row: origin.row };
  sim.delays = waveDelays(grid, sim.origin);
  sim.wave = 0;
}

/**
 * Moves the simulation forward by `dt` seconds and writes the heights to
 * draw. Returns true while anything is still moving, so the caller knows
 * whether to ask for another frame. With `reducedMotion`, everything jumps
 * straight to where it was heading.
 */
function advance(
  sim: Simulation,
  grid: Grid,
  active: number,
  dt: number,
  reducedMotion: boolean,
): boolean {
  const count = grid.cells.length;
  if (sim.grid !== grid) {
    sim.grid = grid;
    sim.delays = waveDelays(grid, sim.origin);
    sim.lift = new Float64Array(count);
    sim.liftVelocity = new Float64Array(count);
    sim.heights = new Float64Array(count);
  }
  let moving = false;

  if (reducedMotion) {
    if (!sim.held) {
      sim.pitch = still(sim.pitchTarget);
      sim.yaw = still(sim.yawTarget ?? clamp(sim.yaw.value, -YAW_LIMIT, YAW_LIMIT));
    }
    sim.wave = WAVE_DURATION;
  } else {
    if (!sim.held) {
      sim.pitch = stepSpring(sim.pitch, sim.pitchTarget, PITCH_SPRING, dt);
      if (isAtRest(sim.pitch, sim.pitchTarget, REST)) sim.pitch = still(sim.pitchTarget);
      else moving = true;

      // Outside its limits the yaw is pulled back to the nearest one.
      const limit = clamp(sim.yaw.value, -YAW_LIMIT, YAW_LIMIT);
      const target = sim.yawTarget ?? (limit !== sim.yaw.value ? limit : null);
      if (target !== null) {
        sim.yaw = stepSpring(sim.yaw, target, YAW_SPRING, dt);
        if (isAtRest(sim.yaw, target, REST)) sim.yaw = still(target);
        else moving = true;
      } else if (Math.abs(sim.yaw.velocity) > REST) {
        // Momentum from the drag, fading out.
        const step = glide(sim.yaw.velocity, HALF_LIFE, dt);
        sim.yaw = { value: sim.yaw.value + step.distance, velocity: step.velocity };
        moving = true;
      } else {
        sim.yaw = still(sim.yaw.value);
      }
    }
    if (sim.wave < 0) {
      if (sim.pitch.value > WAVE_START_PITCH) sim.wave = 0;
    } else {
      sim.wave = Math.min(sim.wave + dt, WAVE_DURATION);
    }
    if (sim.wave >= 0 && sim.wave < WAVE_DURATION) moving = true;
  }

  for (let i = 0; i < count; i++) {
    const target = i === active ? HOVER_LIFT : 0;
    if (reducedMotion) {
      sim.lift[i] = target;
      sim.liftVelocity[i] = 0;
    } else if (sim.lift[i] !== target || sim.liftVelocity[i] !== 0) {
      const next = stepSpring(
        { value: sim.lift[i]!, velocity: sim.liftVelocity[i]! },
        target,
        HOVER_SPRING,
        dt,
      );
      const arrived = isAtRest(next, target, REST);
      sim.lift[i] = arrived ? target : next.value;
      sim.liftVelocity[i] = arrived ? 0 : next.velocity;
      if (!arrived) moving = true;
    }
    sim.heights[i] = grid.cells[i]!.height * riseAmount(sim.delays[i]!, sim.wave) + sim.lift[i]!;
  }
  return moving;
}

/* ── Component ──────────────────────────────────────────────────────────── */

const ROW_INDEXES = Array.from({ length: ROWS }, (_, row) => row);

const toggleClass =
  'rounded-sm px-2.5 py-1 text-sm font-medium text-muted-foreground transition-colors aria-[pressed=false]:hover:text-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground motion-reduce:transition-none';

/** `new Intl.Thing(locale)`, falling back to the runtime's locale if `locale` isn't valid. */
function intl<T>(create: (locale?: string) => T, locale?: string): T {
  try {
    return create(locale);
  } catch {
    return create(undefined);
  }
}

/** Listens to a media query, including in older Safari, which only has addListener. */
function onMediaChange(query: MediaQueryList | undefined, listener: () => void): () => void {
  if (!query) return () => {};
  if (query.addEventListener) {
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
  }
  /* eslint-disable @typescript-eslint/no-deprecated -- Safari before 14 has only
     addListener/removeListener; this branch exists for exactly those browsers. */
  query.addListener?.(listener);
  return () => query.removeListener?.(listener);
  /* eslint-enable @typescript-eslint/no-deprecated -- end of the Safari fallback */
}

/**
 * A heatmap of daily counts that rises into a 3D terrain. The canvas is an
 * enhancement: the total, each day (by hover, tap or arrow keys) and a hidden
 * data table carry the same numbers as text.
 *
 * @example
 * ```tsx
 * <ActivityTerrain
 *   data={ordersPerDay}
 *   endDate="2026-12-20"
 *   title="Orders"
 *   locale="en-MY"
 * />
 * ```
 */
export function ActivityTerrain(props: ActivityTerrainProps) {
  const rest = omit(
    props,
    'data',
    'endDate',
    'title',
    'unit',
    'locale',
    'flat',
    'defaultFlat',
    'onFlatChange',
    'labels',
    'class',
  );
  const titleId = createUniqueId();
  const hintId = createUniqueId();
  let canvas!: HTMLCanvasElement;

  const labels = createMemo(() => ({ ...DEFAULT_LABELS, ...props.labels }));
  const title = () => props.title ?? 'Activity';
  const unit = () => props.unit ?? DEFAULT_UNIT;
  const grid = createMemo(() => buildGrid(props.data, props.endDate));
  const dates = createMemo(() => createDateLabels(props.locale));
  const numbers = createMemo(() => intl((l) => new Intl.NumberFormat(l), props.locale));
  const plurals = createMemo(() => intl((l) => new Intl.PluralRules(l), props.locale));
  const weekdays = createMemo(() => weekdayMarks(dates()));
  const months = createMemo(() => monthMarks(grid(), dates()));

  // The three pieces of state the DOM shows. Everything per-frame is in the simulation.
  // Seeded from `defaultFlat`, then owned here: the toggle and drags write it.
  const [ownFlat, setOwnFlat] = createSignal(() => props.defaultFlat ?? false);
  const [active, setActive] = createSignal(-1);
  const [dragging, setDragging] = createSignal(false);
  // What the live region says: only days reached with the keyboard, so that
  // moving a mouse over the chart doesn't make a screen reader talk.
  const [announcement, setAnnouncement] = createSignal('');

  const isFlat = () => props.flat ?? ownFlat();
  const requestFlat = (next: boolean) => {
    if (next === isFlat()) return;
    if (props.flat === undefined) setOwnFlat(next);
    props.onFlatChange?.(next);
  };

  const unitFor = (count: number) => unit()[plurals().select(count)] ?? unit().other;
  const describe = (cell: Cell) =>
    labels().day(numbers().format(cell.count), unitFor(cell.count), dates().day(cell.date));
  const activeCell = (): Cell | undefined => grid().cells[active()];
  const readout = () => {
    const cell = activeCell();
    if (cell) return describe(cell);
    const total = grid().total;
    const weeks = Math.max(1, Math.round(grid().cells.length / ROWS));
    return labels().total(numbers().format(total), unitFor(total), weeks);
  };
  const tableRows = createMemo(() => {
    const g = grid();
    const format = dates();
    return Array.from({ length: g.cols }, (_, col) => ({
      start: format.week(weekStart(g, col)!),
      days: ROW_INDEXES.map((row) => cellAt(g, col, row)),
    }));
  });

  const onKeyDown = (event: KeyboardEvent) => {
    const g = grid();
    const current = activeCell();
    let next: Cell | undefined;
    switch (event.key) {
      case 'ArrowLeft':
        next = current && cellAt(g, current.col - 1, current.row);
        break;
      case 'ArrowRight':
        next = current && cellAt(g, current.col + 1, current.row);
        break;
      case 'ArrowUp':
        next = current && cellAt(g, current.col, current.row - 1);
        break;
      case 'ArrowDown':
        next = current && cellAt(g, current.col, current.row + 1);
        break;
      case 'Home':
        // The first and last columns can be partly empty; then the row starts one in.
        next = current && (cellAt(g, 0, current.row) ?? cellAt(g, 1, current.row));
        break;
      case 'End':
        next =
          current && (cellAt(g, g.cols - 1, current.row) ?? cellAt(g, g.cols - 2, current.row));
        break;
      default:
        return;
    }
    event.preventDefault();
    // The first key press starts from the most recent day.
    if (!current) next = g.cells[g.cells.length - 1];
    if (!next) return;
    setActive(next.index);
    setAnnouncement(describe(next));
  };

  const onBlur = () => {
    setActive(-1);
    setAnnouncement('');
  };

  // The canvas side, filled in by the browser-only setup below. Until it
  // exists (server render, no canvas support) there is nothing to repaint.
  let stage: { invalidate: () => void; showView: (flat: boolean) => void } | undefined;

  /* Signals → simulation → canvas. Effects are created here, in the component
     body, because nothing reactive may be created inside onSettled. */
  createEffect(
    () => {
      grid();
      active();
      weekdays();
      months();
    },
    () => stage?.invalidate(),
  );
  createEffect(isFlat, (flat) => stage?.showView(flat));

  // Everything below needs a browser: the canvas, observers, media queries.
  // It runs once the first render has settled; the function it returns undoes
  // it when the component is removed.
  onSettled(() => {
    // jsdom and canvas-less browsers return null (or throw): stay with the HTML.
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    const firstPalette = ctx && readPalette(canvas);
    if (!ctx || !firstPalette) return;
    const context = ctx;
    let palette = firstPalette;

    const sim = createSimulation();
    const size = { width: 0, height: 0, dpr: 1, fontSize: 12 };
    const reducedQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const schemeQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
    let inView = false; // the canvas is on screen
    let entered = false; // the entrance has been triggered
    let dirty = true; // a frame is owed
    let frameId = 0;
    let lastTime = 0;

    const view = (): View => ({
      yaw: sim.yaw.value,
      pitch: sim.pitch.value,
      ...fitView(grid().cols, size.width, size.height, size.fontSize),
    });

    /** Advances the simulation and paints. Returns true if another frame is needed. */
    const paint = (dt: number): boolean => {
      const moving = advance(sim, grid(), active(), dt, reducedQuery?.matches ?? false);
      drawFrame(
        context,
        {
          width: size.width,
          height: size.height,
          dpr: size.dpr,
          grid: grid(),
          view: view(),
          heights: sim.heights,
          active: active(),
          weekdays: weekdays(),
          months: months(),
        },
        palette,
      );
      return moving;
    };

    // The loop runs only while a frame is owed and someone can see it.
    const schedule = () => {
      if (!frameId && inView && !document.hidden) frameId = requestAnimationFrame(tick);
    };
    const invalidate = () => {
      dirty = true;
      schedule();
    };
    const tick = (now: number) => {
      frameId = 0;
      const dt = lastTime ? Math.min((now - lastTime) / 1000, MAX_STEP) : 0;
      dirty = paint(dt);
      lastTime = dirty ? now : 0;
      if (dirty) schedule();
    };
    const resume = () => {
      lastTime = 0;
      if (dirty) schedule();
    };

    const measure = () => {
      size.width = canvas.clientWidth;
      size.height = canvas.clientHeight;
      size.dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      size.fontSize = parseFloat(getComputedStyle(canvas).fontSize) || 12;
      const width = Math.round(size.width * size.dpr);
      const height = Math.round(size.height * size.dpr);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      // Resizing clears the canvas, so repaint now and not a frame later.
      if (paint(0)) invalidate();
    };

    const retheme = () => {
      palette = readPalette(canvas) ?? palette;
      invalidate();
    };

    const enter = () => {
      if (entered) return;
      entered = true;
      aim(sim, isFlat());
      invalidate();
    };

    stage = {
      invalidate,
      showView: (flat) => {
        // Before the entrance the camera stays flat, whatever the view will be.
        if (entered) aim(sim, flat);
        invalidate();
      },
    };

    /* Pointer: hover picks a day, a drag turns the camera, a tap restarts the wave. */
    let press: {
      id: number;
      startX: number;
      startY: number;
      x: number;
      y: number;
      moved: boolean;
      /** The angles the drag asks for, before rubber-banding. */
      rawYaw: number;
      rawPitch: number;
      /** Where the camera was over the last moments of the drag, to measure its speed on release. */
      trail: { time: number; yaw: number; pitch: number }[];
    } | null = null;

    const cellUnder = (event: PointerEvent): number => {
      const box = canvas.getBoundingClientRect();
      return hitTest(
        grid(),
        view(),
        sim.heights,
        event.clientX - box.left,
        event.clientY - box.top,
      );
    };

    const onPointerDown = (event: PointerEvent) => {
      if (press || (event.pointerType === 'mouse' && event.button !== 0)) return;
      press = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        x: event.clientX,
        y: event.clientY,
        moved: false,
        rawYaw: 0,
        rawPitch: 0,
        trail: [],
      };
      // Capture keeps the drag alive when the pointer leaves the canvas.
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // The pointer is already gone; the drag simply ends at the edge.
      }
      setDragging(true);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!press) {
        setActive(cellUnder(event));
        return;
      }
      if (event.pointerId !== press.id) return;
      if (!press.moved) {
        if (Math.hypot(event.clientX - press.startX, event.clientY - press.startY) <= TAP_SLOP) {
          return;
        }
        // From here it is a drag: the pointer takes the camera over from the springs.
        press.moved = true;
        press.rawYaw = sim.yaw.value;
        press.rawPitch = sim.pitch.value;
        sim.held = true;
      } else {
        press.rawYaw += (event.clientX - press.x) * YAW_PER_PX;
        press.rawPitch -= (event.clientY - press.y) * PITCH_PER_PX;
      }
      press.x = event.clientX;
      press.y = event.clientY;
      sim.yaw = still(rubberBand(press.rawYaw, -YAW_LIMIT, YAW_LIMIT, STRETCH));
      sim.pitch = still(rubberBand(press.rawPitch, 0, PITCH_LIMIT, STRETCH));
      press.trail.push({ time: event.timeStamp, yaw: sim.yaw.value, pitch: sim.pitch.value });
      while (event.timeStamp - press.trail[0]!.time > TRAIL_MS) press.trail.shift();
      invalidate();
    };

    const onPointerEnd = (event: PointerEvent) => {
      if (event.pointerId !== press?.id) return;
      const released = press;
      press = null;
      setDragging(false);
      if (!released.moved) {
        if (event.type !== 'pointerup') return;
        // A tap: select the day and send the wave out again from it.
        const index = cellUnder(event);
        setActive(index);
        const cell = grid().cells[index];
        if (cell) startWave(sim, grid(), cell);
        invalidate();
        return;
      }
      // Momentum is the average speed over the drag's last moments, in degrees
      // per second. A drag that paused before release, or a trail too short to
      // measure, has none.
      const first = released.trail[0]!;
      const last = released.trail[released.trail.length - 1]!;
      const seconds = (last.time - first.time) / 1000;
      const thrown = seconds >= 0.01 && event.timeStamp - last.time <= TRAIL_MS;
      const pitchSpeed = thrown ? (last.pitch - first.pitch) / seconds : 0;
      sim.held = false;
      sim.yaw = { value: sim.yaw.value, velocity: thrown ? (last.yaw - first.yaw) / seconds : 0 };
      sim.pitch = { value: sim.pitch.value, velocity: pitchSpeed };
      // Settle on the view the gesture was heading for; the yaw coasts where it was thrown.
      const flat = sim.pitch.value + glideDistance(pitchSpeed, HALF_LIFE) < FLAT_BELOW;
      sim.pitchTarget = flat ? 0 : TERRAIN_PITCH;
      sim.yawTarget = flat ? 0 : null;
      requestFlat(flat);
      // Signal writes are only readable after a flush, and the next line needs
      // the answer now.
      flush();
      // A controlled parent may have said no: then go back to the view it wants.
      if (isFlat() !== flat) aim(sim, isFlat());
      invalidate();
    };

    const onPointerLeave = (event: PointerEvent) => {
      // A finger "leaves" the moment it lifts: keep the day it tapped on show.
      if (!press && event.pointerType !== 'touch') setActive(-1);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerEnd);
    canvas.addEventListener('pointercancel', onPointerEnd);
    canvas.addEventListener('pointerleave', onPointerLeave);

    /* Size: follow the canvas element; without ResizeObserver, the window. */
    let resizeObserver: ResizeObserver | undefined;
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(measure);
      resizeObserver.observe(canvas);
    } else {
      window.addEventListener('resize', measure);
    }

    /* Visibility: run the entrance when first seen; pause when off screen or in a hidden tab. */
    let intersectionObserver: IntersectionObserver | undefined;
    if (typeof IntersectionObserver === 'function') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (!entry) return;
          inView = entry.isIntersecting;
          // Wait until a good part is showing, so the entrance isn't missed.
          if (entry.intersectionRatio >= 0.3) enter();
          if (inView) resume();
        },
        { threshold: [0, 0.3] },
      );
      intersectionObserver.observe(canvas);
    } else {
      inView = true;
      enter();
    }
    const onVisibility = () => {
      if (!document.hidden) resume();
    };
    document.addEventListener('visibilitychange', onVisibility);

    /* Theme: colours are read from CSS once, so read them again when the theme changes. */
    let themeObserver: MutationObserver | undefined;
    if (typeof MutationObserver === 'function') {
      themeObserver = new MutationObserver(retheme);
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'data-theme', 'style'],
      });
    }
    const offScheme = onMediaChange(schemeQuery, retheme);
    const offReduced = onMediaChange(reducedQuery, invalidate);

    measure();

    return () => {
      stage = undefined;
      cancelAnimationFrame(frameId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerEnd);
      canvas.removeEventListener('pointercancel', onPointerEnd);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', measure);
      intersectionObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      themeObserver?.disconnect();
      offScheme();
      offReduced();
    };
  });

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      data-slot="activity-terrain"
      data-view={isFlat() ? 'flat' : 'terrain'}
      class={cn(
        'flex flex-col gap-4 rounded-xl border bg-card p-4 text-card-foreground',
        props.class,
      )}
      {...rest}
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="grid min-w-0 gap-1.5">
          <div id={titleId} data-slot="activity-terrain-title" class="leading-none font-semibold">
            {title()}
          </div>
          <p data-slot="activity-terrain-readout" class="text-sm text-muted-foreground">
            {readout()}
          </p>
        </div>
        <div
          role="group"
          aria-label={labels().view}
          data-slot="activity-terrain-toggle"
          class="inline-flex shrink-0 gap-0.5 rounded-md border p-0.5"
        >
          <button
            type="button"
            aria-pressed={isFlat() ? 'true' : 'false'}
            class={toggleClass}
            onClick={() => requestFlat(true)}
          >
            {labels().flat}
          </button>
          <button
            type="button"
            aria-pressed={isFlat() ? 'false' : 'true'}
            class={toggleClass}
            onClick={() => requestFlat(false)}
          >
            {labels().terrain}
          </button>
        </div>
      </div>

      {/*
        A canvas is one opaque box to assistive technology. role="application"
        is the ARIA role for a focusable widget that handles its own keys: it
        tells screen readers to pass the arrow keys through instead of using
        them to browse. (role="img" would be right for a static picture, but
        screen readers keep the arrow keys for themselves on an image, and
        role="grid" requires row and cell elements a canvas doesn't have.) The
        hint says which keys work; each day reached is announced by the live
        region below, and the table after it holds every number.
      */}
      <canvas
        ref={canvas}
        // eslint-disable-next-line jsx-a11y-x/no-interactive-element-to-noninteractive-role -- the focusable canvas handles its own arrow keys; role="application" is how screen readers learn to pass them through (see above)
        role="application"
        tabindex="0"
        aria-label={labels().chart(title())}
        aria-describedby={hintId}
        data-slot="activity-terrain-canvas"
        class={cn(
          'block h-72 w-full touch-pan-y rounded-md text-xs select-none',
          dragging() ? 'cursor-grabbing' : 'cursor-grab',
        )}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
      />
      <VisuallyHidden id={hintId}>{labels().hint}</VisuallyHidden>
      <VisuallyHidden role="status" aria-live="polite">
        {announcement()}
      </VisuallyHidden>

      <div
        data-slot="activity-terrain-legend"
        aria-hidden="true"
        class="flex items-center justify-end gap-1.5 text-xs text-muted-foreground"
      >
        {labels().less}
        <For each={LEVEL_STYLES}>
          {(level) => <span class={cn('size-3 rounded-xs', level.swatch)} />}
        </For>
        {labels().more}
      </div>

      {/*
        The same data as text, for screen readers: one row per week, one
        column per weekday. A plain sr-only <div> and not <VisuallyHidden>,
        because that renders a <span>, which may not contain a table.
      */}
      <div class="sr-only" data-slot="activity-terrain-table">
        <table>
          <caption>{labels().caption(title(), unit().other)}</caption>
          <thead>
            <tr>
              <th scope="col">{labels().week}</th>
              <For each={ROW_INDEXES}>
                {(row) => <th scope="col">{dates().weekdayLong(row)}</th>}
              </For>
            </tr>
          </thead>
          <tbody>
            <For each={tableRows()}>
              {(week) => (
                <tr>
                  <th scope="row">{week.start}</th>
                  <For each={week.days}>
                    {(cell) => <td>{cell ? numbers().format(cell.count) : ''}</td>}
                  </For>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
    </div>
  );
}
