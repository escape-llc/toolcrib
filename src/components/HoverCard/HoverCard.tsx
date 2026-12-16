'use client';

// HoverCard on Base UI's PreviewCard (#670, #700), a drop-in for the earlier
// implementation (same export, props and events). Portal container, stacked
// z-index, CSP nonce, enter/exit keyframes and the arrow come from the shared
// overlay layer (../Overlay/baseui/overlayLayer).
import React, { type ReactNode, type ReactElement } from 'react';
import { PreviewCard } from '@base-ui/react/preview-card';
import { aiBus } from '../../eventBus/eventBus';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { cornerRadius } from '../../theme/ruleReads';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../../theme/instanceScope';
import { useSurfaceOverlay } from '../../theme/SurfaceContext';
import { AIErrorBoundary } from '../ErrorBoundary/AIErrorBoundary';
import { PortalBoundary } from '../../theme/portalBoundary';
import { type SubthemeName } from '../../theme/subtheme';
import { hoverCardGrouped, defaultHoverCardState, type HoverCardSlicePatch } from './HoverCardSlice';
import { resolveSize } from '../../theme/scale';
import { ANCHORED_POP, OVERLAY_ARROW_CLASS, OverlayAnimationSheet, OverlayArrowSheet, OverlayCSP, useAnchoredBoundary, useOverlayLayer } from '../Overlay/baseui/overlayLayer';

const BORDER = 'var(--ai-hovercard-border)';
// The border-mode width the slice default resolves to: the dropped edge's inline fallback. A function, not a constant:
// reading the slice default at module scope would keep the slice (and its schema library) in every bundle.
const edgeWidth = () => resolveSize('thickness', defaultHoverCardState.border.step === 'none' ? 'md' : defaultHoverCardState.border.step, 0.5);

/**
 * Props for the `<HoverCard>` hover-triggered preview card. `data-*` attributes land on the card (the popup), not the trigger.
 *
 * Unlike `<Tooltip>`, `content` may hold rich, interactive markup (a link,
 * an avatar + bio, a button) — the card doesn't disappear on pointer-down
 * the way Tooltip deliberately does, so a *mouse* click inside it reaches
 * its target normally.
 *
 * **Supplemental, not keyboard-operable.** The card opens when its trigger
 * gets keyboard focus, so its content is announced, but Tab from the trigger
 * moves on through the page rather than into the card. Use `<Popup>` when
 * the content's buttons or links need to be keyboard-reachable.
 */
export interface HoverCardProps extends DataAttributes {
  /** Unique identifier for event bus targeting. */
  id?: string;
  /** Rich content shown inside the card. */
  content: ReactNode;
  /**
   * The element that triggers the card on hover/focus. A single element that
   * becomes the trigger itself, with no wrapper: it receives the trigger's
   * props and ref, so it must forward both to its DOM node (same requirement
   * as `<Tooltip>`'s own `children`). Usually a link.
   */
  children: ReactElement;
  /** Which side of the trigger the card appears on. @default 'bottom' */
  side?: 'top' | 'right' | 'bottom' | 'left';
  /** Alignment along the card's side axis. @default 'center' */
  align?: 'start' | 'center' | 'end';
  /** Delay in milliseconds before the card opens on hover. @default 700 */
  openDelay?: number;
  /** Delay in milliseconds before the card closes after the pointer leaves. @default 300 */
  closeDelay?: number;
  /** Per-instance overrides for shadow depth and border. */
  overrides?: HoverCardSlicePatch & { subtheme?: SubthemeName };
}

/**
 * @manifest Hover-triggered preview card for rich, interactive content
 * @manifestCategory Overlays
 */
export const HoverCard: React.FC<HoverCardProps> = ({
  id,
  content,
  children,
  side = 'bottom',
  align = 'center',
  openDelay = 700,
  closeDelay = 300,
  overrides,
  ...rest
}) => {
  const { vars, groups: overriddenGroups } = useInstanceScopedOverrides(hoverCardGrouped, overrides);
  // Surface mode (from React context, so the portal follows): level 2, no border.
  // An instance `border` override is an explicit border choice: the card keeps its line.
  const surface = useSurfaceOverlay(overrides?.border !== undefined);
  const border = surface.dropEdge ? `var(--ai-edge-width, ${edgeWidth()}) solid var(--ai-color-border, #e5e7eb)` : BORDER;
  const { container, zIndex } = useOverlayLayer('TOOLTIP');
  const boundary = useAnchoredBoundary();
  return (
    <OverlayCSP>
      <OverlayArrowSheet />
      <OverlayAnimationSheet styleId="toolcrib-hovercard-animations-baseui" parts={[{ className: 'ai-hovercard-content', ...ANCHORED_POP }]} />
      <PreviewCard.Root onOpenChange={open => aiBus.emit(open ? 'hovercard:shown' : 'hovercard:hidden', { id })}>
        <PreviewCard.Trigger render={children} delay={openDelay} closeDelay={closeDelay} />
        <PreviewCard.Portal container={container}>
        <PortalBoundary instance={{ subtheme: overrides?.subtheme }}>
          <PreviewCard.Positioner {...boundary} side={side} align={align} sideOffset={8} style={{ zIndex }}>
            <PreviewCard.Popup
              {...pickDataAttributes(rest)}
              className="ai-focus-ring ai-hovercard-content"
              data-ai-domain="surface"
              {...surface.attrs}
              style={{
                background: surface.background ?? 'var(--ai-color-surface, #ffffff)',
                border,
                boxShadow: 'var(--ai-hovercard-shadow)',
                ...cornerRadius('var(--ai-radius-md)'),
                padding: 'var(--ai-padding-lg)',
                maxWidth: '20rem',
                // Not paint containment: it would clip the arrow (see
                // OverlayArrowSheet).
                contain: 'layout style',
                ...vars,
              }}
            >
              <AIErrorBoundary componentName="HoverCard">
                <InstanceOverrideScope sliceId={hoverCardGrouped.id} groups={overriddenGroups}>
                  {content}
                </InstanceOverrideScope>
              </AIErrorBoundary>
              <PreviewCard.Arrow
                className={OVERLAY_ARROW_CLASS}
                style={{ ['--ai-arrow-bg' as string]: surface.background ?? 'var(--ai-color-surface, #ffffff)', ['--ai-arrow-border' as string]: border }}
              />
            </PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PortalBoundary>
        </PreviewCard.Portal>
      </PreviewCard.Root>
    </OverlayCSP>
  );
};
