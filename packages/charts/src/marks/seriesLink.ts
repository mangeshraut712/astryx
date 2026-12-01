// Copyright (c) Meta Platforms, Inc. and affiliates.

/**
 * @file marks/seriesLink.ts
 * @input A utility mark definition and the series definition it names
 * @output The owner lookup that linked utility marks share
 * @position Package-internal; Chart resolves links against each render's series
 *
 * A link holds the owner object, not a key, because series keys are not unique.
 * An owner counts only when its own factory registered it and it is in the
 * current render's series. So a custom definition that copies a `type` string,
 * or a definition from an earlier render, never supplies a value.
 */

import type {SeriesDef} from '../types';

/** The factories whose definitions can own a linked utility mark. */
export type OwnerKind = 'line' | 'bar';

const ownerKinds = new WeakMap<SeriesDef, OwnerKind>();
const owners = new WeakMap<SeriesDef, SeriesDef>();

/** Marks `def` as built by the factory of `kind`. Internal to that factory. */
export function registerOwnerKind(def: SeriesDef, kind: OwnerKind): void {
  ownerKinds.set(def, kind);
}

/** Records that `def` belongs to `owner`. Internal to the mark factories. */
export function linkToSeries(def: SeriesDef, owner: SeriesDef): void {
  owners.set(def, owner);
}

/** The result of a link lookup for one render. */
export type LinkedOwner =
  {kind: 'none'} | {kind: 'linked'; owner: SeriesDef} | {kind: 'broken'};

/**
 * Finds the owner that `def` names among `members`, the current render's
 * series. The link is broken when the owner is absent, or when the factory of
 * `kind` did not build it.
 */
export function resolveLinkedOwner(
  def: SeriesDef,
  members: ReadonlySet<SeriesDef>,
  kind: OwnerKind,
): LinkedOwner {
  const owner = owners.get(def);
  if (!owner) {
    return {kind: 'none'};
  }
  return members.has(owner) && ownerKinds.get(owner) === kind
    ? {kind: 'linked', owner}
    : {kind: 'broken'};
}
