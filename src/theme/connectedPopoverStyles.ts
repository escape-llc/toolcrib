'use client';

import React, { type ReactElement, type ReactNode, type RefObject, cloneElement, isValidElement, useEffect, useState } from 'react';
import { type SquareCornerOption, resolveSquareCorners } from '../components/Card/Card';
import { useMutationObserver } from '../observer/useMutationObserver';

/** @barrelExport */
export type PopoverSide = 'top' | 'right' | 'bottom' | 'left';
/**
 * `'stretch'` is for a popup sized to match the trigger exactly on the
 * cross axis (e.g. `Combobox`'s listbox, `width:
 * var(--anchor-width)`, set by Base UI's Positioner) — the whole connecting edge meets
 * the trigger, not just one corner, so *both* corners on that edge square
 * off. `'center'` still squares nothing (no single connecting corner).
 * @barrelExport
 */
export type PopoverAlign = 'start' | 'center' | 'end' | 'stretch';

type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

// Which corner of the POPUP touches the trigger, and which corner of the
// TRIGGER touches the popup, for every side/align combination that has one
// well-defined connecting corner. `align: 'center'` has no single corner
// (the popup straddles the trigger's midpoint on that axis), so it's
// deliberately absent here and falls back to no squaring at all -- a
// centered menu just keeps its normal fully-rounded shape.
const POPUP_CORNER: Record<string, Corner> = {
  'bottom-start': 'top-left',
  'bottom-end': 'top-right',
  'top-start': 'bottom-left',
  'top-end': 'bottom-right',
  'right-start': 'top-left',
  'right-end': 'bottom-left',
  'left-start': 'top-right',
  'left-end': 'bottom-right',
};

const TRIGGER_CORNER: Record<string, Corner> = {
  'bottom-start': 'bottom-left',
  'bottom-end': 'bottom-right',
  'top-start': 'top-left',
  'top-end': 'top-right',
  'right-start': 'top-right',
  'right-end': 'bottom-right',
  'left-start': 'top-left',
  'left-end': 'bottom-left',
};

// align: 'stretch' -- both corners on the connecting edge, one lookup per
// side rather than per side-align pair (align is irrelevant once the
// popup spans the trigger's full cross-axis size).
const STRETCH_POPUP_CORNERS: Record<PopoverSide, [Corner, Corner]> = {
  bottom: ['top-left', 'top-right'],
  top: ['bottom-left', 'bottom-right'],
  right: ['top-left', 'bottom-left'],
  left: ['top-right', 'bottom-right'],
};

const STRETCH_TRIGGER_CORNERS: Record<PopoverSide, [Corner, Corner]> = {
  bottom: ['bottom-left', 'bottom-right'],
  top: ['top-left', 'top-right'],
  right: ['top-right', 'bottom-right'],
  left: ['top-left', 'bottom-left'],
};

// A plain `Record<Corner, keyof CSSProperties>` plus dynamic indexed
// assignment doesn't type-check here: TS can't correlate "this specific
// key" with "therefore this value type" through a dynamic lookup, so it
// falls back to the union of every CSSProperties value type, which `0`
// doesn't satisfy for most of them. A switch keeps each assignment on its
// own literal property name instead, where the value type actually is
// `string | number`.
function setRadiusCorner(style: React.CSSProperties, corner: Corner, value: 0 | string): void {
  switch (corner) {
    case 'top-left': style.borderTopLeftRadius = value; break;
    case 'top-right': style.borderTopRightRadius = value; break;
    case 'bottom-left': style.borderBottomLeftRadius = value; break;
    case 'bottom-right': style.borderBottomRightRadius = value; break;
  }
}

