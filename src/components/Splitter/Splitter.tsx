'use client';

import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, type ReactNode, type ReactElement, isValidElement, cloneElement } from 'react';
import { Z_INDEX } from '../../theme/zIndex';
import { aiBus } from '../../eventBus/eventBus';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { useAIEvent } from '../../eventBus/useAIEvent';
import { LayoutDomainProvider, useCornerSquaring } from './LayoutDomainContext';
import { useStableId } from '../shared/useStableId';
import { useLocaleStrings } from '../Locale/LocaleContext';
import { injectGlobalStyle } from '../../theme/injectGlobalStyle';
import { useTargetDocument } from '../../theme/targetDocumentContext';
import { useNonce } from '../../theme/nonceContext';

const CORNER_SQUARING_STYLE_ID = 'toolcrib-corner-squaring';

// The gutter/handle's own fixed cross-axis size (both orientations use the
// same constant -- see its flex-basis below). Named here, not just inlined
// at each of its two use sites, because a real bug (reported directly,
// from a real screenshot) traced back to exactly this number needing to
// be known in TWO places that used to disagree: the two panels' own
// flex-basis percentages (below) summed to exactly 100% of the
// container's height, leaving no room at all for this handle's own fixed
// pixel footprint once laid out alongside them. Since the first panel has
// flex-shrink:0 (`flex: 0 0 ...`) and only the second has flex-shrink:1
// (`flex: 1 1 ...`), a flexbox container that's asked for more total
// space than it has always resolves that shortfall entirely out of the
// one item allowed to shrink -- so the SECOND panel silently lost this
// handle's ENTIRE width on every single render, at every split ratio, not
// just an edge case. Imperceptible at a typical panel size (a 787px-tall
// panel losing 10px isn't visible), but catastrophic for anything sized
// deliberately close to its own real content height -- confirmed directly
// via a real Playwright measurement (demo/App.tsx's event-log collapse
// button): a panel computed to exactly match its toolbar's real 28px
// height rendered at 18px instead, clipping it, for precisely this
// reason. Splitting the handle's footprint evenly between both panels
// (below) is the standard fix for a fixed-size gutter between two
// percentage-sized flex items -- both panels now correctly land at their
// stated percentage of the REAL available space, not of a total that was
// never actually all theirs to share.
//
// Exported (not module-private) because splitting the handle's footprint
// evenly between the two panels only makes each panel's *reported*
// percentage internally consistent with the others -- it does NOT make a
// panel's real rendered pixel height equal `split% * containerHeight`
// exactly, since half the handle's own size is still subtracted from
// whichever panel a consumer is sizing. A consumer computing a split
// percentage to fit a panel to a *specific measured pixel height* (e.g.
// "collapse this panel to exactly its own toolbar's real height", demo/
// App.tsx's own event-log collapse button) needs to add this same
// half-handle offset back in before converting a target pixel height to a
// percentage, or their own real result will fall short by exactly this
// amount -- confirmed directly (not assumed) via the Playwright
// measurement that found this whole bug in the first place.
//
// A SECOND, independent bug was found live on that same demo button after
// this fix had already shipped (reported directly, from a real screenshot,
// at a real deployed URL -- not local dev) -- worth recording here since
// it's the other half of the same "collapse to fit a real element" recipe,
// and just as easy to get wrong the same way this file's own bug was.
// demo/App.tsx measured the *inner* <Toolbar>'s own content box (28px) as
// its pixel target, not the *outer* <Card.Header> that actually wraps it
// -- Card.Header's own `paddingMode` padding (8px top + 8px bottom) was
// never included, so the real box that needed to fit (45px) was 17px
// taller than what got measured. The panel landed exactly on its own
// (wrong) 28px target, correctly by its own math, and still clipped --
// visually indistinguishable from this file's own handle-overlap bug
// (both show as "the toolbar row gets cut off, consistently, regardless
// of window size"), but a different root cause needing a different fix:
// there, the SOURCE (Splitter) wasn't reserving space it should have;
// here, the CONSUMER was measuring the wrong DOM node -- an inner child
// instead of the actual bordered/padded box whose real rendered size is
// what needs to fit. The general lesson for anyone doing this kind of
// pixel-exact "collapse to fit X" computation: measure the outermost
// element whose full rendered box (including its own padding/border) is
// what actually needs to fit inside the target space, never an inner
// child that only covers its unpadded content -- and verify with a real
// `getBoundingClientRect()`/`getComputedStyle()` measurement, not by
// eyeballing which `<div>` "looks about right" to wrap in a ref.
/** @barrelExport */
export const SPLITTER_HANDLE_SIZE_REM = 0.625;
const HALF_HANDLE_SIZE_REM = SPLITTER_HANDLE_SIZE_REM / 2;

