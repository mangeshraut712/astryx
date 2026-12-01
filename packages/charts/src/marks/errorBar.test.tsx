// Copyright (c) Meta Platforms, Inc. and affiliates.

/**
 * @file marks/errorBar.test.tsx
 * @input Uses vitest, @testing-library/react, Chart, bar, errorBar and line marks
 * @output Tests for an error bar that names its bar: whisker x against the
 *         rendered bar geometry for grouped bars, grouped stacks and single
 *         bars; identity per render; the category-center fallback and warning
 * @position Colocated test for marks/errorBar.tsx
 */

import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
  expectTypeOf,
  type MockInstance,
} from 'vitest';
import {useEffect} from 'react';
import {render, act} from '@testing-library/react';
import {Chart} from '../Chart';
import {useChart} from '../ChartContext';
import {bar} from './bar';
import {errorBar, type ErrorBarOptions} from './errorBar';
import {line} from './line';
import type {ChartPointerEvent, ResolvedPoint, SeriesDef} from '../types';

const GROUPED = [
  {
    r: 'North',
    a: 20,
    aLo: 17,
    aHi: 23,
    b: 40,
    bLo: 36,
    bHi: 44,
    c: 62,
    cLo: 57,
    cHi: 67,
  },
  {
    r: 'South',
    a: 25,
    aLo: 22,
    aHi: 28,
    b: 45,
    bLo: 41,
    bHi: 49,
    c: 70,
    cLo: 65,
    cHi: 75,
  },
  {
    r: 'East',
    a: 18,
    aLo: 15,
    aHi: 21,
    b: 38,
    bLo: 34,
    bHi: 42,
    c: 58,
    cLo: 53,
    cHi: 63,
  },
];

// A numeric x axis: bars resolve no points on it.
const NUMERIC = [
  {t: 1, a: 20, aLo: 17, aHi: 23},
  {t: 2, a: 25, aLo: 22, aHi: 28},
  {t: 3, a: 18, aLo: 15, aHi: 21},
];

const STACKED = [
  {
    r: 'North',
    p: 20,
    q: 15,
    pqLo: 31,
    pqHi: 39,
    s: 30,
    t: 25,
    stLo: 50,
    stHi: 60,
  },
  {
    r: 'South',
    p: 22,
    q: 18,
    pqLo: 36,
    pqHi: 44,
    s: 32,
    t: 28,
    stLo: 55,
    stHi: 65,
  },
];

let resizeCallback: ResizeObserverCallback | undefined;
let warn: MockInstance<typeof console.warn>;