/** @barrelExport */
export interface CornerSquaringResult {
  /** Pass straight through to the popup's own `side`/`align` props — kept here so a caller's `side`/`align` state and its corner-squaring can't drift apart. */
  side: PopoverSide;
  align: PopoverAlign;
  /** A slight negative overlap (not just 0) reads as one continuous seam rather than two adjacent flat edges — the value every `sideOffset` in the toolkit that uses this hook shares. */
  sideOffset: number;
  /** Spread into the popup content's own `style` — always a complete four-corner `borderRadius`, with the corner facing the trigger flattened to 0 while open. */
  popupCornerStyle: React.CSSProperties;
  /** Direct style patch for a plain DOM element trigger (a `<button>`, an `<input>` a component owns directly) — only the one facing corner, `0` while open and back to `radius` while closed so it doesn't permanently truncate the trigger's own shape. */
  triggerCornerStyle: React.CSSProperties;
  /** Same information in the shared `SquareCornerOption` vocabulary, for a toolcrib-native trigger component that already understands a `squareCorners` prop (`<Button>`, `<Card>`, ...). */
  triggerSquareCorners: SquareCornerOption;
}

/**
 * A Popper-positioned popup (Popover, DropdownMenu) auto-flips to
 * the opposite side on collision by default (`avoidCollisions`, on unless
 * a caller explicitly disables it) — e.g. a `side="bottom"` popup near the
 * bottom of the viewport actually renders above its trigger instead.
 * The popup reflects whichever side it actually chose via a `data-side`
 * attribute on the Content element itself, but has no callback for when
 * that changes, so a `MutationObserver` on the attribute is the only way
 * to learn about a flip. Every caller of `computeCornerSquaring` needs the
 * *actual* side, not the merely-requested one — squaring the corner for
 * "bottom" while the popup silently flipped to "top" squares the wrong edge
 * entirely, reported directly via a real screenshot of exactly that.
 * Falls back to `requestedSide` before the content has mounted/measured
 * (or while closed), so a caller can use the return value unconditionally
 * without an extra null check.
 */
export function useActualPopoverSide(
  contentRef: RefObject<HTMLElement | null>,
  requestedSide: PopoverSide,
  isOpen: boolean
): PopoverSide {
  const [actualSide, setActualSide] = useState<PopoverSide>(requestedSide);

  // Adjusted during render, not via a useEffect, for the "closed" case --
  // resets actualSide back to whatever's currently requested whenever
  // isOpen/requestedSide change while closed, avoiding an extra
  // render-then-effect-then-rerender cascade for what's really just a
  // "sync state to a prop" concern. The *open* case below still
  // genuinely needs an effect (subscribing to the popup's own data-side
  // attribute via MutationObserver, a real external system) -- its own
  // setActualSide calls all happen inside that subscription's callback
  // (readSide, invoked from a MutationObserver/rAF callback), not
  // synchronously in the effect body, which is the sanctioned "call
  // setState in a callback when external state changes" shape.
  const closedResyncKey = `${isOpen}|${requestedSide}`;
  const [prevClosedResyncKey, setPrevClosedResyncKey] = useState(closedResyncKey);
  if (closedResyncKey !== prevClosedResyncKey) {
    setPrevClosedResyncKey(closedResyncKey);
    if (!isOpen) setActualSide(requestedSide);
  }

  // Reads whatever `data-side` value already exists the moment the ref
  // actually attaches -- `useMutationObserver` below only ever reports
  // FUTURE attribute changes, not a value already present at attach
  // time, so this initial read is still needed alongside it. Same
  // bounded requestAnimationFrame retry as before (and the same one
  // `useMutationObserver`'s own internal setup uses): the popup is
  // Presence-mounted, which can land one render tick after `isOpen`
  // flips true, so `contentRef.current` isn't guaranteed to be populated
  // yet on this effect's first run (confirmed directly: it was reliably
  // still null here, silently no-op'ing the whole hook, before this
  // retry existed).
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    let rafId: number | undefined;
    let attempts = 0;
    const MAX_ATTACH_RETRY_FRAMES = 10;

    const tryRead = () => {
      if (cancelled) return;
      const node = contentRef.current;
      if (!node) {
        if (attempts++ < MAX_ATTACH_RETRY_FRAMES) rafId = requestAnimationFrame(tryRead);
        return;
      }
      // `data-side` isn't guaranteed to land on the ref'd node itself --
      // The actual Popper positioning wrapper carrying it can be a
      // different element than whichever one a caller's own `ref`
      // forwards to. Checking both self and descendant covers this
      // regardless of exactly which node in Content's own internal
      // structure ends up owning the attribute.
      const target = node.hasAttribute('data-side') ? node : node.querySelector('[data-side]');
      const attr = target?.getAttribute('data-side');
      if (attr === 'top' || attr === 'right' || attr === 'bottom' || attr === 'left') {
        setActualSide(attr);
      }
    };
    tryRead();

    return () => {
      cancelled = true;
      if (rafId !== undefined) cancelAnimationFrame(rafId);
    };
  }, [contentRef, isOpen]);

  // Issue #515: routed through the centralized MutationObserver
  // (observerManager/useMutationObserver) rather than this hook creating
  // its own dedicated MutationObserver instance, the one real pre-
  // existing ad hoc case that ticket found and closed. `event.target` is
  // already the exact node whose `data-side` attribute changed (the
  // manager's own `attributeFilter: ['data-side']` guarantees that), so
  // no `querySelector` fallback is needed here the way the initial-read
  // effect above still needs one -- unlike an initial read, a mutation
  // record always tells you precisely which node changed.
  useMutationObserver(
    contentRef,
    { attributes: true, attributeFilter: ['data-side'], subtree: true },
    event => {
      const target = event.target as Element;
      const attr = target.getAttribute?.('data-side');
      if (attr === 'top' || attr === 'right' || attr === 'bottom' || attr === 'left') {
        setActualSide(attr);
      }
    },
    { enabled: isOpen }
  );

  return actualSide;
}

