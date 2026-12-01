// Copyright (c) Meta Platforms, Inc. and affiliates.

'use client';

/**
 * @file valueOnlyMatchLoader.ts
 * @input valueOnlyMatches, imported on first intent
 * @output loadValueOnlyMatches, getLoadedValueOnlyMatches, hasValueOnlyOptIn,
 *   findDisallowedOptIns, ValueOnlyPending
 * @position Internal to PowerSearch: the eager wiring of value-only matches.
 *   Their code loads when a person first shows intent on a field whose config
 *   opts an operator in, so a page that opts none in never loads it.
 */

import type {InternalConfig} from './useInternalConfig';
import type * as ValueOnlyMatches from './valueOnlyMatches';

export type ValueOnlyMatchModule = typeof ValueOnlyMatches;

/** A query still waiting on the module or on its sources. */
export interface ValueOnlyPending {
  query: {cancel(): void} | null;
  loading: object | null;
}

let loadedModule: ValueOnlyMatchModule | null = null;
let loading: Promise<ValueOnlyMatchModule> | null = null;

/** Loads the module once. A failed load is tried again at the next intent. */
export async function loadValueOnlyMatches(): Promise<ValueOnlyMatchModule> {
  loading ??= import('./valueOnlyMatches').then(
    module => {
      loadedModule = module;
      return module;
    },
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}

export function getLoadedValueOnlyMatches(): ValueOnlyMatchModule | null {
  return loadedModule;
}

/** Whether a field that allows value matches has an operator that opts in. */
export function hasValueOnlyOptIn(config: InternalConfig): boolean {
  return config
    .getVisibleFields()
    .some(
      field =>
        field.isValueMatchAllowed !== false &&
        field.operators.some(operator => operator.isValueOnlyMatchAllowed),
    );
}

/** The opted-in operators a field may not use: its value matches are off. */
export function findDisallowedOptIns(
  config: InternalConfig,
): ReadonlyArray<{field: string; operator: string}> {
  return config
    .getVisibleFields()
    .flatMap(field =>
      field.isValueMatchAllowed === false
        ? field.operators
            .filter(operator => operator.isValueOnlyMatchAllowed === true)
            .map(operator => ({field: field.key, operator: operator.key}))
        : [],
    );
}

/** Forgets the loaded module, so a test can start before the load. */
export function resetValueOnlyMatchesForTests(): void {
  loadedModule = null;
  loading = null;
}
