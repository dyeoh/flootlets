// ActivityTerrain in jsdom, which has no canvas: these tests cover the HTML
// around it (readout, toggle, table, keyboard) and, with a stand-in 2D
// context, that the canvas wiring paints and reacts to the pointer. What the
// terrain looks like can only be checked in a real browser.
import { fireEvent, render, screen, within } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { expectNoAxeViolations } from '../../test/axe';
import { ActivityTerrain } from './ActivityTerrain';

// Two weeks, Monday 23 February to Sunday 8 March 2026, with 1…14 orders.
const data = Array.from({ length: 14 }, (_, i) => i + 1);
const base = { data, endDate: '2026-03-08', locale: 'en-GB', title: 'Orders' };

const readout = () => document.querySelector('[data-slot="activity-terrain-readout"]')!;
const canvas = () => screen.getByRole('application', { name: 'Orders chart' });

afterEach(() => vi.restoreAllMocks());

describe('ActivityTerrain', () => {
  test('renders the card: title, total, view buttons, legend and a named canvas', async () => {
    const { container } = render(() => <ActivityTerrain {...base} />);
    expect(screen.getByRole('group', { name: 'Orders' })).toHaveAttribute('data-view', 'terrain');
    expect(readout()).toHaveTextContent('105 orders in the last 2 weeks');
    expect(screen.getByRole('button', { name: 'Flat' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Terrain' })).toHaveAttribute('aria-pressed', 'true');
    expect(canvas()).toHaveAccessibleDescription('Use the arrow keys to read each day.');
    expect(container.querySelectorAll('[data-slot="activity-terrain-legend"] span')).toHaveLength(
      5,
    );
    await expectNoAxeViolations(container);
  });

  test('gives screen readers the data as a table, one row per week', () => {
    render(() => <ActivityTerrain {...base} data={data.slice(0, 12)} endDate="2026-03-04" />);
    const table = screen.getByRole('table', { name: 'Orders, orders per day' });
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(within(rows[0]!).getAllByRole('columnheader')[1]).toHaveTextContent('Monday');
    // The first week starts on Saturday: Monday to Friday are empty.
    expect(within(rows[1]!).getByRole('rowheader')).toHaveTextContent('16 Feb 2026');
    expect(
      within(rows[1]!)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['', '', '', '', '', '1', '2']);
    expect(within(rows[3]!).getAllByRole('cell')[2]).toHaveTextContent('12');
  });

  test('the toggle flips aria-pressed and reports the change', async () => {
    const onFlatChange = vi.fn();
    render(() => <ActivityTerrain {...base} onFlatChange={onFlatChange} />);
    const flat = screen.getByRole('button', { name: 'Flat' });
    const terrain = screen.getByRole('button', { name: 'Terrain' });

    await userEvent.click(flat);
    expect(flat).toHaveAttribute('aria-pressed', 'true');
    expect(terrain).toHaveAttribute('aria-pressed', 'false');
    expect(onFlatChange).toHaveBeenLastCalledWith(true);

    // Pressing the view that is already showing changes nothing.
    await userEvent.click(flat);
    expect(onFlatChange).toHaveBeenCalledTimes(1);

    await userEvent.click(terrain);
    expect(terrain).toHaveAttribute('aria-pressed', 'true');
    expect(onFlatChange).toHaveBeenLastCalledWith(false);
  });

  test('defaultFlat starts in flat view', () => {
    render(() => <ActivityTerrain {...base} defaultFlat />);
    expect(screen.getByRole('button', { name: 'Flat' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('group', { name: 'Orders' })).toHaveAttribute('data-view', 'flat');
  });

  test('a controlled `flat` wins until the parent changes it', async () => {
    const onFlatChange = vi.fn();
    const [flat, setFlat] = createSignal(true);
    render(() => <ActivityTerrain {...base} flat={flat()} onFlatChange={onFlatChange} />);
    const terrain = screen.getByRole('button', { name: 'Terrain' });

    await userEvent.click(terrain);
    expect(onFlatChange).toHaveBeenCalledWith(false);
    expect(terrain).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Flat' })).toHaveAttribute('aria-pressed', 'true');

    setFlat(false);
    flush(); // signal writes reach the DOM on the next flush
    expect(terrain).toHaveAttribute('aria-pressed', 'true');
  });

  test('arrow keys move through the days, update the readout and announce it', async () => {
    render(() => <ActivityTerrain {...base} />);
    const status = screen.getByRole('status');
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();
    expect(canvas()).toHaveFocus();
    expect(status.textContent).toBe('');

    // The first key starts on the most recent day.
    await userEvent.keyboard('{ArrowLeft}');
    expect(readout()).toHaveTextContent(/^14 orders on Sun,? 8 Mar$/);
    expect(status).toHaveTextContent(/^14 orders on Sun,? 8 Mar$/);

    await userEvent.keyboard('{ArrowLeft}');
    expect(readout()).toHaveTextContent(/^7 orders on Sun,? 1 Mar$/);
    await userEvent.keyboard('{ArrowUp}');
    expect(readout()).toHaveTextContent(/^6 orders on Sat,? 28 Feb$/);
    await userEvent.keyboard('{End}');
    expect(readout()).toHaveTextContent(/^13 orders on Sat,? 7 Mar$/);
    // At an edge the day stays put.
    await userEvent.keyboard('{ArrowRight}');
    expect(readout()).toHaveTextContent(/^13 orders on Sat,? 7 Mar$/);
    await userEvent.keyboard('{Home}{ArrowDown}{ArrowDown}');
    expect(status).toHaveTextContent(/^7 orders on Sun,? 1 Mar$/);

    // Leaving the canvas goes back to the total.
    await userEvent.tab();
    expect(readout()).toHaveTextContent('105 orders in the last 2 weeks');
    expect(status.textContent).toBe('');
  });

  test('the readout pluralises the unit and the weeks', async () => {
    render(() => <ActivityTerrain {...base} data={[0, 0, 0, 1]} />);
    expect(readout()).toHaveTextContent('1 order in the last 1 week');
    canvas().focus();
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    expect(readout()).toHaveTextContent(/^0 orders on Sat,? 7 Mar$/);
  });

  test('unit, labels and number format can be replaced', () => {
    render(() => (
      <ActivityTerrain
        {...base}
        data={[1200, 300]}
        title="Pesanan"
        unit={{ other: 'pesanan' }}
        labels={{
          flat: 'Rata',
          terrain: 'Bukit',
          total: (count, unit, weeks) => `${count} ${unit} dalam ${weeks} minggu`,
        }}
      />
    ));
    expect(readout()).toHaveTextContent('1,500 pesanan dalam 1 minggu');
    expect(screen.getByRole('button', { name: 'Rata' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bukit' })).toBeInTheDocument();
    expect(screen.getByRole('application', { name: 'Pesanan chart' })).toBeInTheDocument();
  });

  test('forwards class and other props to the root', () => {
    render(() => <ActivityTerrain {...base} class="max-w-xl" id="orders" />);
    const root = screen.getByRole('group', { name: 'Orders' });
    expect(root).toHaveAttribute('id', 'orders');
    expect(root).toHaveClass('max-w-xl', 'bg-card');
  });

  test('stays useful when there is no 2D canvas, and with empty data', async () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const { container, unmount } = render(() => <ActivityTerrain {...base} />);
    expect(getContext).toHaveBeenCalledWith('2d');
    canvas().focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(readout()).toHaveTextContent(/^14 orders on Sun,? 8 Mar$/);
    await userEvent.click(screen.getByRole('button', { name: 'Flat' }));
    expect(screen.getByRole('button', { name: 'Flat' })).toHaveAttribute('aria-pressed', 'true');
    expect(() => fireEvent.pointerMove(canvas(), { clientX: 5, clientY: 5 })).not.toThrow();
    await expectNoAxeViolations(container);
    unmount();

    // A context that throws is treated the same way.
    getContext.mockImplementation(() => {
      throw new Error('no canvas');
    });
    render(() => <ActivityTerrain {...base} data={[]} />);
    expect(readout()).toHaveTextContent('0 orders in the last 1 week');
    canvas().focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(readout()).toHaveTextContent('0 orders in the last 1 week');
  });
});

describe('ActivityTerrain with a 2D context', () => {
  /** A stand-in context: every method is a spy, and every pixel reads back as one grey. */
  function fakeContext() {
    const spies = new Map<string, ReturnType<typeof vi.fn>>();
    const values: Record<string, unknown> = {};
    const ctx = new Proxy(values, {
      get(target, key: string) {
        if (key in target) return target[key];
        if (key === 'getImageData') return () => ({ data: [120, 120, 120, 255] });
        if (!spies.has(key)) spies.set(key, vi.fn());
        return spies.get(key);
      },
      set(target, key: string, value) {
        target[key] = value;
        return true;
      },
    });
    const calls = (name: string) => spies.get(name)?.mock.calls.length ?? 0;
    return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
  }

  function mountWithCanvas(props: Partial<Parameters<typeof ActivityTerrain>[0]> = {}) {
    const fake = fakeContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fake.ctx);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(288);
    const view = render(() => <ActivityTerrain {...base} {...props} />);
    return { ...fake, ...view };
  }

  test('paints every day on mount, at a capped pixel ratio, and stops on unmount', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    const { calls, unmount } = mountWithCanvas();
    const element = canvas() as HTMLCanvasElement;
    expect(element.width).toBe(1200);
    expect(element.height).toBe(576);
    expect(calls('fill')).toBeGreaterThanOrEqual(data.length);
    expect(calls('fillText')).toBeGreaterThan(0);
    expect(() => unmount()).not.toThrow();
    vi.unstubAllGlobals();
  });

  test('hovering a day shows it in the readout; leaving goes back to the total', () => {
    mountWithCanvas({ defaultFlat: true });
    // jsdom's canvas sits at 0,0; the grid is centred in its 600 × 288 box.
    fireEvent.pointerMove(canvas(), { clientX: 330, clientY: 155 });
    expect(readout()).toHaveTextContent(/ orders? on /);
    // A finger leaves as it lifts, so a touch keeps its day; a mouse leaving clears it.
    fireEvent.pointerLeave(canvas(), { pointerType: 'touch' });
    expect(readout()).toHaveTextContent(/ orders? on /);
    fireEvent.pointerLeave(canvas(), { pointerType: 'mouse' });
    expect(readout()).toHaveTextContent('105 orders in the last 2 weeks');
  });

  test('dragging up from flat settles on the terrain; a tap does not change the view', () => {
    const onFlatChange = vi.fn();
    mountWithCanvas({ defaultFlat: true, onFlatChange });
    const element = canvas();

    fireEvent.pointerDown(element, { pointerId: 1, clientX: 100, clientY: 200 });
    fireEvent.pointerUp(element, { pointerId: 1, clientX: 101, clientY: 201 });
    expect(onFlatChange).not.toHaveBeenCalled();

    fireEvent.pointerDown(element, { pointerId: 2, clientX: 100, clientY: 200 });
    expect(element).toHaveClass('cursor-grabbing');
    fireEvent.pointerMove(element, { pointerId: 2, clientX: 100, clientY: 190 });
    fireEvent.pointerMove(element, { pointerId: 2, clientX: 100, clientY: 40 });
    fireEvent.pointerUp(element, { pointerId: 2, clientX: 100, clientY: 40 });
    expect(element).toHaveClass('cursor-grab');
    expect(onFlatChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(screen.getByRole('button', { name: 'Terrain' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('a small drag from flat falls back to flat', () => {
    const onFlatChange = vi.fn();
    mountWithCanvas({ defaultFlat: true, onFlatChange });
    const element = canvas();
    fireEvent.pointerDown(element, { pointerId: 1, clientX: 100, clientY: 200 });
    fireEvent.pointerMove(element, { pointerId: 1, clientX: 100, clientY: 190 });
    fireEvent.pointerMove(element, { pointerId: 1, clientX: 100, clientY: 170 });
    fireEvent.pointerCancel(element, { pointerId: 1 });
    expect(onFlatChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Flat' })).toHaveAttribute('aria-pressed', 'true');
  });
});