/**
 * The one place "the look" — a popup that reads as directly attached to
 * its trigger rather than a floating chip — gets computed, for any
 * Popper-based trigger+popup pair (`Popup`, `Combobox`, `DropdownMenu`
 * all call this). Pure function: feed it where the popup is anchored, get
 * back everything needed to wire both sides up. `isOpen` only gates the
 * *trigger's* squared corner (the trigger is always mounted, open or
 * closed, and should only look "attached" while actually attached) — the
 * popup content itself is conditionally mounted already, so its
 * own corner style doesn't need the same gate.
 */
export function computeCornerSquaring(
  side: PopoverSide,
  align: PopoverAlign,
  isOpen: boolean,
  radius: string = 'var(--ai-radius-lg)'
): CornerSquaringResult {
  const popupCorners: Corner[] = align === 'stretch' ? STRETCH_POPUP_CORNERS[side] : [POPUP_CORNER[`${side}-${align}`]].filter((c): c is Corner => Boolean(c));
  const triggerCorners: Corner[] = align === 'stretch' ? STRETCH_TRIGGER_CORNERS[side] : [TRIGGER_CORNER[`${side}-${align}`]].filter((c): c is Corner => Boolean(c));

  const popupCornerStyle: React.CSSProperties = {
    borderTopLeftRadius: radius,
    borderTopRightRadius: radius,
    borderBottomLeftRadius: radius,
    borderBottomRightRadius: radius,
  };
  for (const corner of popupCorners) {
    setRadiusCorner(popupCornerStyle, corner, 0);
  }

  const triggerCornerStyle: React.CSSProperties = {};
  for (const corner of triggerCorners) {
    // `radius`, not the CSS keyword 'inherit' — 'inherit' pulls a
    // non-inherited property like border-radius from the PARENT element's
    // computed value, not "this trigger's own normal radius" (there's no
    // stylesheet rule to fall back to here; the trigger's own base radius
    // is itself just another inline style value set by the caller, same as
    // this one). Reported directly: a plain-DOM-element trigger (Combobox's
    // own wrapper div, which spreads this directly rather than going
    // through renderTriggerWithCornerSquaring's squareCorners-prop path)
    // showed its connecting corners already flattened even while CLOSED,
    // because its parent's own radius happened to be 0 — confirmed via the
    // element's raw inline style attribute, not just the computed value.
    setRadiusCorner(triggerCornerStyle, corner, isOpen ? 0 : radius);
  }

  return {
    side,
    align,
    sideOffset: -1,
    popupCornerStyle,
    triggerCornerStyle,
    triggerSquareCorners: triggerCorners.length && isOpen ? triggerCorners : 'none',
  };
}

