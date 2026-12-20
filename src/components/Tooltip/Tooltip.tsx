'use client';

// Tooltip on Base UI's Tooltip (#670, #700), a drop-in for the earlier
// implementation (same export, props, events and forwardRef). Portal container,
// stacked z-index, CSP nonce, enter/exit keyframes and the arrow come from the
// shared overlay layer (../Overlay/baseui/overlayLayer).
import React, { useId, useState,type HTMLAttributes, type ReactNode, type ReactElement } from 'react';
import { type StyleFree } from '../../theme/safeProps';
import { cornerRadius } from '../../theme/ruleReads';
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';
import { aiBus } from '../../eventBus/eventBus';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../../theme/instanceScope';
import { ComponentSheet } from '../../theme/styleWriter';
import { mergeDescribedBy } from '../shared/mergeDescribedBy';
import { PortalBoundary } from '../../theme/portalBoundary';
import { type SubthemeName } from '../../theme/subtheme';
import { tooltipGrouped, type TooltipSlicePatch } from './TooltipSlice';
import { ANCHORED_POP, OVERLAY_ARROW_CLASS, OverlayAnimationSheet, OverlayArrowSheet, OverlayCSP, useAnchoredBoundary, useOverlayLayer } from '../Overlay/baseui/overlayLayer';

// #739: inside a <TooltipGroup>, a tooltip that opens (or closes) while the
// group is warm carries [data-instant], and skips its pop animation, so
// sweeping across a toolbar doesn't replay it on every button. The doubled
// class outranks the [data-open]/[data-closed] animation rules whatever
// order the two style tags land in.
const INSTANT_CSS = `.ai-tooltip-content.ai-tooltip-content[data-instant] { animation: none; }`;

/** Props for `<TooltipGroup>`. */
export interface TooltipGroupProps {
  children: ReactNode;
  /**
   * How long (ms) the group stays warm after its last tooltip closes; within
   * that window, the next tooltip in the group opens with no delay.
   * @default 400
   */
  timeout?: number;
}

/**
 * Groups adjacent tooltips: the first one in the group opens after its own
 * `delayDuration`, and once one has opened, its neighbours open instantly
 * and without the pop animation. `<Toolbar>` already groups its children;
 * use this for any other cluster of tooltip triggers. Outside a group, each
 * Tooltip keeps its own delay.
 * @manifest Groups adjacent tooltips so that once one is open, its neighbours open instantly with no re-run delay or animation
 * @manifestCategory Overlays
 * @manifestChildren Tooltip
 */
export const TooltipGroup: React.FC<TooltipGroupProps> = ({ children, timeout = 400 }) => (
  <BaseTooltip.Provider timeout={timeout}>{children}</BaseTooltip.Provider>
);

/**
 * Props for the `<Tooltip>` hover/focus information overlay.
 *
 * Wraps the `children` element and shows a tooltip on hover/focus.
 * Emits `tooltip:shown` / `tooltip:hidden` events on the event bus.
 *
 * Anything beyond the tooltip's own props (event handlers, `aria-*`, a ref)
 * is forwarded to the trigger child, so a Tooltip composes inside another
 * component's trigger: a Popup/Modal/DropdownMenu whose trigger merges its
 * props and ref into the element it's given (Base UI's `render`) reaches the
 * real button through the Tooltip instead of stopping at it.
 */
export interface TooltipProps extends Omit<StyleFree<HTMLAttributes<HTMLElement>>, 'content' | 'children' | 'id'> {
  /** Unique identifier for event bus targeting. */
  id?: string;
  /** Text or ReactNode rendered inside the tooltip bubble. */
  content: ReactNode;
  /**
   * The element that triggers the tooltip on hover/focus. A single element
   * (not text or a Fragment) that becomes the trigger itself, with no
   * wrapper: it receives the trigger's props and ref, so it must forward
   * both to its DOM node. Every toolkit component (`Button`, `Input`, ...)
   * already does; a plain DOM element (`<span>`, `<div>`) always does too.
   */
  children: ReactElement;
  /**
   * Which side of the trigger the tooltip appears on.
   * @default 'top'
   */
  side?: 'top' | 'right' | 'bottom' | 'left';
  /**
   * Alignment along the tooltip's side axis.
   * @default 'center'
   */
  align?: 'start' | 'center' | 'end';
  /**
   * Delay in milliseconds before the tooltip appears on hover.
   * @default 200
   */
  delayDuration?: number;
  /** Per-instance overrides for theme (dark/light/accent) and size. */
  overrides?: TooltipSlicePatch & { subtheme?: SubthemeName };
}

/**
 * @manifest Hover/focus tooltip wrapping a child trigger element
 * @manifestCategory Overlays
 */