/**
 * Automatic corner-squaring for the two panels this Splitter renders,
 * expressed as attribute-selector CSS rather than the JS-computed inline
 * style `useCornerSquaring` (`LayoutDomainContext.tsx`) returns for
 * components that call it. Both exist because they cover different cases:
 * `useCornerSquaring` only reaches a component that explicitly calls the
 * hook (`Card`, `Content`, and — one level deep only — a plain DOM element
 * child of `Splitter.Panel` via its own `cloneElement` forwarding). It
 * does NOT reach a plain child passed directly to `<Splitter>` without
 * `<Splitter.Panel>` at all, a non-toolcrib React component child (opted
 * out of deliberately, see `Splitter.Panel`'s own comment), or anything
 * nested two or more levels deep — this CSS is the catch-all for exactly
 * those cases, keyed off the `data-ai-layout-orientation`/
 * `data-ai-layout-slot`/`data-ai-layout-auto` attributes rendered below
 * and on `Card`/`Content`. Used to live only in the demo app's own
 * index.css, which happened to cover the demo's own markup but left any
 * other consumer's plain/non-hook-calling children with square-less
 * corners butting up against the splitter handle.
 */
function injectCornerSquaringStyles(targetDocument?: Document, nonce?: string): void {
  injectGlobalStyle(
    CORNER_SQUARING_STYLE_ID,
    `
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="first"] [data-ai-layout-auto="true"],
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="first"] > :last-child,
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="first"] > :last-child > :last-child {
      border-bottom-left-radius: 0px !important;
      border-bottom-right-radius: 0px !important;
    }
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="second"] [data-ai-layout-auto="true"],
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="second"] > :first-child,
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="second"] > :first-child > :first-child {
      border-top-left-radius: 0px !important;
      border-top-right-radius: 0px !important;
    }
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="first"] [data-ai-layout-auto="true"],
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="first"] > :last-child,
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="first"] > :last-child > :last-child {
      border-top-right-radius: 0px !important;
      border-bottom-right-radius: 0px !important;
    }
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="second"] [data-ai-layout-auto="true"],
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="second"] > :first-child,
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="second"] > :first-child > :first-child {
      border-top-left-radius: 0px !important;
      border-bottom-left-radius: 0px !important;
    }
    `,
    targetDocument,
    nonce
  );
}

export type SplitterOrientation = 'horizontal' | 'vertical';

/**
 * Props for the `<Splitter>` resizable panel layout.
 *
 * Requires exactly 2 children (typically `<Splitter.Panel>` components).
 * Automatically creates a layout domain for corner-squaring adjacent children.
 */
export interface SplitterProps extends DataAttributes {
  /** Unique domain identifier for layout context, and the `id` a `splitter:split_changed` aiBus event must match to command this Splitter's split ratio externally. Auto-generated if omitted — pass an explicit value to target it predictably. */
  id?: string;
  /**
   * Split direction. `'vertical'` = top/bottom panels, `'horizontal'` = left/right panels.
   * @default 'vertical'
   */
  orientation?: SplitterOrientation;
  /**
   * Initial percentage allocated to the first (top/left) panel.
   * @default 70
   */
  initialSplit?: number;
  /**
   * Minimum percentage size for either panel to prevent collapsing.
   * @default 15
   */
  minSize?: number;
  /** Exactly two child elements representing the two panels. */
  children: [ReactNode, ReactNode];
}

