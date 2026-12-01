// Copyright (c) Meta Platforms, Inc. and affiliates.

/**
 * @file marks/errorBar.tsx
 * @output Error bar (whisker) series — vertical high/low bounds. Bounds are
 *   absolute (so asymmetric intervals work); a point missing either bound is
 *   skipped rather than drawn down to the axis. An error bar that names a bar
 *   draws at that bar's x.
 * @position Mark factory; Chart resolves error-bar-to-bar links each render
 */

import type {SeriesDef, ResolvedPoint} from '../types';
import {xPixel} from '../utils';
import {linkToSeries, resolveLinkedOwner} from './seriesLink';

export interface ErrorBarOptions {
  /** Data key for the upper bound */
  high: string;
  /** Data key for the lower bound */
  low: string;
  /** Stroke color */
  color?: string;
  /** Stroke width */
  strokeWidth?: number;
  /** Width of the whisker caps in pixels */
  capWidth?: number;
  /**
   * The `bar()` definition these error bars belong to. Put the same object in
   * the chart's `series`. Each whisker then draws at the x of that bar's
   * point for the same row, also when bars are grouped or stacked. The bounds
   * stay `high` and `low`. If the bar is not in the chart's `series`, the
   * whiskers keep their own x (the category center on a band x axis, the
   * data x on a linear x axis), and the chart warns once in development.
   */
  series?: SeriesDef;
}

/** The points a chart paints after error bars take their bars' x. Internal to Chart. */
export interface ErrorBarLinks {
  /** The points to paint, with each linked error bar at its bar's x. */
  resolved: Map<string, ResolvedPoint[]>;
  /** True when an error bar names a definition that is absent or not a bar(). */
  hasUnlinked: boolean;
}

/**
 * Moves each linked error bar to the x of its bar's point for the same row,
 * for paint only. It finds the bar by identity in this render's `series` and
 * reads only this render's resolved points. It returns the input map when no
 * linked bar has resolved points. Internal to Chart.
 */
export function resolveErrorBarLinks(
  series: readonly SeriesDef[],
  resolved: Map<string, ResolvedPoint[]>,
): ErrorBarLinks {
  const members = new Set(series);
  let linked = resolved;
  let hasUnlinked = false;
  for (const def of series) {
    const link = resolveLinkedOwner(def, members, 'bar');
    if (link.kind === 'broken') {
      hasUnlinked = true;
    }
    if (link.kind !== 'linked') {
      continue;
    }
    const own = def._uid ? resolved.get(def._uid) : undefined;
    const ownerPoints = link.owner._uid
      ? resolved.get(link.owner._uid)
      : undefined;
    // A bar resolves no points on a linear x axis; the whiskers keep their x.
    if (!own || !ownerPoints || ownerPoints.length === 0 || !def._uid) {
      continue;
    }
    const ownerX = new Map(ownerPoints.map(p => [p.dataIndex, p.px]));
    if (linked === resolved) {
      linked = new Map(resolved);
    }
    linked.set(
      def._uid,
      own.map(p => {
        const px = ownerX.get(p.dataIndex);
        return px === undefined ? p : {...p, px};
      }),
    );
  }
  return {resolved: linked, hasUnlinked};
}

/**
 * Error bars with whisker caps. Pair with bar() or dot().
 *
 * Pass `series` with a `bar()` definition from the same chart to draw each
 * whisker on that bar, also when bars are grouped or stacked side by side.
 *
 * @example
 * ```
 * const control = bar('control', {group: 'variant'});
 * const test = bar('test', {group: 'variant'});
 * series={[
 *   control,
 *   test,
 *   errorBar({series: control, high: 'controlHi', low: 'controlLo'}),
 *   errorBar({series: test, high: 'testHi', low: 'testLo'}),
 * ]}
 * ```
 */
export function errorBar(options: ErrorBarOptions): SeriesDef {
  const {high, low} = options;
  const color = options.color ?? 'var(--color-text-primary)';
  const strokeWidth = options.strokeWidth ?? 1.5;
  const capWidth = options.capWidth ?? 8;

  const def: SeriesDef = {
    type: 'errorBar',
    key: `errorBar-${high}-${low}`,
    dataKeys: [high, low],
    layout: {},

    resolve(ctx) {
      const {data, xKey, xScale, yScale} = ctx;
      const points: ResolvedPoint[] = [];
      for (let i = 0; i < data.length; i++) {
        const d = data[i];
        // NaN for a missing bound so render() skips the whole whisker instead
        // of anchoring a cap at the axis (a misleading zero-height error bar).
        const hiVal = d[high];
        const loVal = d[low];
        const upper =
          typeof hiVal === 'number' && Number.isFinite(hiVal) ? hiVal : NaN;
        const lower =
          typeof loVal === 'number' && Number.isFinite(loVal) ? loVal : NaN;
        points.push({
          px: xPixel(d, xKey, xScale),
          py: yScale(upper),
          py0: yScale(lower),
          dataIndex: i,
        });
      }
      return points;
    },

    render(resolved) {
      // Non-finite capWidth (NaN/±Infinity) would leak into the cap x-coords;
      // treat it like a non-positive width — draw the stem, drop the caps.
      const half = Number.isFinite(capWidth) ? Math.max(0, capWidth) / 2 : 0;
      return (
        <g>
          {resolved.map(p => {
            if (
              !Number.isFinite(p.px) ||
              !Number.isFinite(p.py) ||
              !Number.isFinite(p.py0)
            ) {
              return null;
            }
            return (
              <g key={p.dataIndex}>
                {/* Vertical stem */}
                <line
                  x1={p.px}
                  x2={p.px}
                  y1={p.py}
                  y2={p.py0}
                  stroke={color}
                  strokeWidth={strokeWidth}
                />
                {/* Upper cap */}
                <line
                  x1={p.px - half}
                  x2={p.px + half}
                  y1={p.py}
                  y2={p.py}
                  stroke={color}
                  strokeWidth={strokeWidth}
                />
                {/* Lower cap */}
                <line
                  x1={p.px - half}
                  x2={p.px + half}
                  y1={p.py0}
                  y2={p.py0}
                  stroke={color}
                  strokeWidth={strokeWidth}
                />
              </g>
            );
          })}
        </g>
      );
    },
  };

  if (options.series) {
    linkToSeries(def, options.series);
  }
  return def;
}
