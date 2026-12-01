// Copyright (c) Meta Platforms, Inc. and affiliates.

/**
 * @file marks/band.test.tsx
 * @input Uses vitest, @testing-library/react, Theme, Chart, band and line marks
 * @output Tests for a band that names its line: exact paint per theme and mode,
 *         identity per render, the standalone fallback with its warning, and
 *         the surfaces the link leaves unchanged
 * @position Colocated test for marks/band.tsx
 */

import {type ReactNode} from 'react';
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
import {render, act, within, screen} from '@testing-library/react';
import {Theme, defineTheme} from '@astryxdesign/core';
import {Chart} from '../Chart';
import {deriveLegendItems} from '../legend';
import {deriveTooltipSeriesValues} from '../tooltip';
import {band, type BandOptions} from './band';
import {bar} from './bar';
import {line} from './line';
import {area} from './area';
import {dotGL} from './dotGL';
import type {SeriesDef} from '../types';

// The oracle: each palette token gets a distinct literal per mode in a test
// theme, so an expected paint is the literal the theme assigns to that token.
// Slot order is the categorical token order: blue, orange, purple.
const PALETTE_THEME = defineTheme({
  name: 'band-link-test',
  tokens: {
    '--color-data-categorical-blue': 'light-dark(#101001, #202001)',
    '--color-data-categorical-orange': 'light-dark(#101002, #202002)',
    '--color-data-categorical-purple': 'light-dark(#101003, #202003)',
  },
});
const LIGHT = ['#101001', '#101002', '#101003'];
const DARK = ['#202001', '#202002', '#202003'];

const OTHER_THEME = defineTheme({
  name: 'band-link-test-other',
  tokens: {
    '--color-data-categorical-blue': 'light-dark(#303001, #404001)',
  },
});

/** The documented fallback series color of a standalone band. */
const FALLBACK = 'var(--color-accent)';

const DATA = [
  {m: 'A', a: 4, b: 3, hi: 6, lo: 2, hi2: 7, lo2: 1},
  {m: 'B', a: 7, b: 5, hi: 9, lo: 5, hi2: 10, lo2: 4},
  {m: 'C', a: 2, b: 6, hi: 4, lo: 1, hi2: 5, lo2: 0},
];

let resizeCallback: ResizeObserverCallback | undefined;
let warn: MockInstance<typeof console.warn>;

// jsdom has no WebGL and no SVG geometry API. A null context and a null CTM
// let a WebGL owner mount and draw nothing.
const canvasProto = HTMLCanvasElement.prototype;
const svgProto = SVGElement.prototype as unknown as {
  getScreenCTM?: () => unknown;
};
let originalGetContext: typeof canvasProto.getContext;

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
  originalGetContext = canvasProto.getContext;
  canvasProto.getContext = (() =>
    null) as unknown as typeof canvasProto.getContext;
  svgProto.getScreenCTM = () => null;
});