beforeEach(() => {
  resizeCallback = undefined;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(cb: ResizeObserverCallback) {
        resizeCallback = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  warn.mockRestore();
  vi.unstubAllGlobals();
});

function reportWidth(width: number) {
  act(() => {
    resizeCallback?.(
      [{contentRect: {width}} as unknown as ResizeObserverEntry],
      {} as ResizeObserver,
    );
  });
}

function chart(series: SeriesDef[], data: Record<string, unknown>[]) {
  return <Chart data={data} xKey="r" series={series} />;
}

function renderChart(
  series: SeriesDef[],
  data: Record<string, unknown>[] = GROUPED,
) {
  const utils = render(chart(series, data));
  reportWidth(600);
  return utils;
}

/** One group per series, in `series` order. */
function seriesGroups(container: HTMLElement): Element[] {
  return Array.from(container.querySelector('g[clip-path]')!.children);
}

/** Every x coordinate in a bar path's `d` attribute (M, H and Q commands). */
function pathXs(d: string): number[] {
  const xs: number[] = [];
  const tokens = d.match(/[MVHQZ]|-?[\d.]+/g) ?? [];
  let command = '';
  let args: number[] = [];
  const flush = () => {
    if (command === 'M' || command === 'H') {
      xs.push(args[0]);
    } else if (command === 'Q') {
      xs.push(args[0], args[2]);
    }
    args = [];
  };
  for (const token of tokens) {
    if (/[MVHQZ]/.test(token)) {
      flush();
      command = token;
    } else {
      args.push(Number(token));
    }
  }
  flush();
  return xs;
}

/**
 * The oracle: the horizontal center of each rendered bar path, the midpoint of
 * its smallest and largest x. It reads the bar's own geometry, not the error
 * bar's.
 */
function barCenters(group: Element): number[] {
  return Array.from(group.querySelectorAll('path')).map(path => {
    const xs = pathXs(path.getAttribute('d')!);
    return (Math.min(...xs) + Math.max(...xs)) / 2;
  });
}

/** The x of each whisker stem (the first line of each whisker), in row order. */
function whiskerXs(group: Element): number[] {
  return Array.from(group.querySelectorAll(':scope > g > g')).map(g =>
    Number(g.querySelector('line')!.getAttribute('x1')),
  );
}

function whiskerYs(group: Element): [number, number][] {
  return Array.from(group.querySelectorAll(':scope > g > g')).map(g => {
    const stem = g.querySelector('line')!;
    return [Number(stem.getAttribute('y1')), Number(stem.getAttribute('y2'))];
  });
}

function errorBarWarnings(): number {
  return warn.mock.calls.filter(
    call =>
      typeof call[0] === 'string' && call[0].startsWith('Chart: An error bar'),
  ).length;
}

/** The center of each category: the midpoint of its outermost bar edges. */
function categoryCenters(groups: Element[]): number[] {
  const paths = groups.map(g => Array.from(g.querySelectorAll('path')));
  return paths[0].map((_, row) => {
    const xs = paths.flatMap(p => pathXs(p[row].getAttribute('d')!));
    return (Math.min(...xs) + Math.max(...xs)) / 2;
  });
}

describe('error bar linked to a bar: position', () => {
  it('draws each whisker on its own bar in a group of three', () => {
    const a = bar('a', {group: 'g'});
    const b = bar('b', {group: 'g'});
    const c = bar('c', {group: 'g'});
    const {container} = renderChart([
      a,
      b,
      c,
      errorBar({series: a, high: 'aHi', low: 'aLo'}),
      errorBar({series: b, high: 'bHi', low: 'bLo'}),
      errorBar({series: c, high: 'cHi', low: 'cLo'}),
    ]);
    const groups = seriesGroups(container);
    for (let i = 0; i < 3; i++) {
      const centers = barCenters(groups[i]);
      const xs = whiskerXs(groups[i + 3]);
      expect(xs).toHaveLength(3);
      xs.forEach((x, row) => expect(x).toBeCloseTo(centers[row], 6));
    }
    // The three bars in a category are apart, so a whisker can tell them apart.
    const [aX, bX, cX] = [3, 4, 5].map(i => whiskerXs(groups[i])[0]);
    expect(aX).toBeLessThan(bX);
    expect(bX).toBeLessThan(cX);
    expect(errorBarWarnings()).toBe(0);
  });

  it('draws on its bar when it comes before the bar in series', () => {
    const a = bar('a', {group: 'g'});
    const b = bar('b', {group: 'g'});
    const {container} = renderChart([
      errorBar({series: b, high: 'bHi', low: 'bLo'}),
      a,
      b,
    ]);
    const groups = seriesGroups(container);
    whiskerXs(groups[0]).forEach((x, row) =>
      expect(x).toBeCloseTo(barCenters(groups[2])[row], 6),
    );
  });

  it("draws on its stack in grouped stacks, at the segment's x, which is the stack's x", () => {
    const p = bar('p', {group: 'g', stack: 'one'});
    const q = bar('q', {group: 'g', stack: 'one'});
    const s = bar('s', {group: 'g', stack: 'two'});
    const t = bar('t', {group: 'g', stack: 'two'});
    const {container} = renderChart(
      [
        p,
        q,
        s,
        t,
        errorBar({series: q, high: 'pqHi', low: 'pqLo'}),
        errorBar({series: s, high: 'stHi', low: 'stLo'}),
      ],
      STACKED,
    );
    const groups = seriesGroups(container);
    // Segments of one stack share an x.
    expect(barCenters(groups[0])).toEqual(barCenters(groups[1]));
    expect(barCenters(groups[2])).toEqual(barCenters(groups[3]));
    whiskerXs(groups[4]).forEach((x, row) =>
      expect(x).toBeCloseTo(barCenters(groups[1])[row], 6),
    );
    whiskerXs(groups[5]).forEach((x, row) =>
      expect(x).toBeCloseTo(barCenters(groups[2])[row], 6),
    );
  });

  it('keeps the explicit high and low, with no stack offset', () => {
    const p = bar('p', {group: 'g', stack: 'one'});
    const q = bar('q', {group: 'g', stack: 'one'});
    const build = (linked: boolean) => [
      p,
      q,
      errorBar({...(linked ? {series: q} : {}), high: 'pqHi', low: 'pqLo'}),
    ];
    const linked = renderChart(build(true), STACKED);
    const linkedYs = whiskerYs(seriesGroups(linked.container)[2]);
    linked.unmount();
    const plain = renderChart(build(false), STACKED);
    expect(linkedYs).toEqual(whiskerYs(seriesGroups(plain.container)[2]));
  });

  it('keeps its own color', () => {
    const a = bar('a', {color: '#123456'});
    const {container} = renderChart([
      a,
      errorBar({series: a, high: 'aHi', low: 'aLo'}),
    ]);
    const stem = seriesGroups(container)[1].querySelector('line')!;
    expect(stem).toHaveAttribute('stroke', 'var(--color-text-primary)');
  });

  it('draws on a single bar where it drew before', () => {
    const a = bar('a');
    const linked = renderChart([
      a,
      errorBar({series: a, high: 'aHi', low: 'aLo'}),
    ]);
    const groups = seriesGroups(linked.container);
    const linkedXs = whiskerXs(groups[1]);
    linkedXs.forEach((x, row) =>
      expect(x).toBeCloseTo(barCenters(groups[0])[row], 6),
    );
    linked.unmount();
    const plain = renderChart([bar('a'), errorBar({high: 'aHi', low: 'aLo'})]);
    expect(whiskerXs(seriesGroups(plain.container)[1])).toEqual(linkedXs);
  });
});

describe('error bar without series', () => {
  it('draws at the category center on grouped bars, as before', () => {
    const {container} = renderChart([
      bar('a', {group: 'g'}),
      bar('b', {group: 'g'}),
      errorBar({high: 'aHi', low: 'aLo'}),
    ]);
    const groups = seriesGroups(container);
    const centers = categoryCenters(groups.slice(0, 2));
    whiskerXs(groups[2]).forEach((x, row) =>
      expect(x).toBeCloseTo(centers[row], 6),
    );
    expect(errorBarWarnings()).toBe(0);
  });
});

describe('error bar linked to a bar: broken links', () => {
  function expectCategoryCenter(container: HTMLElement, barCount: number) {
    const groups = seriesGroups(container);
    const centers = categoryCenters(groups.slice(0, barCount));
    whiskerXs(groups[groups.length - 1]).forEach((x, row) =>
      expect(x).toBeCloseTo(centers[row], 6),
    );
  }

  it('draws at the category center and warns once when its bar was built again', () => {
    const oldA = bar('a', {group: 'g'});
    const whiskers = errorBar({series: oldA, high: 'aHi', low: 'aLo'});
    const {container, rerender} = renderChart([
      oldA,
      bar('b', {group: 'g'}),
      whiskers,
    ]);
    const groups = seriesGroups(container);
    expect(whiskerXs(groups[2])[0]).toBeCloseTo(barCenters(groups[0])[0], 6);

    rerender(
      chart(
        [bar('a', {group: 'g'}), bar('b', {group: 'g'}), whiskers],
        GROUPED,
      ),
    );
    expectCategoryCenter(container, 2);
    rerender(
      chart(
        [bar('a', {group: 'g'}), bar('b', {group: 'g'}), whiskers],
        GROUPED,
      ),
    );
    expect(errorBarWarnings()).toBe(1);
  });

  it('draws at the category center when its bar belongs to another chart', () => {
    const foreign = bar('a', {group: 'g'});
    const {container} = renderChart([
      bar('a', {group: 'g'}),
      bar('b', {group: 'g'}),
      errorBar({series: foreign, high: 'aHi', low: 'aLo'}),
    ]);
    expectCategoryCenter(container, 2);
    expect(errorBarWarnings()).toBe(1);
  });

  it.each([
    ['a line', () => line('a'), 2],
    [
      'a custom definition that copies the bar type',
      () => ({...bar('a', {group: 'g'})}),
      3,
    ],
  ])(
    'draws at the category center and warns for %s',
    (_name, makeOwner, bars) => {
      const owner = makeOwner();
      const {container} = renderChart([
        bar('b', {group: 'g'}),
        bar('c', {group: 'g'}),
        owner,
        errorBar({series: owner, high: 'aHi', low: 'aLo'}),
      ]);
      expectCategoryCenter(container, bars);
      expect(errorBarWarnings()).toBe(1);
    },
  );
});

describe('error bar on a numeric x axis', () => {
  function stemsOn(series: SeriesDef[]) {
    const utils = render(<Chart data={NUMERIC} xKey="t" series={series} />);
    reportWidth(600);
    const groups = seriesGroups(utils.container);
    const xs = whiskerXs(groups[groups.length - 1]);
    utils.unmount();
    return xs;
  }

  it('keeps its data x and does not warn when its bar resolves no points', () => {
    const plain = stemsOn([bar('a'), errorBar({high: 'aHi', low: 'aLo'})]);
    const a = bar('a');
    const linked = stemsOn([a, errorBar({series: a, high: 'aHi', low: 'aLo'})]);
    expect(plain).toHaveLength(3);
    expect(new Set(plain).size).toBe(3);
    expect(linked).toEqual(plain);
    expect(errorBarWarnings()).toBe(0);
  });

  it('keeps its data x and warns when it names a line', () => {
    const plain = stemsOn([line('a'), errorBar({high: 'aHi', low: 'aLo'})]);
    const owner = line('a');
    const unsupported = stemsOn([
      owner,
      errorBar({series: owner, high: 'aHi', low: 'aLo'}),
    ]);
    expect(unsupported).toEqual(plain);
    expect(errorBarWarnings()).toBe(1);
  });
});

describe('error bar linked to a bar: paint only', () => {
  // jsdom has no SVG geometry: an identity transform maps client x to plot x.
  const svgProto = SVGElement.prototype as unknown as {
    getScreenCTM?: () => unknown;
  };
  const svgRootProto = SVGSVGElement.prototype as unknown as {
    createSVGPoint?: () => unknown;
  };
  beforeEach(() => {
    svgProto.getScreenCTM = () => ({inverse: () => ({})});
    svgRootProto.createSVGPoint = () => {
      const point = {
        x: 0,
        y: 0,
        matrixTransform: () => ({x: point.x, y: point.y}),
      };
      return point;
    };
  });
  afterEach(() => {
    delete svgProto.getScreenCTM;
    delete svgRootProto.createSVGPoint;
  });

  function Probe({
    onResolved,
    onEvent,
  }: {
    onResolved: (resolved: Map<string, ResolvedPoint[]>) => void;
    onEvent: (event: ChartPointerEvent) => void;
  }) {
    const chartContext = useChart();
    onResolved(chartContext.resolved);
    // Subscribes to the chart's pointer stream, an external event source.
    useEffect(() => chartContext.onPointer(onEvent), [chartContext, onEvent]);
    return null;
  }

  /** Hovers at bar b's center with the error bar listed first, before its bar. */
  function hoverAtBarB(linked: boolean) {
    const a = bar('a', {group: 'g'});
    const b = bar('b', {group: 'g'});
    const series = [
      errorBar({...(linked ? {series: b} : {}), high: 'bHi', low: 'bLo'}),
      a,
      b,
    ];
    const events: ChartPointerEvent[] = [];
    let resolved = new Map<string, ResolvedPoint[]>();
    const utils = render(
      <Chart
        data={GROUPED}
        xKey="r"
        series={series}
        interactions={
          <Probe
            onResolved={value => {
              resolved = value;
            }}
            onEvent={event => events.push(event)}
          />
        }
      />,
    );
    reportWidth(600);
    const groups = seriesGroups(utils.container);
    const target = barCenters(groups[2])[0];
    const layer = utils.container.querySelector(
      'svg > g > rect[fill="transparent"]',
    )!;
    act(() => {
      layer.dispatchEvent(
        new MouseEvent('pointermove', {
          bubbles: true,
          clientX: target,
          clientY: 10,
        }),
      );
    });
    const painted = whiskerXs(groups[0]);
    utils.unmount();
    return {target, event: events.at(-1), resolved, painted};
  }

  it('moves the painted whisker but not the pointer stream or the chart context', () => {
    const plain = hoverAtBarB(false);
    const linked = hoverAtBarB(true);
    // Paint follows the link.
    expect(linked.painted[0]).toBeCloseTo(linked.target, 6);
    expect(plain.painted[0]).not.toBeCloseTo(plain.target, 1);
    // The pointer event and the context are the same with and without it.
    expect(plain.event).toBeDefined();
    expect(plain.event!.nearest!.seriesKey).toBe('2:b');
    expect(linked.event).toEqual(plain.event);
    expect(linked.resolved).toEqual(plain.resolved);
  });
});

// Type assertions: the TypeScript compiler checks these, not the test runner.
describe('ErrorBarOptions', () => {
  it('takes a series definition, not a data key', () => {
    expectTypeOf<{
      series: string;
      high: string;
      low: string;
    }>().not.toMatchTypeOf<ErrorBarOptions>();
    expectTypeOf<{
      series: SeriesDef;
      high: string;
      low: string;
      color: string;
    }>().toMatchTypeOf<ErrorBarOptions>();
    // @ts-expect-error An error bar names its bar by definition, not by key.
    errorBar({series: 'a', high: 'aHi', low: 'aLo'});
  });
});
