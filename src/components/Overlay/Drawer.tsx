'use client';

// Drawer on Base UI's Dialog (#670, #696). Base UI supplies what the earlier
// hand-rolled version lacked: a focus trap, scroll lock, focus return to the
// trigger, and Escape/outside-press dismissal that act on the right document
// (iframes, pop-outs). The panel keeps its four edge positions and slide
// keyframes. Base UI's own Drawer part (swipe-to-dismiss) is a possible
// follow-up; it drives motion differently and isn't needed for parity.
import React, { useState, type ReactNode, type ReactElement } from 'react';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { aiBus } from '../../eventBus/eventBus';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { cornerRadius, paintBg, readCorners } from '../../theme/ruleReads';
import { useAIEvent } from '../../eventBus/useAIEvent';
import { useOwnEmit } from '../../eventBus/useOwnEmit';
import { AIErrorBoundary } from '../ErrorBoundary/AIErrorBoundary';
import { useStableId } from '../shared/useStableId';
import { PortalBoundary } from '../../theme/portalBoundary';
import { useLocaleStrings } from '../Locale/LocaleContext';
import { VIEWPORT_EDGES, VIEWPORT_INSET } from '../../theme/viewport';
import { useSurfaceOverlay } from '../../theme/SurfaceContext';
import { OverlayAnimationSheet, OverlayCSP, triggerRenderProps, useOverlayLayer } from './baseui/overlayLayer';

const POSITIONS = ['top', 'right', 'bottom', 'left'] as const;
const DRAWER_TIMING = 'var(--ai-drawer-duration) var(--ai-drawer-easing)';
// Every position's keyframes in one stylesheet, so drawers on different
// edges share it instead of overwriting each other's.
const DRAWER_ANIMATIONS = [
  { className: 'ai-drawer-backdrop', enter: 'ai-fade-in', exit: 'ai-fade-out', timing: DRAWER_TIMING },
  .../* @__PURE__ */ POSITIONS.map(p => ({ className: `ai-drawer-panel-${p}`, enter: `ai-slide-in-${p}`, exit: `ai-slide-out-${p}`, timing: DRAWER_TIMING })),
];

/**
 * Props for the `<Drawer>` edge overlay.
 *
 * Opens from an edge of the viewport with a backdrop. Supports event bus control
 * via `aiBus.openDrawer(id)` / `aiBus.closeDrawer(id)`.
 */
export interface DrawerProps extends DataAttributes {
  /** Unique identifier for event bus targeting. Auto-generated if omitted. */
  id?: string;
  /**
   * Element that toggles the drawer on click.
   * It becomes the trigger itself, not a child of a wrapper: it receives the trigger's props, ARIA and ref, and focus returns to it on close, so it must be a native element or a component that forwards props and a ref to its DOM node (toolcrib's `<Button>` and `<Tooltip>` both do). A non-`<button>` native element gets `role="button"` and keyboard activation automatically.
   */
  trigger?: ReactElement;
  /** Content rendered inside the drawer panel body. */
  children: ReactNode;
  /**
   * Which viewport edge the drawer slides in from.
   * @default 'right'
   */
  position?: 'top' | 'right' | 'bottom' | 'left';
  /** Controlled open state. When provided, the component becomes fully controlled. */
  isOpen?: boolean;
  /** Callback fired when the drawer opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** Title text rendered in the drawer header. @default 'Drawer Panel' */
  title?: ReactNode;
  /**
   * Width of the drawer panel (for left/right positions).
   * @default 'var(--ai-drawer-width, 23.75rem)'
   */
  width?: string;
  /**
   * Z-index layer. Uses the toolkit's Z_INDEX.DRAWER tier by default. An
   * intentional escape hatch, not guarded against an arbitrary/conflicting
   * value -- most consumers should never need it. See Modal's identical
   * prop for the tie-breaking behavior when two instances share a default.
   * @default Z_INDEX.DRAWER (100)
   */
  zIndex?: number;
}

/**
 * @manifest Edge drawer overlay with backdrop blur and slide animation
 * @manifestCategory Overlays
 */
