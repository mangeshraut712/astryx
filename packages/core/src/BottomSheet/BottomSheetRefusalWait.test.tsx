// Copyright (c) Meta Platforms, Inc. and affiliates.

/**
 * @file BottomSheetRefusalWait.test.tsx
 * @input Uses vitest, @testing-library/react, BottomSheet, Dialog
 * @output Unit tests for the wait at the peek: a dismissal the sheet's owner
 *   refuses, and answers in the same update with a modal dialog, rests at the
 *   peek until that dialog closes
 * @position Core testing; validates the standalone host in BottomSheet.tsx
 *   and the panel's wait (BottomSheetPanel.tsx, useSheetGestures.ts)
 *
 * SYNC: When the refused-dismissal wait in BottomSheet.tsx changes, update
 * these tests to match.
 */

import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest';
import {act, render, screen, fireEvent} from '@testing-library/react';
import {useRef, useState, type ReactNode} from 'react';
import {BottomSheet} from './BottomSheet';
import {resetBottomSheetStackForTests} from './bottomSheetStack';
import {Dialog} from '../Dialog/Dialog';
import type {DialogPurpose} from '../Dialog';

// jsdom has no layout. The sheet lays out 784 px tall with the 48 px reserve
// below the screen, so 736 px of it are visible when fully open.
const SHEET_HEIGHT = 784;
const VISIBLE_HEIGHT = 736;
// Without a peek detent the wait keeps a quarter of the visible sheet in
// view: 184 px, so the sheet waits 552 px below fully open.
const QUARTER_WAIT = VISIBLE_HEIGHT - VISIBLE_HEIGHT / 4;

interface ResizeObserverRecord {
  callback: ResizeObserverCallback;
  observed: Set<Element>;
}

let observers: ResizeObserverRecord[] = [];

class ResizeObserverMock {
  callback: ResizeObserverCallback;
  observed = new Set<Element>();

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    observers.push(this);
  }

  observe(target: Element) {
    this.observed.add(target);
  }

  unobserve(target: Element) {
    this.observed.delete(target);
  }

  disconnect() {
    this.observed.clear();
  }
}

beforeEach(() => {
  observers = [];
  resetBottomSheetStackForTests();
  vi.stubGlobal('ResizeObserver', ResizeObserverMock);
  vi.stubGlobal('innerHeight', 800);
  HTMLDialogElement.prototype.showModal = vi.fn(function (
    this: HTMLDialogElement,
  ) {
    this.setAttribute('open', '');
  });
  HTMLDialogElement.prototype.show = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  });
  if (!Element.prototype.setPointerCapture) {
    Element.prototype.setPointerCapture = vi.fn();
    Element.prototype.releasePointerCapture = vi.fn();
  }
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches: false,
      media: '',
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  );
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    }),
  );
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  window.scrollTo = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** How the owner answers the sheet's close request. */
type Answer =
  /** Refuses it and opens a Dialog in the same update. */
  | 'dialog'
  /** Refuses it and opens nothing. */
  | 'nothing'
  /** Takes it: the sheet closes. */
  | 'take'
  /** Refuses it and opens a Dialog in a later update. */
  | 'later'
  /** Refuses it and shows a native modal dialog of its own. */
  | 'native'
  /** Refuses it and opens another sheet. */
  | 'sheet';

interface DraftSheetProps {
  answer?: Answer;
  /** Where the owner renders its Dialog: in the sheet's content, or beside it. */
  dialogPlacement?: 'inside' | 'outside';
  snapPoints?: ReadonlyArray<number | string>;
  purpose?: DialogPurpose;
}

/** A sheet that edits a draft and asks before a dismissal discards it. */
function DraftSheet({
  answer = 'dialog',
  dialogPlacement = 'inside',
  snapPoints,
  purpose,
}: DraftSheetProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [isAsking, setIsAsking] = useState(false);
  const [isOtherSheetOpen, setIsOtherSheetOpen] = useState(false);
  const nativeRef = useRef<HTMLDialogElement>(null);
  const handleOpenChange = (next: boolean) => {
    if (next) {
      setIsOpen(true);
      return;
    }
    switch (answer) {
      case 'dialog':
        setIsAsking(true);
        break;
      case 'take':
        setIsOpen(false);
        break;
      case 'later':
        setTimeout(() => setIsAsking(true), 0);
        break;
      case 'native':
        nativeRef.current?.showModal();
        break;
      case 'sheet':
        setIsOtherSheetOpen(true);
        break;
      case 'nothing':
        break;
    }
  };
  const confirmation: ReactNode = (
    <Dialog
      isOpen={isAsking}
      onOpenChange={setIsAsking}
      aria-label="Discard changes?">
      <button type="button" onClick={() => setIsAsking(false)}>
        Keep editing
      </button>
      <button
        type="button"
        onClick={() => {
          setIsAsking(false);
          setIsOpen(false);
        }}>
        Discard changes
      </button>
    </Dialog>
  );
  return (
    <>
      <button type="button" onClick={() => setIsOpen(false)}>
        Close from code
      </button>
      <BottomSheet
        label="Draft"
        isOpen={isOpen}
        onOpenChange={handleOpenChange}
        snapPoints={snapPoints}
        purpose={purpose}>
        <p>Draft text</p>
        {dialogPlacement === 'inside' && confirmation}
      </BottomSheet>
      {dialogPlacement === 'outside' && confirmation}
      <BottomSheet
        label="Another sheet"
        isOpen={isOtherSheetOpen}
        onOpenChange={setIsOtherSheetOpen}>
        Another sheet
      </BottomSheet>
      <dialog ref={nativeRef} aria-label="App dialog" />
    </>
  );
}

