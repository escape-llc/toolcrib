'use client';

import React, { type ReactNode } from 'react';
import { ScrollArea as BaseScrollArea } from '@base-ui/react/scroll-area';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { cornerRadius } from '../../theme/ruleReads';
import { ComponentSheet } from '../../theme/styleWriter';
import { SCROLLAREA_SCROLLBAR_CLASS as SCROLLBAR_CLASS } from './scrollAreaFirstPaint';
import { OverlayCSP } from '../Overlay/baseui/overlayLayer';
import { scrollAreaGrouped, type ScrollAreaSlicePatch } from './ScrollAreaSlice';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../../theme/instanceScope';

/** Props for the `<ScrollArea>` themed-scrollbar container. */
export interface ScrollAreaProps extends DataAttributes {
  children: ReactNode;
  /** Which axis renders a scrollbar. `'both'` also renders the corner patch. @default 'vertical' */
  orientation?: 'vertical' | 'horizontal' | 'both';
  /**
   * When the scrollbar is visible — `'hover'` matches native OS scrollbar
   * behavior most closely. @default 'hover'
   */
  type?: 'auto' | 'always' | 'scroll' | 'hover';
  /**
   * Fixed height (e.g. `'20rem'`) for standalone use outside a flex domain.
   * Omit to fill 100% of the parent instead, the same fill-by-default
   * convention as `<Content>`.
   */
  maxHeight?: string;
  /** Per-instance override for the scrollbar thumb's thickness. */
  overrides?: ScrollAreaSlicePatch;
}

// Edge fade (#737). Base UI writes how far the viewport is from each edge
// (--scroll-area-overflow-{x,y}-{start,end}) onto the viewport itself, so a
// mask there fades an edge by min(fade size, distance left to scroll): no
// fade where there's nothing more to see, growing in as you scroll away.
// 'none' sets the fade size to 0px, which collapses the stops to the edges.
const fadeGradient = (direction: 'bottom' | 'right', axis: 'x' | 'y') => {
  const fade = (edge: 'start' | 'end') => `min(var(--ai-scrollarea-fade-size), var(--scroll-area-overflow-${axis}-${edge}, 0px))`;
  return `linear-gradient(to ${direction}, transparent, #000 ${fade('start')}, #000 calc(100% - ${fade('end')}), transparent)`;
};
const FADE_Y = /* @__PURE__ */ fadeGradient('bottom', 'y');
const FADE_X = /* @__PURE__ */ fadeGradient('right', 'x');

// The `type` prop, on Base UI's scrollbar attributes (#702). Base UI keeps a
// scrollbar mounted whenever its axis overflows and marks it data-hovering
// (pointer over the area) and data-scrolling; showing and hiding it is left
// to CSS. `auto` is visible whenever it's mounted, i.e. whenever there's
// overflow; `always` is also kept mounted without overflow (keepMounted).
// The hiding rule is in scrollAreaFirstPaint.ts; this is only the fade.
const SCROLLBAR_CSS = `
.${SCROLLBAR_CLASS} { transition: opacity var(--ai-duration-fast) var(--ai-easing); }
`;

/**
 * Cross-browser themed scrollbar, replacing the native OS scrollbar (which
 * can't be styled through the HSV variable system) whenever an AI-generated
 * panel needs `overflow: auto` with an on-brand look instead of ad-hoc
 * `scrollbar-color` CSS.
 * @manifest Scrollable container with a themed, cross-browser custom scrollbar
 * @manifestCategory Containers
 */
export const ScrollArea: React.FC<ScrollAreaProps> = ({
  children,
  orientation = 'vertical',
  type = 'hover',
  maxHeight,
  overrides,
  ...rest
}) => {
  const { vars: scrollAreaVars, groups: overriddenGroups } = useInstanceScopedOverrides(scrollAreaGrouped, overrides);
  // Issue #625: the viewport's own injected <style> (hiding the native
  // scrollbar) needs the CSP nonce; OverlayCSP below hands it to Base UI.
  const showVertical = orientation === 'vertical' || orientation === 'both';
  const showHorizontal = orientation === 'horizontal' || orientation === 'both';

  const scrollbarProps = { className: SCROLLBAR_CLASS, keepMounted: type === 'always', 'data-ai-visibility': type } as const;

  return (
    <OverlayCSP>
    <ComponentSheet id="toolcrib-scrollarea-styles" css={SCROLLBAR_CSS} />
    <BaseScrollArea.Root
      {...pickDataAttributes(rest)}
      style={{
        width: '100%',
        height: maxHeight ?? '100%',
        minHeight: 0,
        overflow: 'hidden',
        ...scrollAreaVars,
      }}
    >
      {/* tabIndex -- the Viewport is overflow:scroll internally
          with no tabIndex of its own, so a keyboard-only user has no way to
          reach and scroll it unless its content happens to contain another
          focusable element (axe: scrollable-region-focusable). Same fix as
          Content.Grow. */}
      <BaseScrollArea.Viewport
        tabIndex={0}
        style={{
          width: '100%',
          height: '100%',
          maskImage: [showVertical && FADE_Y, showHorizontal && FADE_X].filter(Boolean).join(', '),
          // Both axes: a pixel shows only where both gradients allow it.
          maskComposite: showVertical && showHorizontal ? 'intersect' : undefined,
        }}
      >
        <InstanceOverrideScope sliceId={scrollAreaGrouped.id} groups={overriddenGroups}>{children}</InstanceOverrideScope>
      </BaseScrollArea.Viewport>
      {showVertical && (
        <BaseScrollArea.Scrollbar
          orientation="vertical"
          {...scrollbarProps}
          style={{
            display: 'flex',
            userSelect: 'none',
            touchAction: 'none',
            padding: '0.125rem',
            width: 'var(--ai-scrollarea-thumb-size)',
            background: 'transparent',
            transition: 'background var(--ai-duration-fast) var(--ai-easing)',
          }}
        >
          <BaseScrollArea.Thumb
            style={{
              flex: 1,
              background: 'var(--ai-color-border)',
              ...cornerRadius('var(--ai-radius-xl)'),
              position: 'relative',
            }}
          />
        </BaseScrollArea.Scrollbar>
      )}
      {showHorizontal && (
        <BaseScrollArea.Scrollbar
          orientation="horizontal"
          {...scrollbarProps}
          style={{
            display: 'flex',
            userSelect: 'none',
            touchAction: 'none',
            padding: '0.125rem',
            height: 'var(--ai-scrollarea-thumb-size)',
            background: 'transparent',
            transition: 'background var(--ai-duration-fast) var(--ai-easing)',
          }}
        >
          {/* No `flex: 1` here: in this row scrollbar it grew the thumb along
              the track, overriding Base UI's computed width (#860). The
              default stretch already fills the track's height. */}
          <BaseScrollArea.Thumb
            style={{
              background: 'var(--ai-color-border)',
              ...cornerRadius('var(--ai-radius-xl)'),
              position: 'relative',
            }}
          />
        </BaseScrollArea.Scrollbar>
      )}
      {orientation === 'both' && (
        <BaseScrollArea.Corner style={{ background: 'var(--ai-color-surface-container)' }} />
      )}
    </BaseScrollArea.Root>
    </OverlayCSP>
  );
};
