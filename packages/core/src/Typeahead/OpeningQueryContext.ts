// Copyright (c) Meta Platforms, Inc. and affiliates.

'use client';

/**
 * @file OpeningQueryContext.ts
 * @input Uses createSharedContext
 * @output Exports OpeningQueryContext and OpeningQuery (internal; not
 *   re-exported)
 * @position Internal to Core: provided by a Core owner that opens a value
 *   editor on text (PowerSearch), read once at mount by BaseTypeahead,
 *   Typeahead, and Tokenizer
 *
 * The opening query: the text a field's input holds when it mounts, searched
 * as typed text. No caller prop or handle method reaches it. Tokenizer also
 * starts its sheet's first open with it, and `sheet` opens that sheet as the
 * Tokenizer mounts.
 */

import type {RefObject} from 'react';
import {createSharedContext} from '../utils/sharedContext';

export interface OpeningQuery {
  /** The text the input, or Tokenizer's sheet search, opens with. */
  query: string;
  /**
   * Tokenizer only: open the sheet as the Tokenizer mounts. That Tokenizer
   * renders no trigger and no field. The owner unmounts it from `onClose`.
   */
  sheet?: {
    /** Called once the sheet has closed and its exit has completed. */
    onClose: () => void;
    /** The element that takes focus after the sheet closes. */
    finalFocusRef: RefObject<HTMLElement | null>;
  };
}

export const OpeningQueryContext = createSharedContext<OpeningQuery | null>(
  'OpeningQueryContext',
  1,
  null,
);
OpeningQueryContext.displayName = 'OpeningQueryContext';
