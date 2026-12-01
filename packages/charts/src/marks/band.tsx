// Copyright (c) Meta Platforms, Inc. and affiliates.

/**
 * @file marks/band.tsx
 * @output Band (confidence interval) series — area between upper/lower bounds.
 *   Non-numeric/NaN bounds break the area into gaps instead of collapsing to a
 *   false zero baseline. A band that names a line paints with that line's color.
 * @position Mark factory; Chart resolves band-to-line links each render
 */

import {area as d3Area, curveLinear} from 'd3-shape';
import {
  DEFAULT_SERIES_COLOR,
  type SeriesContext,
  type SeriesDef,
  type ResolvedPoint,
} from '../types';
import {seriesFill} from '../markColor';
import {xPixel} from '../utils';
import {linkToSeries, resolveLinkedOwner} from './seriesLink';

interface BandBounds {
  /** Data key of the upper bound. */
  upper: string;
  /** Data key of the lower bound. */
  lower: string;
  /** Fill opacity of the band. @default 0.15 */
  opacity?: number;
}

/**
 * Options for `band()`. Give the band either its own `color` or the `series`
 * it belongs to, not both.
 */
export type BandOptions = BandBounds &
  (
    | {
        /** Fill color of a standalone band. @default 'var(--color-accent)' */
        color?: string;
        series?: never;
      }
    | {
        /**
         * The `line()` definition this band belongs to. Put the same object in
         * the chart's `series`. The band then paints with that line's color:
         * its explicit color, else its palette color. The band takes no palette
         * slot, legend item, tooltip row or table column. If that line is not
         * in the chart's `series`, the band paints with the fallback series
         * color, and the chart warns once in development.
         */
        series: SeriesDef;
        color?: never;
      }
  );

const LINKED_COLOR = Symbol('linkedBandColor');

type LinkedBandContext = SeriesContext & {[LINKED_COLOR]?: string};

/** The render context for a linked band: the chart context plus its color. Internal to Chart. */
export function withLinkedBandColor(
  ctx: SeriesContext,
  color: string,
): SeriesContext {
  const linked: LinkedBandContext = {...ctx, [LINKED_COLOR]: color};
  return linked;
}

/** The colors of a chart's linked bands for one render. Internal to Chart. */
export interface BandLinkColors {
  /** Each linked band whose line is in this render's series, to its color. */
  colors: Map<SeriesDef, string>;
  /** True when a band names a definition that is absent or not a line(). */
  hasUnlinked: boolean;
}

/**
 * Finds each linked band's line by identity in this render's `series`. Call
 * it after palette assignment, so a line without a static color has its
 * palette color. Internal to Chart.
 */
export function resolveBandLinks(series: readonly SeriesDef[]): BandLinkColors {
  const members = new Set(series);
  const colors = new Map<SeriesDef, string>();
  let hasUnlinked = false;
  for (const def of series) {
    const link = resolveLinkedOwner(def, members, 'line');
    if (link.kind === 'linked') {
      colors.set(def, seriesFill(link.owner, link.owner.color));
    } else if (link.kind === 'broken') {
      hasUnlinked = true;
    }
  }
  return {colors, hasUnlinked};
}

/**
 * Fills the area between two bounds, such as a confidence interval.
 *
 * Pass `series` with a `line()` definition from the same chart to paint the
 * band with that line's color. The band keeps its own place in `series`, so it
 * can come before its line and paint under it.
 *
 * @example
 * ```
 * const forecast = line('forecast');
 * <Chart
 *   data={data}
 *   xKey="month"
 *   series={[
 *     band({series: forecast, upper: 'hi95', lower: 'lo95', opacity: 0.1}),
 *     band({series: forecast, upper: 'hi80', lower: 'lo80'}),
 *     forecast,
 *   ]}
 * />
 * ```
 */
export function band(options: BandOptions): SeriesDef {
  // The link wins: a band with `series` never paints `color`, also when a
  // caller bypasses the type and the link is broken.
  const standaloneColor =
    (options.series ? undefined : options.color) ?? DEFAULT_SERIES_COLOR;
  const opacity = options.opacity ?? 0.15;

  const def: SeriesDef = {
    type: 'band',
    key: `band-${options.upper}-${options.lower}`,
    dataKeys: [options.upper, options.lower],
    layout: {},

    resolve(ctx) {
      const {data, xKey, xScale, yScale} = ctx;
      const points: ResolvedPoint[] = [];
      for (let i = 0; i < data.length; i++) {
        const d = data[i];
        // NaN for missing/non-numeric bounds so render() can gap the area
        // rather than draw a spike down to the axis.
        const upperVal = d[options.upper];
        const lowerVal = d[options.lower];
        const upper =
          typeof upperVal === 'number' && Number.isFinite(upperVal)
            ? upperVal
            : NaN;
        const lower =
          typeof lowerVal === 'number' && Number.isFinite(lowerVal)
            ? lowerVal
            : NaN;
        points.push({
          px: xPixel(d, xKey, xScale),
          py: yScale(upper),
          py0: yScale(lower),
          dataIndex: i,
        });
      }
      return points;
    },

    render(resolved, ctx) {
      if (resolved.length === 0) {
        return null;
      }
      const areaGen = d3Area<ResolvedPoint>()
        .defined(
          d =>
            Number.isFinite(d.px) &&
            Number.isFinite(d.py) &&
            Number.isFinite(d.py0),
        )
        .x(d => d.px)
        .y0(d => d.py0)
        .y1(d => d.py)
        .curve(curveLinear);
      const pathD = areaGen(resolved) ?? '';
      if (!pathD) {
        return null;
      }
      const color =
        (ctx as LinkedBandContext | undefined)?.[LINKED_COLOR] ??
        standaloneColor;
      return (
        <path d={pathD} fill={color} fillOpacity={opacity} stroke="none" />
      );
    },
  };

  if (options.series) {
    linkToSeries(def, options.series);
  }
  return def;
}