export const Drawer: React.FC<DrawerProps> = ({
  id: propId,
  trigger,
  children,
  position = 'right',
  isOpen: externalIsOpen,
  onOpenChange,
  title,
  width: propWidth,
  zIndex: zIndexProp,
  ...rest
}) => {
  const id = useStableId(propId, 'drawer');
  const strings = useLocaleStrings().drawer;
  const { container, zIndex } = useOverlayLayer('DRAWER', zIndexProp);
  // Surface mode (from React context, so the portal follows): level 2, content one level deeper. The panel has no edge to drop.
  const surface = useSurfaceOverlay();
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = externalIsOpen !== undefined ? externalIsOpen : internalIsOpen;

  // Own emissions are marked so the listeners below skip their echo (#705).
  const { emitOwn, isOwnEcho } = useOwnEmit();
  const toggle = (nextState: boolean, fromBus = false) => {
    if (nextState === isOpen && fromBus) return;
    if (externalIsOpen === undefined) setInternalIsOpen(nextState);
    onOpenChange?.(nextState);
    if (!fromBus) {
      emitOwn(() => (nextState ? aiBus.emit('drawer:shown', { id, position }) : aiBus.emit('drawer:hidden', { id })));
    }
  };

  useAIEvent('drawer:shown', e => {
    if (e.id === id && !isOwnEcho()) toggle(true, true);
  });
  useAIEvent('drawer:hidden', e => {
    if (e.id === id && !isOwnEcho()) toggle(false, true);
  });

  const resolvedWidth = propWidth || 'var(--ai-drawer-width, 23.75rem)';

  const getPositionStyles = (): React.CSSProperties => {
    const r = 'var(--ai-radius-lg)';
    // Every edge is offset by the viewport inset (an app's own title bar, a
    // device safe area), so the panel never covers it; sizes derive from the
    // insets rather than 100vh/100vw.
    const maxWidth = `calc(100vw - ${VIEWPORT_INSET.left} - ${VIEWPORT_INSET.right})`;
    const maxHeight = `calc(100vh - ${VIEWPORT_INSET.top} - ${VIEWPORT_INSET.bottom})`;
    switch (position) {
      case 'left':
        return { top: VIEWPORT_INSET.top, left: VIEWPORT_INSET.left, bottom: VIEWPORT_INSET.bottom, width: resolvedWidth, maxWidth, borderTopRightRadius: r, borderBottomRightRadius: r };
      case 'top':
        return { top: VIEWPORT_INSET.top, left: VIEWPORT_INSET.left, right: VIEWPORT_INSET.right, height: 'var(--ai-drawer-height)', maxHeight, borderBottomLeftRadius: r, borderBottomRightRadius: r };
      case 'bottom':
        return { bottom: VIEWPORT_INSET.bottom, left: VIEWPORT_INSET.left, right: VIEWPORT_INSET.right, height: 'var(--ai-drawer-height)', maxHeight, borderTopLeftRadius: r, borderTopRightRadius: r };
      case 'right':
      default:
        return { top: VIEWPORT_INSET.top, right: VIEWPORT_INSET.right, bottom: VIEWPORT_INSET.bottom, width: resolvedWidth, maxWidth, borderTopLeftRadius: r, borderBottomLeftRadius: r };
    }
  };

  return (
    <OverlayCSP>
      <OverlayAnimationSheet styleId="toolcrib-drawer-animations" parts={DRAWER_ANIMATIONS} />
      <BaseDialog.Root open={isOpen} onOpenChange={open => toggle(open)}>
        {/* render, not a wrapper div: trigger semantics and focus return land
            on the consumer's own element (see Modal). */}
        {trigger && <BaseDialog.Trigger {...triggerRenderProps(trigger)} />}
        <BaseDialog.Portal container={container}>
        <PortalBoundary>
          <BaseDialog.Backdrop
            // Test point (AGENTS.md: a data-ai-testid over a guessed selector).
            data-ai-testid="drawer-backdrop"
            className="ai-drawer-backdrop"
            style={{
              position: 'fixed',
              // Inside the viewport inset, so an app's own title bar stays uncovered and usable.
              ...VIEWPORT_EDGES,
              zIndex,
              background: 'rgba(0, 0, 0, 0.4)',
              backdropFilter: 'blur(var(--ai-drawer-backdrop-blur))',
            }}
          />
          <BaseDialog.Popup
            {...pickDataAttributes(rest)}
            aria-modal="true"
            className={`ai-drawer-panel-${position}`}
            data-ai-domain={surface.attrs['data-ai-domain'] ?? 'surface'}
            style={readCorners({
              position: 'fixed',
              background: surface.background ?? 'var(--ai-color-surface, #ffffff)',
              boxShadow: 'var(--ai-shadow-lg)',
              display: 'flex',
              flexDirection: 'column',
              zIndex: zIndex + 1,
              overflowY: 'auto',
              outline: 'none',
              // Self-contained drawer panel -- see Modal.tsx's identical
              // reasoning. Being position:'fixed' itself doesn't conflict with
              // also being a containment boundary for what's inside it.
              contain: 'content',
              ...getPositionStyles(),
            })}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 'var(--ai-padding-lg)',
                margin: 'var(--ai-drawer-header-margin, 0)',
                ...cornerRadius('var(--ai-drawer-header-border-radius, 0)'),
                borderBottom: 'thin solid var(--ai-color-border, #e5e7eb)',
                background: surface.background ?? 'var(--ai-color-surface, #ffffff)',
              }}
            >
              <BaseDialog.Title
                style={{ margin: 0, fontWeight: 'var(--ai-font-weight-bold, 700)', fontSize: '1.125rem', color: 'var(--ai-color-text, #111827)' }}
              >
                {title || strings.defaultTitle}
              </BaseDialog.Title>
              <BaseDialog.Close
                aria-label={strings.closeDrawer}
                className="ai-btn"
                style={{
                  background: paintBg('transparent'),
                  border: 'none',
                  fontSize: '1.25rem',
                  cursor: 'pointer',
                  color: 'var(--ai-color-text-muted, #6b7280)',
                  ['--ai-btn-bg' as string]: 'transparent',
                }}
              >
                ×
              </BaseDialog.Close>
            </div>

            <div style={{ padding: 'var(--ai-padding-lg)', flex: 1, color: 'var(--ai-color-text, #111827)' }}>
              <AIErrorBoundary componentName="Drawer">{surface.wrap(children)}</AIErrorBoundary>
            </div>
          </BaseDialog.Popup>
        </PortalBoundary>
        </BaseDialog.Portal>
      </BaseDialog.Root>
    </OverlayCSP>
  );
};