// Expands any SquareCornerOption to the literal corners it names -- a
// small, deliberate parallel to Card.tsx's own resolveSquareCorners
// (which does the same case analysis but returns CSS properties instead
// of corner names). Kept separate rather than refactored into one shared
// function: resolveSquareCorners is exercised by every existing
// squareCorners-aware component's tests already, and this file's own
// need (uniting two *sources* of squaring into one corner set, not just
// resolving one value to CSS) is a different enough shape that sharing
// the implementation would mean threading an output-format flag through
// otherwise-stable, already-shipped code for a small win.
function expandToCorners(option?: SquareCornerOption): Corner[] {
  if (!option || option === 'none' || option === 'auto') return [];
  if (option === 'all') return ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
  if (option === 'top') return ['top-left', 'top-right'];
  if (option === 'bottom') return ['bottom-left', 'bottom-right'];
  if (option === 'left') return ['top-left', 'bottom-left'];
  if (option === 'right') return ['top-right', 'bottom-right'];
  if (Array.isArray(option)) return option;
  return [];
}

/**
 * Unions two independent sources of corner-squaring into one
 * `SquareCornerOption` — needed because a trigger can legitimately need
 * squaring for two unrelated reasons at once: "attached to its open
 * popup panel" (this file's own `computeCornerSquaring`) and "a member
 * of a `<UIGroup>`" (`UIGroupContext`). Neither should silently discard
 * the other — found for real, not theoretically: `Popup`'s own trigger
 * clone always sets an explicit `squareCorners` (even `'none'` while
 * closed), which is never `undefined`, so a plain `??` fallback to
 * `useUIGroupSquareCorners()` at the Button level never got a chance to
 * apply — the popup-attachment squaring silently won every time,
 * regardless of the trigger's actual position in a UIGroup row.
 */
function mergeSquareCorners(a?: SquareCornerOption, b?: SquareCornerOption): SquareCornerOption {
  const corners = [...new Set([...expandToCorners(a), ...expandToCorners(b)])];
  return corners.length > 0 ? corners : 'none';
}

// Whether a `borderRadius` shorthand states more than one value. Spaces inside
// `calc()`/`var()` don't count, so function arguments are stripped first.
function isMultiValueRadius(radius: unknown): boolean {
  if (typeof radius !== 'string') return false;
  let rest = radius.trim();
  let previous: string;
  do {
    previous = rest;
    rest = rest.replace(/\([^()]*\)/g, '');
  } while (rest !== previous);
  return /[\s/]/.test(rest);
}

const CORNER_PROPERTIES = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'] as const;

// The style of an element a popup attaches to: its connecting corners are 0
// while open, and a closed popup changes no corner (#1303). A single-value
// `borderRadius` shorthand is written out as four longhands in both states, so
// that opening and closing never leaves React removing a longhand from over a
// shorthand, which would lose that corner. A multi-value shorthand can't be
// split per corner: it is kept, with the default radius on the closed
// connecting corner.
function styleWithConnectingCorners(own: Record<string, unknown>, squaring: CornerSquaringResult): Record<string, unknown> {
  const style = { ...own };
  const multiValue = isMultiValueRadius(own.borderRadius);
  if (!multiValue && own.borderRadius !== undefined) {
    delete style.borderRadius;
    for (const key of CORNER_PROPERTIES) style[key] = own[key] ?? own.borderRadius;
  }
  for (const [key, value] of Object.entries(squaring.triggerCornerStyle)) {
    if (value === 0) style[key] = 0;
    else if (multiValue) style[key] = own[key] === 0 ? 0 : value;
  }
  return style;
}