export const Tooltip = /* @__PURE__ */ Object.assign(/* @__PURE__ */ React.forwardRef<HTMLElement, TooltipProps>(({
  id,
  content,
  children,
  side = 'top',
  align = 'center',
  delayDuration = 200,
  overrides,
  'aria-describedby': consumerDescribedBy,
  ...triggerProps
}, ref) => {
  const { vars, groups } = useInstanceScopedOverrides(tooltipGrouped, overrides);
  const { container, zIndex } = useOverlayLayer('TOOLTIP');
  const boundary = useAnchoredBoundary();
  const [isOpen, setIsOpen] = useState(false);
  const popupId = useId();

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    aiBus.emit(open ? 'tooltip:shown' : 'tooltip:hidden', open ? { id, content: String(content) } : { id });
  };

  // Base UI's Tooltip sets no role="tooltip" and no aria-describedby (its
  // docs treat a tooltip as visual-only). This adds the description, so a
  // screen reader announces the tooltip text as the trigger's description.
  // The description only points at the popup while it's
  // mounted, and a consumer's own aria-describedby is kept alongside it --
  // including one on the child itself (a form control's error id): Base UI
  // merges the child's props last, so left alone it would replace ours (#852).
  const childDescribedBy = React.isValidElement<{ 'aria-describedby'?: string }>(children)
    ? children.props['aria-describedby']
    : undefined;
  const describedBy = mergeDescribedBy(consumerDescribedBy, childDescribedBy, isOpen ? popupId : undefined);
  // The child's value wins the merge, so give it the joined list to win with.
  const trigger = childDescribedBy
    ? React.cloneElement(children as React.ReactElement<{ 'aria-describedby'?: string }>, { 'aria-describedby': describedBy })
    : children;

  return (
    <OverlayCSP>
      <OverlayArrowSheet />
      <OverlayAnimationSheet
        styleId="toolcrib-tooltip-animations-baseui"
        parts={[{ className: 'ai-tooltip-content', ...ANCHORED_POP, timing: 'var(--ai-duration-fast) var(--ai-easing)' }]}
      />
      <ComponentSheet id="toolcrib-tooltip-instant" css={INSTANT_CSS} />
      {/* No Provider of its own: grouping is opt-in through an enclosing
          <TooltipGroup> (or <Toolbar>); outside one, each Tooltip keeps its
          own delay. delayDuration still sets the first open in a group.
          disableHoverablePopup: the bubble is pointer-events: none anyway. */}
      <BaseTooltip.Root onOpenChange={handleOpenChange} disableHoverablePopup>
        {/* The child is the trigger (render), with no wrapper of its own, so a
            parent's alignItems: 'stretch' and a <UIGroup>'s direct-child
            corner squaring both reach it. Base UI merges the forwarded
            props' handlers with its own, and closes the tooltip on click
            (closeOnClick, on by default). */}
        <BaseTooltip.Trigger {...triggerProps} aria-describedby={describedBy} ref={ref as React.Ref<HTMLButtonElement>} render={trigger} delay={delayDuration} closeDelay={0} />
        <BaseTooltip.Portal container={container}>
        <PortalBoundary instance={{ subtheme: overrides?.subtheme }}>
          <BaseTooltip.Positioner {...boundary} side={side} align={align} sideOffset={5} style={{ zIndex }}>
            <BaseTooltip.Popup
              id={popupId}
              role="tooltip"
              className="ai-tooltip-content"
              style={{
                // Plain layout constant, like Modal's maxWidth: 90vw -- a long
                // content string wraps instead of running on as one line.
                maxWidth: '20rem',
                padding: 'var(--ai-tooltip-padding)',
                fontSize: 'var(--ai-tooltip-font-size)',
                fontWeight: 'var(--ai-font-weight-semibold, 600)',
                ...cornerRadius('var(--ai-tooltip-border-radius)'),
                background: 'var(--ai-tooltip-bg)',
                color: 'var(--ai-tooltip-color)',
                boxShadow: 'var(--ai-shadow-sm)',
                userSelect: 'none',
                pointerEvents: 'none',
                // Not paint containment: it would clip the arrow (see
                // OverlayArrowSheet).
                contain: 'layout style',
                ...vars,
              }}
            >
              <InstanceOverrideScope sliceId={tooltipGrouped.id} groups={groups}>
                {content}
              </InstanceOverrideScope>
              <BaseTooltip.Arrow
                className={OVERLAY_ARROW_CLASS}
                style={{ ['--ai-arrow-bg' as string]: 'var(--ai-tooltip-bg)' }}
              />
            </BaseTooltip.Popup>
          </BaseTooltip.Positioner>
        </PortalBoundary>
        </BaseTooltip.Portal>
      </BaseTooltip.Root>
    </OverlayCSP>
  );
}), { displayName: 'Tooltip' });