/**
 * Props for `<Splitter.Panel>` wrapper. Squares off its own corners based
 * on its position in the splitter; a toolcrib component nested inside it
 * (e.g. `<Card>`, `<Content>`) squares its own corners independently via
 * `useCornerSquaring`/the ambient layout domain — Panel no longer forwards
 * a computed `style` into component children, only into plain DOM element
 * children, which have no other way to receive it (see `Splitter.Panel`'s
 * implementation).
 */
export interface SplitterPanelProps extends DataAttributes {
  children: ReactNode;
  /**
   * Which corners to square off. `'auto'` defers to the layout domain.
   * @default undefined
   */
  squareCorners?: 'auto' | 'top' | 'bottom' | 'left' | 'right' | 'none';
}

const DEFAULT_INITIAL_SPLIT = 70;

/** Clamps a split percentage into [minSize, 100 - minSize]. ±Infinity clamps to the nearest bound; NaN must be filtered by the caller. */
const clampSplit = (value: number, minSize: number): number =>
  Math.max(minSize, Math.min(100 - minSize, value));

const SplitterRoot: React.FC<SplitterProps> = ({
  id: propId,
  orientation = 'vertical',
  initialSplit = DEFAULT_INITIAL_SPLIT,
  minSize = 15,
  children,
  ...rest
}) => {
  const targetDocument = useTargetDocument();
  const nonce = useNonce();
  useEffect(() => {
    injectCornerSquaringStyles(targetDocument, nonce);
  }, [targetDocument, nonce]);
  // useStableId (React's useId() under the hood) rather than the previous
  // Math.random()-in-a-useRef: domainId is rendered directly into
  // `data-ai-layout-domain` below, on both panel wrappers, so a value that
  // differs between the server's render and the client's first render
  // fails hydration for anyone server-rendering — see useStableId's own
  // comment for the full mechanism. Splitter is the one caller of this
  // pattern that actually renders its id, which is what made this a live
  // bug rather than a theoretical one.
  const domainId = useStableId(propId, 'splitter-domain');
  const firstPaneId = useStableId(undefined, 'splitter-pane');
  const strings = useLocaleStrings().splitter;

  // Validation: Splitter requires exactly 2 children
  const childCount = React.Children.count(children);
  if (childCount !== 2) {
    console.error(
      `[toolcrib] <Splitter> requires exactly 2 children (got ${childCount}). ` +
      `Wrap each panel's content in a <Splitter.Panel> or any single element.`
    );
  }

  const resolvedInitialSplit = clampSplit(
    Number.isNaN(initialSplit) ? DEFAULT_INITIAL_SPLIT : initialSplit,
    minSize
  );
  const [split, setSplit] = useState<number>(resolvedInitialSplit);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const latestSplitRef = useRef<number>(resolvedInitialSplit);

  const isVertical = orientation === 'vertical'; // vertical split = top/bottom panels

  // Splitter has no controlled/ref prop for `split` — a consumer button
  // ("collapse this panel", "reset the layout") drives it the same way a
  // drag, an arrow key, or the handle's own dblclick-to-reset already do:
  // over `aiBus`, matched by this Splitter's own `domainId` (already used
  // to target it for `layout:domain:created`/`layout:corners:squared`
  // above, so this reuses an id a consumer may already have on hand rather
  // than introducing a second identifier). `fromBus` mirrors Collapsible's
  // own `handleOpenChange(open, fromBus)` guard: a change that arrived
  // FROM the bus doesn't re-emit, so two Splitters (or a Splitter and an
  // external listener) commanding each other can't loop.
  // useCallback, not a plain function -- the pointer-drag effect below
  // needs a stable reference to add as a real dependency (otherwise it
  // would either capture a stale closure over minSize/domainId for the
  // lifetime of one drag, or -- if added to deps without memoizing --
  // re-run on every render, tearing down and reattaching window-level
  // pointer listeners mid-drag).
  const commitSplit = useCallback(
    (value: number, fromBus = false) => {
      // NaN carries no position: keep the current split.
      if (Number.isNaN(value)) return;
      const clamped = clampSplit(value, minSize);
      latestSplitRef.current = clamped;
      setSplit(clamped);
      if (!fromBus) {
        aiBus.emit('splitter:split_changed', { id: domainId, split: clamped });
      }
    },
    [minSize, domainId]
  );

  useAIEvent('splitter:split_changed', e => {
    if (e.id === domainId) commitSplit(e.split, true);
  });

  useEffect(() => {
    aiBus.emit('layout:domain:created', {
      domainId,
      parentId: domainId,
      orientation,
    });

    const firstSquared = isVertical
      ? { bottomLeft: true, bottomRight: true }
      : { topRight: true, bottomRight: true };

    const secondSquared = isVertical
      ? { topLeft: true, topRight: true }
      : { topLeft: true, bottomLeft: true };

    aiBus.emit('layout:corners:squared', {
      domainId,
      slot: 'first',
      orientation,
      squaredCorners: firstSquared,
    });

    aiBus.emit('layout:corners:squared', {
      domainId,
      slot: 'second',
      orientation,
      squaredCorners: secondSquared,
    });
  }, [domainId, orientation, isVertical]);

  // useLayoutEffect, not useEffect — these window-level move/up listeners
  // must be attached synchronously within the same commit as isDragging
  // becoming true, not deferred until after paint. Same bug class found
  // and fixed for Drawer's Escape-key listener this session: a fast
  // enough drag gesture's first pointermove could otherwise fire before a
  // useEffect version had attached, dropping that first tick.
  useLayoutEffect(() => {
    if (!isDragging) return;
    if (!containerRef.current) return;

    // The bare global `window` is always the window this module was first
    // loaded into — for a Splitter whose whole tree is portaled into a
    // *different* document (e.g. a live demo tile rendered inside an
    // <iframe> via ReactDOM.createPortal), that's the outer page's window,
    // not the iframe's own. Mouse/pointer events firing while dragging
    // inside the iframe are scoped to the iframe's own document and never
    // bubble out to the outer page's window at all, so listeners bound
    // there silently never run — confirmed via a real browser run: the
    // handle picked up mousedown fine (React's per-root delegation reaches
    // it correctly) but every subsequent drag move did nothing, because
    // handlePointerMove below was listening on the wrong window entirely.
    // Deriving the window from this Splitter's own rendered node (already
    // held in containerRef) is correct in both the single-document case
    // (the overwhelmingly common one — ownerDocument.defaultView is just
    // the same window) and the portaled-into-another-document case, with
    // no new prop or opt-in required either way.
    // Explicit `: Window` annotation, not left inferred -- without it, the
    // bare global `window` fallback infers `Window & typeof globalThis`,
    // and TypeScript's `'PointerEvent' in ownerWindow` narrowing (below)
    // treats that intersection type's `else` branch as unreachable
    // (`never`), unlike plain `Window`. Confirmed directly: this exact
    // annotation is the only difference between this file (which needed
    // it) and useTableColumnResize.ts's identical check (which didn't,
    // since its `ownerWindow` was already typed `Window` via an interface
    // field rather than inferred from a `?? window` expression).
    const ownerWindow: Window = containerRef.current.ownerDocument.defaultView ?? window;

    const handlePointerMove = (e: MouseEvent | PointerEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();

      let newPercentage = 50;
      if (isVertical) {
        const offset = e.clientY - rect.top;
        newPercentage = (offset / rect.height) * 100;
      } else {
        const offset = e.clientX - rect.left;
        newPercentage = (offset / rect.width) * 100;
      }

      // Degenerate container rect (0/0 etc.): keep the current split.
      if (!Number.isFinite(newPercentage)) return;
      const clamped = clampSplit(newPercentage, minSize);
      // setSplit directly, not commitSplit -- this fires on every
      // mousemove tick during a drag, and broadcasting each one over
      // aiBus would flood it. The final position still gets announced,
      // via commitSplit on pointer-up below.
      latestSplitRef.current = clamped;
      setSplit(clamped);
    };

    // Guards a real release from being committed twice if a duplicate "up"
    // dispatch ever reaches handlePointerUp below (see the listener
    // registration further down for why that's now unlikely in practice,
    // but not something to rely on unconditionally -- this costs nothing
    // and covers any input path that doesn't happen to go through it). A
    // plain local, not a useRef: this whole effect re-runs fresh for every
    // new drag (isDragging false -> true), so a new one is exactly what's
    // wanted each time, with no separate reset step to remember.
    const hasCommittedRef = { current: false };

    const handlePointerUp = () => {
      if (hasCommittedRef.current) return;
      hasCommittedRef.current = true;
      setIsDragging(false);
      commitSplit(latestSplitRef.current);
    };

    // PointerEvent alone already covers mouse, touch, and pen -- registered
    // in preference to the legacy mouse events, which are kept only as a
    // fallback for a browser with no PointerEvent support at all.
    //
    // This isn't guarding against a live bug found here: a real browser's
    // "compatibility" mousedown/mousemove/mouseup dispatch for pointer
    // input is suppressed once `onHandleDown` calls `preventDefault()` on
    // the (earlier-firing) pointerdown event, per the Pointer Events spec
    // -- confirmed directly via a real Chromium/WebKit drag on the demo's
    // own main Splitter, counting `splitter:split_changed` emissions on
    // aiBus: exactly one per release, both browsers, both before and after
    // this change. Registering only one listener set is still the more
    // correct shape regardless (this exact "register both unconditionally"
    // pattern DID double-fire for a sibling component -- DataTable's
    // column-resize handle, PR #327/issue #318 -- because its own
    // `startResize` doesn't call `preventDefault()` on the *keyboard* path
    // and there's no guarantee every future caller of this same shape
    // will happen to call preventDefault() the way this one does), and
    // removes any need to reason about whether that suppression holds for
    // every input type/browser this code will ever run on.
    if ('PointerEvent' in ownerWindow) {
      ownerWindow.addEventListener('pointermove', handlePointerMove);
      ownerWindow.addEventListener('pointerup', handlePointerUp);
    } else {
      ownerWindow.addEventListener('mousemove', handlePointerMove);
      ownerWindow.addEventListener('mouseup', handlePointerUp);
    }

    return () => {
      ownerWindow.removeEventListener('pointermove', handlePointerMove);
      ownerWindow.removeEventListener('pointerup', handlePointerUp);
      ownerWindow.removeEventListener('mousemove', handlePointerMove);
      ownerWindow.removeEventListener('mouseup', handlePointerUp);
    };
  }, [isDragging, isVertical, minSize, commitSplit]);

  const onHandleDown = (e: React.SyntheticEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const [firstPanel, secondPanel] = React.Children.toArray(children);

  const getFirstPanelCornerStyle = (): React.CSSProperties => {
    return isVertical
      ? { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }
      : { borderTopRightRadius: 0, borderBottomRightRadius: 0 };
  };

  const getSecondPanelCornerStyle = (): React.CSSProperties => {
    return isVertical
      ? { borderTopLeftRadius: 0, borderTopRightRadius: 0 }
      : { borderTopLeftRadius: 0, borderBottomLeftRadius: 0 };
  };

  return (
    <div
      {...pickDataAttributes(rest)}
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: isVertical ? 'column' : 'row',
        alignItems: 'stretch',
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        overflow: 'hidden',
        position: 'relative',
        userSelect: isDragging ? 'none' : 'auto',
      }}
    >
      {/* First / Top / Left Panel Container */}
      <LayoutDomainProvider domainId={domainId} slot="first" orientation={orientation}>
        <div
          id={firstPaneId}
          data-ai-layout-domain={domainId}
          data-ai-layout-slot="first"
          data-ai-layout-orientation={orientation}
          style={{
            flex: `0 0 calc(${split}% - ${HALF_HANDLE_SIZE_REM}rem)`,
            width: '100%',
            height: isVertical ? undefined : '100%',
            boxSizing: 'border-box',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            minWidth: 0,
            ...(isVertical ? {
              '--ai-layout-border-bottom-left-radius': '0rem',
              '--ai-layout-border-bottom-right-radius': '0rem',
            } : {
              '--ai-layout-border-top-right-radius': '0rem',
              '--ai-layout-border-bottom-right-radius': '0rem',
            }) as any,
            ...getFirstPanelCornerStyle(),
          }}
        >
          {firstPanel}
        </div>
      </LayoutDomainProvider>

      {/* Resizable Gutter / Handle */}
      <div
        role="separator"
        // `orientation` names how the PANELS are stacked ('vertical' = top/bottom),
        // while aria-orientation describes the separator itself: a divider between
        // stacked panels is a horizontal bar, and the reverse.
        aria-orientation={isVertical ? 'horizontal' : 'vertical'}
        aria-controls={firstPaneId}
        aria-valuenow={Math.round(split)}
        aria-valuemin={minSize}
        aria-valuemax={100 - minSize}
        aria-label={isVertical ? strings.resizeVertically : strings.resizeHorizontally}
        tabIndex={0}
        onMouseDown={onHandleDown}
        onPointerDown={onHandleDown}
        onDoubleClick={() => commitSplit(resolvedInitialSplit)}
        onKeyDown={e => {
          const step = e.shiftKey ? 10 : 2;
          const forwardKey = isVertical ? 'ArrowDown' : 'ArrowRight';
          const backwardKey = isVertical ? 'ArrowUp' : 'ArrowLeft';
          if (e.key === forwardKey) {
            e.preventDefault();
            commitSplit(split + step);
          } else if (e.key === backwardKey) {
            e.preventDefault();
            commitSplit(split - step);
          } else if (e.key === 'Home') {
            e.preventDefault();
            commitSplit(minSize);
          } else if (e.key === 'End') {
            e.preventDefault();
            commitSplit(100 - minSize);
          }
        }}
        className="ai-focus-ring"
        style={{
          flex: `0 0 ${SPLITTER_HANDLE_SIZE_REM}rem`,
          // Issue #402: accent, not primary -- a momentary "you're actively
          // dragging this" highlight is a genuinely different kind of
          // feedback than a persistent selected/checked identity state
          // (which stays primary everywhere else), so a distinct hue here
          // is a deliberate, legible signal rather than arbitrary variety.
          background: isDragging ? 'var(--ai-color-accent, #8b5cf6)' : 'var(--ai-border, #e5e7eb)',
          cursor: isVertical ? 'row-resize' : 'col-resize',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          // No inline transition -- .ai-focus-ring's own shared rule
          // (interactionStyles.ts) already covers background-color and is
          // !important, so this would be silently discarded outright, not
          // just redundant (issue #411).
          zIndex: Z_INDEX.SPLITTER,
          touchAction: 'none',
          userSelect: 'none',
          alignSelf: 'stretch',
        }}
      >
        <div
          style={{
            width: isVertical ? '2.5rem' : '0.125rem',
            height: isVertical ? '0.125rem' : '2.5rem',
            background: 'var(--ai-text-secondary, #9ca3af)',
            borderRadius: 'var(--ai-radius-sm, 0.125rem)',
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* Second / Bottom / Right Panel Container */}
      <LayoutDomainProvider domainId={domainId} slot="second" orientation={orientation}>
        <div
          data-ai-layout-domain={domainId}
          data-ai-layout-slot="second"
          data-ai-layout-orientation={orientation}
          style={{
            flex: `1 1 calc(${100 - split}% - ${HALF_HANDLE_SIZE_REM}rem)`,
            width: '100%',
            height: isVertical ? undefined : '100%',
            boxSizing: 'border-box',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            minWidth: 0,
            ...(isVertical ? {
              '--ai-layout-border-top-left-radius': '0rem',
              '--ai-layout-border-top-right-radius': '0rem',
            } : {
              '--ai-layout-border-top-left-radius': '0rem',
              '--ai-layout-border-bottom-left-radius': '0rem',
            }) as any,
            ...getSecondPanelCornerStyle(),
          }}
        >
          {secondPanel}
        </div>
      </LayoutDomainProvider>
    </div>
  );
};