function getSheetDialog(): HTMLDialogElement {
  const dialog = document.querySelector<HTMLDialogElement>(
    'dialog[aria-label="Draft"]',
  );
  if (dialog == null) {
    throw new Error('sheet dialog not found');
  }
  return dialog;
}

function getPanel(): HTMLElement {
  const panel = getSheetDialog().querySelector<HTMLElement>(
    '.astryx-bottom-sheet',
  );
  if (panel == null) {
    throw new Error('sheet panel not found');
  }
  return panel;
}

/** How far below its resting detent the sheet waits, px; 0 at rest. */
function waitOffset(): number {
  const match = /^-?[\d.]+px (-?[\d.]+)px$/.exec(getPanel().style.translate);
  return match == null ? 0 : Number(match[1]);
}

function scrimOpacity(): string {
  return getSheetDialog().style.getPropertyValue('--_sheet-scrim-opacity');
}

/** Lays the sheet out as the browser's resize observer would. */
function layOutSheet() {
  const panel = getPanel();
  const observer = observers.find(instance => instance.observed.has(panel));
  const entry: Partial<ResizeObserverEntry> = {
    borderBoxSize: [{blockSize: SHEET_HEIGHT, inlineSize: 400}],
  };
  act(() => {
    observer?.callback(
      [entry as ResizeObserverEntry],
      observer as unknown as ResizeObserver,
    );
  });
}

function renderDraftSheet(props: DraftSheetProps = {}) {
  const result = render(<DraftSheet {...props} />);
  layOutSheet();
  return result;
}

/** Runs the microtasks a commit leaves: the sheet reads its answer in one. */
async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
  });
}

function pressEscape() {
  fireEvent.keyDown(getSheetDialog(), {key: 'Escape'});
}

function pressScrim() {
  const dialog = getSheetDialog();
  fireEvent.pointerDown(dialog);
  fireEvent.pointerUp(dialog);
  fireEvent.click(dialog);
}

function fireTimedPointer(
  target: Element,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  {time, y}: {time: number; y: number},
) {
  const event = new Event(type, {bubbles: true, cancelable: true});
  Object.defineProperties(event, {
    button: {value: 0},
    clientY: {value: y},
    isPrimary: {value: true},
    pointerId: {value: 1},
    timeStamp: {value: time},
    pointerType: {value: 'mouse'},
  });
  fireEvent(target, event);
}

/** A quick mouse swipe on the grabber, down past the dismiss line. */
function swipeDown() {
  const handle = getPanel().querySelector<HTMLElement>('[aria-hidden="true"]');
  if (handle == null) {
    throw new Error('grab handle not found');
  }
  fireTimedPointer(handle, 'pointerdown', {time: 0, y: 0});
  fireTimedPointer(handle, 'pointermove', {time: 16, y: 200});
  fireTimedPointer(handle, 'pointermove', {time: 32, y: 500});
  fireTimedPointer(handle, 'pointerup', {time: 48, y: 500});
}

const confirmation = () =>
  screen.queryByRole('dialog', {name: 'Discard changes?'});