afterEach(() => {
  canvasProto.getContext = originalGetContext;
  delete svgProto.getScreenCTM;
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

function chart(
  series: SeriesDef[],
  {
    mode = 'light',
    theme = PALETTE_THEME,
    extra,
  }: {
    mode?: 'light' | 'dark';
    theme?: typeof PALETTE_THEME;
    extra?: Partial<React.ComponentProps<typeof Chart>>;
  } = {},
): ReactNode {
  return (
    <Theme theme={theme} mode={mode}>
      <Chart data={DATA} xKey="m" series={series} {...extra} />
    </Theme>
  );
}

function renderChart(...args: Parameters<typeof chart>) {
  const utils = render(chart(...args));
  reportWidth(600);
  return utils;
}

/** One group per series, in `series` order. */
function seriesGroups(container: HTMLElement): Element[] {
  return Array.from(container.querySelector('g[clip-path]')!.children);
}

function bandFill(group: Element): string | null {
  return group.querySelector('path[fill-opacity]')!.getAttribute('fill');
}

function lineStroke(group: Element): string | null {
  return group.querySelector('path[stroke]')!.getAttribute('stroke');
}

function bandWarnings(): number {
  return warn.mock.calls.filter(
    call => typeof call[0] === 'string' && call[0].startsWith('Chart: A band'),
  ).length;
}

describe('band linked to a line: paint', () => {
  it('paints with the palette color of its line', () => {
    const owner = line('a');
    const {container} = renderChart([
      owner,
      band({series: owner, upper: 'hi', lower: 'lo'}),
    ]);
    const [lineGroup, bandGroup] = seriesGroups(container);
    expect(lineStroke(lineGroup)).toBe(LIGHT[0]);
    expect(bandFill(bandGroup)).toBe(LIGHT[0]);
    expect(bandWarnings()).toBe(0);
  });

  it('paints with the explicit color of its line', () => {
    const owner = line('a', {color: '#abcdef'});
    const {container} = renderChart([
      owner,
      band({series: owner, upper: 'hi', lower: 'lo'}),
    ]);
    expect(bandFill(seriesGroups(container)[1])).toBe('#abcdef');
  });

  it('takes the dark palette color in dark mode', () => {
    const owner = line('a');
    const {container} = renderChart(
      [owner, band({series: owner, upper: 'hi', lower: 'lo'})],
      {mode: 'dark'},
    );
    expect(bandFill(seriesGroups(container)[1])).toBe(DARK[0]);
  });

  it('follows its line to a new palette slot and a new theme', () => {
    const build = (lead: boolean) => {
      const owner = line('a');
      const linked = band({series: owner, upper: 'hi', lower: 'lo'});
      return lead ? [line('b'), owner, linked] : [owner, line('b'), linked];
    };
    const {container, rerender} = renderChart(build(true));
    expect(bandFill(seriesGroups(container)[2])).toBe(LIGHT[1]);

    rerender(chart(build(false)));
    expect(bandFill(seriesGroups(container)[2])).toBe(LIGHT[0]);

    rerender(chart(build(false), {theme: OTHER_THEME}));
    expect(bandFill(seriesGroups(container)[2])).toBe('#303001');
    expect(bandWarnings()).toBe(0);
  });

  it('paints with its line when it comes before the line, and paints under it', () => {
    const owner = line('a');
    const {container} = renderChart([
      band({series: owner, upper: 'hi', lower: 'lo'}),
      owner,
    ]);
    const [bandGroup, lineGroup] = seriesGroups(container);
    expect(bandFill(bandGroup)).toBe(LIGHT[0]);
    expect(lineStroke(lineGroup)).toBe(LIGHT[0]);
  });

  it('paints the fallback color for a blank-color line, which takes no palette slot', () => {
    const owner = line('a', {color: ''});
    const {container} = renderChart([
      owner,
      band({series: owner, upper: 'hi', lower: 'lo'}),
      line('b'),
    ]);
    const [lineGroup, bandGroup, otherGroup] = seriesGroups(container);
    expect(lineStroke(lineGroup)).toBe(FALLBACK);
    expect(bandFill(bandGroup)).toBe(FALLBACK);
    expect(lineStroke(otherGroup)).toBe(LIGHT[0]);
  });

  it('gives nested bands the same color and their own opacities', () => {
    const owner = line('a');
    const {container} = renderChart([
      band({series: owner, upper: 'hi2', lower: 'lo2', opacity: 0.1}),
      band({series: owner, upper: 'hi', lower: 'lo'}),
      owner,
    ]);
    const [outer, inner] = seriesGroups(container).map(g =>
      g.querySelector('path[fill-opacity]'),
    );
    expect(outer).toHaveAttribute('fill', LIGHT[0]);
    expect(outer).toHaveAttribute('fill-opacity', '0.1');
    expect(inner).toHaveAttribute('fill', LIGHT[0]);
    expect(inner).toHaveAttribute('fill-opacity', '0.15');
  });

  it('takes no palette slot', () => {
    const owner = line('a');
    const {container} = renderChart([
      owner,
      band({series: owner, upper: 'hi', lower: 'lo'}),
      line('b'),
    ]);
    expect(lineStroke(seriesGroups(container)[2])).toBe(LIGHT[1]);
  });

  it('links by identity when two lines read the same data key', () => {
    const first = line('a');
    const second = line('a');
    const {container} = renderChart([
      first,
      second,
      band({series: second, upper: 'hi', lower: 'lo'}),
    ]);
    expect(bandFill(seriesGroups(container)[2])).toBe(LIGHT[1]);
  });
});

describe('band linked to a line: broken links', () => {
  it('paints standalone and warns once when its line was built again', () => {
    const oldOwner = line('a');
    const linked = band({series: oldOwner, upper: 'hi', lower: 'lo'});
    const {container, rerender} = renderChart([oldOwner, linked]);
    expect(bandFill(seriesGroups(container)[1])).toBe(LIGHT[0]);

    // The old line still holds its palette color from the first render.
    rerender(chart([line('b'), line('a'), linked]));
    expect(oldOwner._resolvedColor).toBe(LIGHT[0]);
    expect(bandFill(seriesGroups(container)[2])).toBe(FALLBACK);

    rerender(chart([line('b'), line('a'), linked]));
    expect(bandWarnings()).toBe(1);
  });

  it('paints standalone when its line is removed from the series', () => {
    const owner = line('a');
    const linked = band({series: owner, upper: 'hi', lower: 'lo'});
    const {container, rerender} = renderChart([owner, linked]);
    rerender(chart([linked]));
    expect(owner._resolvedColor).toBe(LIGHT[0]);
    expect(bandFill(seriesGroups(container)[0])).toBe(FALLBACK);
    expect(bandWarnings()).toBe(1);
  });

  it.each([
    ['a bar with a color accessor', () => bar('a', {color: () => '#ff0000'})],
    ['a WebGL dot series', () => dotGL('a', {color: '#4f46e5'})],
    ['an area', () => area('a')],
  ])('paints standalone and warns for %s', (_name, makeOwner) => {
    const owner = makeOwner();
    const {container} = renderChart([
      owner,
      band({series: owner, upper: 'hi', lower: 'lo'}),
    ]);
    expect(bandFill(seriesGroups(container)[1])).toBe(FALLBACK);
    expect(bandWarnings()).toBe(1);
  });

  it('paints standalone and warns for a custom definition that copies the line type', () => {
    const imitation = {...line('a', {color: '#00ff00'})};
    const {container} = renderChart([
      imitation,
      band({series: imitation, upper: 'hi', lower: 'lo'}),
    ]);
    expect(lineStroke(seriesGroups(container)[0])).toBe('#00ff00');
    expect(bandFill(seriesGroups(container)[1])).toBe(FALLBACK);
    expect(bandWarnings()).toBe(1);
  });

  it('ignores a color passed beside series, also when its line is absent', () => {
    const owner = line('a', {color: '#abcdef'});
    const both = {series: owner, color: '#ff0000', upper: 'hi', lower: 'lo'};
    const {container, rerender} = renderChart([owner, band(both as never)]);
    expect(bandFill(seriesGroups(container)[1])).toBe('#abcdef');
    rerender(chart([band(both as never)]));
    expect(bandFill(seriesGroups(container)[0])).toBe(FALLBACK);
  });

  it('does not warn for a band without series', () => {
    renderChart([line('a'), band({upper: 'hi', lower: 'lo'})]);
    expect(bandWarnings()).toBe(0);
  });
});

describe('band linked to a line: render path', () => {
  it("runs the band's own render, wrapped or not, with the line's color", () => {
    const owner = line('a');
    const linked = band({series: owner, upper: 'hi', lower: 'lo'});
    const original = linked.render;
    linked.render = (resolved, ctx) => (
      <g data-testid="wrapped-band">{original(resolved, ctx)}</g>
    );
    const {container} = renderChart([owner, linked]);
    const wrapped = screen.getByTestId('wrapped-band');
    expect(wrapped.querySelector('path')).toHaveAttribute('fill', LIGHT[0]);
    expect(seriesGroups(container)[1].contains(wrapped)).toBe(true);
  });
});

describe('band without series', () => {
  it('paints its color, else the fallback color', () => {
    const {container} = renderChart([
      line('a'),
      band({upper: 'hi', lower: 'lo', color: '#123456'}),
      band({upper: 'hi2', lower: 'lo2'}),
    ]);
    const [, colored, plain] = seriesGroups(container);
    expect(bandFill(colored)).toBe('#123456');
    expect(bandFill(plain)).toBe(FALLBACK);
  });
});

describe('band linked to a line: unchanged surfaces', () => {
  function build(linked: boolean) {
    const owner = line('a', {label: 'Forecast'});
    const interval = linked
      ? band({series: owner, upper: 'hi2', lower: 'lo2'})
      : band({upper: 'hi2', lower: 'lo2', color: LIGHT[0]});
    return [interval, owner, line('b')];
  }

  function snapshot(series: SeriesDef[]) {
    const utils = renderChart(series, {extra: {legend: true}});
    const groups = seriesGroups(utils.container);
    const legend = within(
      screen.getByRole('list', {name: 'Chart legend'}),
    ).getAllByRole('listitem');
    const result = {
      paint: groups.map(g =>
        Array.from(g.querySelectorAll('path')).map(p => ({
          d: p.getAttribute('d'),
          fill: p.getAttribute('fill'),
          stroke: p.getAttribute('stroke'),
          opacity: p.getAttribute('fill-opacity'),
        })),
      ),
      legend: legend.map(item => item.textContent),
      legendItems: deriveLegendItems(series),
      tooltip: deriveTooltipSeriesValues(
        series,
        DATA[1],
        new Set(series.map(s => s._uid!)),
      ),
      tableHeaders: Array.from(utils.container.querySelectorAll('th')).map(
        th => th.textContent,
      ),
    };
    utils.unmount();
    return result;
  }

  it('keeps paint order, geometry, y-domain, legend, derived tooltip rows and table as a same-color standalone band', () => {
    const linked = snapshot(build(true));
    const standalone = snapshot(build(false));
    expect(linked).toEqual(standalone);
    expect(linked.legend).toEqual(['Forecast', 'b']);
    expect(linked.tableHeaders).not.toContain('hi2');
  });
});

// Type assertions: the TypeScript compiler checks these, not the test runner.
describe('BandOptions', () => {
  it('rejects series and color together at type-check time', () => {
    const owner = line('a');
    expectTypeOf<{
      series: SeriesDef;
      color: string;
      upper: string;
      lower: string;
    }>().not.toMatchTypeOf<BandOptions>();
    expectTypeOf<{
      series: SeriesDef;
      upper: string;
      lower: string;
    }>().toMatchTypeOf<BandOptions>();
    expectTypeOf<{
      color: string;
      upper: string;
      lower: string;
    }>().toMatchTypeOf<BandOptions>();
    // @ts-expect-error A band takes its color from series or from color, not both.
    band({series: owner, color: '#000000', upper: 'hi', lower: 'lo'});
  });
});