const SplitterPanel: React.FC<SplitterPanelProps> = ({ children, squareCorners, ...rest }) => {
  // Deriving "am I first or second, what orientation" straight from the
  // ambient layout domain (same mechanism Card/Content use) replaces a
  // previous relay where Splitter injected a computed style *into* Panel's
  // own `style` prop, and Panel then read its own border-radius values
  // back out to infer its position — a real, if convoluted, use of the
  // now-removed cloneElement forwarding, exercised by Splitter.test.tsx's
  // "no explicit squareCorners" cases. Only triggers when the caller
  // hasn't given an explicit edge (or asked for 'auto' explicitly).
  const { style: domainCornerStyle } = useCornerSquaring(squareCorners === undefined || squareCorners === 'auto');
  const childArray = React.Children.toArray(children);

  const getExplicitSquareStyle = (): React.CSSProperties => {
    if (squareCorners === 'top') return { borderTopLeftRadius: 0, borderTopRightRadius: 0 };
    if (squareCorners === 'bottom') return { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 };
    if (squareCorners === 'left') return { borderTopLeftRadius: 0, borderBottomLeftRadius: 0 };
    if (squareCorners === 'right') return { borderTopRightRadius: 0, borderBottomRightRadius: 0 };
    if (squareCorners === 'none') return {};
    return domainCornerStyle;
  };

  const radiusOverride = getExplicitSquareStyle();
  const hasRadiusOverride = Object.keys(radiusOverride).length > 0;

  // Only plain DOM element children (e.g. a raw <div>) get their corner
  // radius injected directly — they have no way to call
  // useCornerSquaring()/useLayoutDomain() themselves, unlike a toolcrib
  // component (Card, Content, ...), which now consults the ambient layout
  // domain on its own and no longer accepts an injected `style` prop at
  // all. "Single-level" is intentional: matches how deep useCornerSquaring
  // itself reaches (immediate domain, not arbitrary descendants).
  const processDirectChild = (child: ReactNode): ReactNode => {
    if (!isValidElement(child)) return child;
    const typedChild = child as ReactElement<any>;
    const isReactComponent = typeof typedChild.type !== 'string';
    if (isReactComponent) return child;

    const childStyle = typedChild.props.style || {};
    return cloneElement(typedChild, {
      style: {
        width: '100%',
        boxSizing: 'border-box',
        ...childStyle,
        ...radiusOverride,
      },
    });
  };

  const renderedContent = hasRadiusOverride
    ? childArray.map(child => processDirectChild(child))
    : children;

  return (
    <div
      {...pickDataAttributes(rest)}
      style={{
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        ...radiusOverride,
      }}
    >
      {renderedContent}
    </div>
  );
};