describe('BottomSheet: a refused dismissal answered by a dialog', () => {
  it('waits at the peek while the dialog that answers Escape is open', async () => {
    renderDraftSheet();
    pressEscape();
    await flushMicrotasks();
    expect(confirmation()).toBeInTheDocument();
    // A quarter of the fully open sheet stays in view, grabber and all.
    expect(waitOffset()).toBe(QUARTER_WAIT);
    // The page stays dimmed as it was at the detent the sheet left.
    expect(scrimOpacity()).toBe('1');
    // The dialog is the only exposed dialog: the sheet hides nothing itself.
    expect(getSheetDialog()).not.toHaveAttribute('inert');
    expect(getSheetDialog()).not.toHaveAttribute('aria-hidden');
  });

  it('waits at the peek for a scrim tap, a platform close request and a swipe', async () => {
    for (const ask of [
      pressScrim,
      () =>
        fireEvent(getSheetDialog(), new Event('cancel', {cancelable: true})),
      swipeDown,
    ]) {
      const {unmount} = renderDraftSheet();
      ask();
      await flushMicrotasks();
      expect(confirmation()).toBeInTheDocument();
      expect(waitOffset()).toBe(QUARTER_WAIT);
      expect(scrimOpacity()).toBe('1');
      unmount();
      resetBottomSheetStackForTests();
    }
  });

  it('waits the same when the owner renders the dialog beside the sheet', async () => {
    renderDraftSheet({dialogPlacement: 'outside'});
    pressEscape();
    await flushMicrotasks();
    expect(confirmation()).toBeInTheDocument();
    expect(waitOffset()).toBe(QUARTER_WAIT);
  });

  it('waits at its own peek detent when it has one', async () => {
    // A 96 px stop is a peek of the 736 px sheet: it waits 640 px down.
    renderDraftSheet({snapPoints: ['96px', '50%']});
    pressEscape();
    await flushMicrotasks();
    expect(waitOffset()).toBe(VISIBLE_HEIGHT - 96);
  });

  it('returns to the detent it left after Keep editing', async () => {
    renderDraftSheet();
    pressEscape();
    await flushMicrotasks();
    expect(waitOffset()).toBe(QUARTER_WAIT);
    fireEvent.click(screen.getByRole('button', {name: 'Keep editing'}));
    await flushMicrotasks();
    expect(confirmation()).not.toBeInTheDocument();
    expect(getSheetDialog()).toHaveAttribute('open');
    expect(waitOffset()).toBe(0);
    expect(scrimOpacity()).toBe('1');
  });

  it('leaves from the peek on Discard', async () => {
    renderDraftSheet();
    pressEscape();
    await flushMicrotasks();
    fireEvent.click(screen.getByRole('button', {name: 'Discard changes'}));
    await flushMicrotasks();
    expect(confirmation()).not.toBeInTheDocument();
    // The exit starts where the sheet waits.
    expect(getSheetDialog()).toHaveAttribute('open');
    expect(waitOffset()).toBe(QUARTER_WAIT);
    fireEvent.transitionEnd(getPanel(), {propertyName: 'transform'});
    expect(getSheetDialog()).not.toHaveAttribute('open');
    // A hidden sheet keeps no wait, so it opens again at rest.
    expect(waitOffset()).toBe(0);
  });

  it('leaves from the peek on a close from code while it waits', async () => {
    renderDraftSheet({dialogPlacement: 'outside'});
    pressEscape();
    await flushMicrotasks();
    // The owner closes the sheet; its dialog stays open for now.
    fireEvent.click(screen.getByRole('button', {name: 'Close from code'}));
    await flushMicrotasks();
    expect(confirmation()).toBeInTheDocument();
    expect(waitOffset()).toBe(QUARTER_WAIT);
    // The dialog closing later does not bring the closing sheet back up.
    fireEvent.click(screen.getByRole('button', {name: 'Keep editing'}));
    await flushMicrotasks();
    expect(waitOffset()).toBe(QUARTER_WAIT);
  });
});

describe('BottomSheet: a dismissal with no dialog in the update that answers it', () => {
  it('springs back to its detent when the owner refuses and opens nothing', async () => {
    renderDraftSheet({answer: 'nothing'});
    pressEscape();
    await flushMicrotasks();
    expect(getSheetDialog()).toHaveAttribute('open');
    expect(waitOffset()).toBe(0);
  });

  it('stays at its detent under a dialog opened in a later update', async () => {
    renderDraftSheet({answer: 'later'});
    pressEscape();
    await flushMicrotasks();
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    await flushMicrotasks();
    expect(confirmation()).toBeInTheDocument();
    expect(waitOffset()).toBe(0);
  });

  it('stays at its detent under a modal outside the dismissal stack', async () => {
    renderDraftSheet({answer: 'native'});
    pressEscape();
    await flushMicrotasks();
    expect(
      document.querySelector('dialog[aria-label="App dialog"]'),
    ).toHaveAttribute('open');
    expect(waitOffset()).toBe(0);
  });

  it('stays at its detent under another sheet opened in answer', async () => {
    renderDraftSheet({answer: 'sheet'});
    pressEscape();
    await flushMicrotasks();
    expect(
      document.querySelector('dialog[aria-label="Another sheet"]'),
    ).toHaveAttribute('open');
    expect(waitOffset()).toBe(0);
  });

  it('closes as before when the owner takes the dismissal', async () => {
    renderDraftSheet({answer: 'take'});
    pressEscape();
    await flushMicrotasks();
    expect(waitOffset()).toBe(0);
    fireEvent.transitionEnd(getPanel(), {propertyName: 'transform'});
    expect(getSheetDialog()).not.toHaveAttribute('open');
  });

  it('asks nothing for a scrim tap its purpose does not allow', async () => {
    renderDraftSheet({purpose: 'form'});
    pressScrim();
    await flushMicrotasks();
    expect(confirmation()).not.toBeInTheDocument();
    expect(waitOffset()).toBe(0);
  });
});