/**
 * Applies a `CornerSquaringResult`'s trigger-side corner to an arbitrary
 * `trigger` element: a toolcrib-native component (anything not a bare
 * `"div"`/`"button"`/etc. string element type) gets `squareCorners` cloned
 * in as a typed prop it already understands; a plain DOM element gets a
 * direct `style` patch instead, since it has no such prop to consult (only
 * an open popup changes its corners; closed, it keeps its own). Same
 * dispatch `Popup` already used, extracted so `DropdownMenu` doesn't have
 * to duplicate it to get the same trigger-squaring `Popup` has.
 *
 * `uiGroupSquareCorners` — the caller's own `useUIGroupSquareCorners()`
 * result, if any — is merged in rather than overridden by this function's
 * own popup-attachment squaring; see `mergeSquareCorners`'s own comment
 * for why that distinction matters. Optional and defaults to `undefined`
 * (no UIGroup involved) so existing callers that haven't been updated
 * still compile and behave exactly as before.
 */
export function renderTriggerWithCornerSquaring(
  trigger: ReactNode,
  squaring: CornerSquaringResult,
  uiGroupSquareCorners?: SquareCornerOption
): ReactNode {
  if (!isValidElement(trigger)) return trigger;
  const element = trigger as ReactElement<any>;
  const isToolcribComponent = typeof element.type !== 'string';
  return isToolcribComponent
    ? cloneElement(element, { squareCorners: mergeSquareCorners(squaring.triggerSquareCorners, uiGroupSquareCorners) })
    : cloneElement(element, {
        style: {
          ...styleWithConnectingCorners((element.props as any).style ?? {}, squaring),
          ...resolveSquareCorners(uiGroupSquareCorners),
          transition: 'border-radius var(--ai-duration-fast) var(--ai-easing)',
        },
      });
}

/**
 * Applies a `CornerSquaringResult`'s trigger-side corner to a `Popup`
 * `anchor` element (issue #502) -- deliberately always the plain-DOM-
 * element style-patch branch, never `renderTriggerWithCornerSquaring`'s
 * `isToolcribComponent` dispatch. That dispatch decides "toolcrib
 * component with a real `squareCorners` prop" purely from `typeof
 * element.type !== 'string'` -- true for ANY non-DOM-string element type,
 * which includes a third-party headless component (react-aria-components'
 * `Group`, the real anchor DatePicker passes) that has no `squareCorners`
 * prop at all. Confirmed directly (not assumed) that this would misfire:
 * `Group` doesn't understand `squareCorners`, so cloning it in would just
 * add an unrecognized prop with zero visual effect, silently dropping the
 * corner-squaring anchor mode exists to provide. Confirmed separately
 * (reading react-aria-components' own `Group`/`useRenderProps` source)
 * that a plain `style` clone DOES work correctly here -- `Group` reads
 * `style` straight from its own props and applies it to the real
 * underlying `<div>` with no interference, the same as any plain DOM
 * element.
 *
 * This is why `PopupProps.anchor`'s own doc comment documents `anchor` as
 * required to be a plain-DOM/style-forwarding element, never a real
 * toolcrib component -- confirmed directly (not just reasoned about) that
 * a toolcrib component wouldn't work here either, just differently than
 * `Group` would have: every toolcrib component strips `style`/
 * `className` outright (`StyleFree<...>`, `ai-docs/CORE.md`'s own "no
 * component accepts style/className" rule), so a `style` clone onto one
 * would be silently a complete no-op, not even landing as an unrecognized
 * prop the way it would on `Group`. Supporting a toolcrib-component
 * anchor for real would need the `isToolcribComponent` dispatch back --
 * deliberately not built here, since the only real consumer (DatePicker's
 * `Group`) never needs it and a heuristic dispatch is exactly the kind of
 * unverified-until-it-breaks code this function's own existence was
 * written to avoid repeating.
 */
export function renderAnchorWithCornerSquaring(anchor: ReactNode, squaring: CornerSquaringResult): ReactNode {
  if (!isValidElement(anchor)) return anchor;
  const element = anchor as ReactElement<any>;
  // Closed, the anchor keeps its own corners, including one a field's
  // `<UIGroup>` or `squareCorners` shape has already squared.
  return cloneElement(element, {
    style: {
      ...styleWithConnectingCorners((element.props as any).style ?? {}, squaring),
      transition: 'border-radius var(--ai-duration-fast) var(--ai-easing)',
    },
  });
}