/**
 * @manifest Resizable two-panel layout with automatic corner-squaring domain
 * @manifestConstraints children=2 | Requires exactly 2 children
 * @manifestCategory Containers
 * @manifestAntiPatternAvoid When computing a pixel-exact `split` via `splitter:split_changed` (e.g. "collapse this panel to exactly its own header's height"), measuring an inner child's content box instead of the actual outermost element whose full rendered box (padding/border included) needs to fit
 * @manifestAntiPatternInstead Measure the real outer element (e.g. a `Card.Header`, not the `<Toolbar>` inside it) with `getBoundingClientRect()`, and add half of `SPLITTER_HANDLE_SIZE_REM` (in px) before converting the target height to a percentage — both omissions clip the panel identically regardless of viewport size, confirmed directly via real Playwright measurement, not assumed
 * @manifestAntiPatternDetect Grep for `splitter:split_changed` and read each handler that computes a pixel size to see which element it measures
 */
export const Splitter: React.FC<SplitterProps> & {
  Panel: React.FC<SplitterPanelProps>;
} = /* @__PURE__ */ Object.assign(SplitterRoot, {
  Panel: /* @__PURE__ */ Object.assign(SplitterPanel, { displayName: 'Splitter.Panel' }),
  displayName: 'Splitter',
});
