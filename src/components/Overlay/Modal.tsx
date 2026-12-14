'use client';

// Modal on Base UI's Dialog (#670, #696), a drop-in for the earlier
// implementation (same export, props and slots). Portal container, stacked z-index,
// CSP nonce and enter/exit keyframes come from the shared overlay layer
// (./baseui/overlayLayer). Base UI supplies the focus trap, scroll lock,
// outside-press and Escape dismissal, and native nested-dialog handling.
import React, { useState, type ReactNode, type ReactElement } from 'react';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { aiBus } from '../../eventBus/eventBus';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { cornerRadius } from '../../theme/ruleReads';
import { useAIEvent } from '../../eventBus/useAIEvent';
import { useOwnEmit } from '../../eventBus/useOwnEmit';
import { AIErrorBoundary } from '../ErrorBoundary/AIErrorBoundary';
import { useStableId } from '../shared/useStableId';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../../theme/instanceScope';
import { useSurfaceOverlay, useOverlayFooterSurface } from '../../theme/SurfaceContext';
import { type SubthemeName } from '../../theme/subtheme';
import { Button } from '../Form/FormComponents';
import { modalGrouped, type ModalSlicePatch } from './ModalSlice';
import { VIEWPORT_EDGES, VIEWPORT_INSET } from '../../theme/viewport';
import { OverlayAnimationSheet, OverlayCSP, triggerRenderProps, useOverlayLayer } from './baseui/overlayLayer';
import { ComponentSheet } from '../../theme/styleWriter';
import { PortalBoundary } from '../../theme/portalBoundary';

// #738: while another dialog is open on top of this one, it recedes.
// Base UI marks the parent popup [data-nested-dialog-open] and sets
// --nested-dialogs to the number of open children, so each level shrinks
// it a step further. A transition (not a keyframe) so it eases back on
// close; the duration token is 0s under reduced motion, so it snaps. The
// individual `scale` property, not `transform`, so it composes with the
// enter/exit keyframes and any transform the popup gets later.
const NESTED_RECEDE_CSS = `
.ai-modal-content { transition: scale var(--ai-duration-normal) var(--ai-easing); }
.ai-modal-content[data-nested-dialog-open] { scale: calc(1 - var(--ai-modal-nested-scale-step) * var(--nested-dialogs, 1)); }
`;

/**
 * Props for the `<Modal>` dialog overlay.
 *
 * Slot sub-components: `Modal.Header`, `Modal.Body`, `Modal.Footer`, `Modal.Actions`, `Modal.CloseButton`.
 *
 * Modals can be opened programmatically via `aiBus.openModal(id)` without managing state.
 */
export interface ModalProps extends DataAttributes {
  /** Unique identifier used for event bus targeting (e.g. `aiBus.openModal('my-modal')`). Auto-generated if omitted. */
  id?: string;
  /**
   * Element that opens the modal on click; the modal manages open/close state automatically.
   * It becomes the trigger itself, not a child of a wrapper: it receives the trigger's props, ARIA and ref, and focus returns to it on close, so it must be a native element or a component that forwards props and a ref to its DOM node (toolcrib's `<Button>` and `<Tooltip>` both do). A non-`<button>` native element gets `role="button"` and keyboard activation automatically.
   */
  trigger?: ReactElement;
  /** Slot content rendered inside the modal dialog. Use `Modal.Header`, `Modal.Body`, etc. */
  children: ReactNode;
  /** Controlled open state. When provided, the component becomes fully controlled. */
  isOpen?: boolean;
  /** Callback fired when the modal opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /**
   * Width of the modal dialog panel.
   * @default '31.25rem' (500px at 16px base)
   */
  width?: string;
  /**
   * Height of the modal dialog panel. Omit to size to content (the common
   * case) — set this for content that needs to fill a fixed amount of
   * space rather than shrink-to-fit, e.g. `<Viewer>`'s fullscreen-ish
   * lightbox.
   */
  height?: string;
  /**
   * Z-index layer. Uses the toolkit's Z_INDEX.MODAL tier by default. An
   * intentional escape hatch, not guarded against an arbitrary/conflicting
   * value -- most consumers should never need it. Two Modal instances left
   * at their shared default (nested, or simply both open) get the
   * identical numeric z-index; real stacking between them then falls back
   * to portal/DOM append order, which is what actually keeps a later-
   * opened instance on top today (verified live, see
   * e2e/zindex-stress.spec.ts) -- not a second, independent guarantee.
   * @default Z_INDEX.MODAL (200)
   */
  zIndex?: number;
  /**
   * Accessible name announced by screen readers when the dialog opens.
   * Always visually hidden — unlike `<Drawer title>`, which is a visible
   * `ReactNode` header, this is a screen-reader-only string. `Modal.Header`'s
   * visible text is decorative only and is not otherwise wired to the
   * dialog's accessible name, so set this explicitly (typically matching
   * your `Modal.Header` text) for a meaningful announcement.
   * @default 'Dialog'
   */
  'aria-label'?: string;
  /**
   * `'center'` (default) vertically centers the dialog, the standard
   * confirm/form-dialog placement. `'top'` anchors it near the top of the
   * viewport instead — a command palette or quick-switcher reads as a
   * lighter, keyboard-driven overlay there (VS Code's Ctrl/Cmd+K palette is
   * the reference point) rather than a dialog the user is expected to read
   * top-to-bottom and dismiss. Same focus trap, backdrop, and Escape-to-
   * close either way — only the position changes.
   * @default 'center'
   */
  align?: 'center' | 'top';
  /** Per-instance overrides for backdrop blur and overlay darkness. */
  overrides?: ModalSlicePatch & { subtheme?: SubthemeName };
}

/** Props for the `<Modal.Header>`, `.Body`, `.Footer` and `.Actions` slots. */
export interface ModalSectionProps extends DataAttributes {
  children: ReactNode;
}

/** Props for the `<Modal.CloseButton>` slot. */
export interface ModalCloseButtonProps extends DataAttributes {
  children?: ReactNode;
}

const ModalRoot: React.FC<ModalProps> = ({
  id: propId,
  trigger,
  children,
  isOpen: externalIsOpen,
  onOpenChange,
  width = '31.25rem',
  height,
  zIndex: zIndexProp,
  'aria-label': ariaLabel = 'Dialog',
  align = 'center',
  overrides,
  ...rest
}) => {
  const id = useStableId(propId, 'modal');
  const { container, zIndex } = useOverlayLayer('MODAL', zIndexProp);
  const { vars: modalVars, groups: overriddenGroups } = useInstanceScopedOverrides(modalGrouped, overrides);
  // Surface mode (from React context, so the portal follows): level 2, no border, content one level deeper.
  const surface = useSurfaceOverlay();
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = externalIsOpen !== undefined ? externalIsOpen : internalIsOpen;

  // Own emissions are marked so the listeners below skip their echo (#705).
  const { emitOwn, isOwnEcho } = useOwnEmit();
  const handleOpenChange = (open: boolean, fromBus = false) => {
    if (externalIsOpen === undefined) setInternalIsOpen(open);
    onOpenChange?.(open);
    if (!fromBus) emitOwn(() => aiBus.emit(open ? 'modal:shown' : 'modal:hidden', { id }));
  };
  useAIEvent('modal:shown', e => {
    if (e.id === id && !isOpen && !isOwnEcho()) handleOpenChange(true, true);
  });
  useAIEvent('modal:hidden', e => {
    if (e.id === id && isOpen && !isOwnEcho()) handleOpenChange(false, true);
  });

  return (
    <OverlayCSP>
      <OverlayAnimationSheet
        styleId="toolcrib-modal-animations-baseui"
        parts={[
          { className: 'ai-modal-overlay', enter: 'ai-fade-in', exit: 'ai-fade-out' },
          { className: 'ai-modal-content', enter: 'ai-scale-in', exit: 'ai-scale-out' },
        ]}
      />
      <ComponentSheet id="toolcrib-modal-nested-recede" css={NESTED_RECEDE_CSS} />
      <BaseDialog.Root open={isOpen} onOpenChange={open => handleOpenChange(open)}>
        {/* render, not a wrapper div: the dialog's trigger semantics
            (aria-haspopup/expanded, focus return on close) land on the
            consumer's own element. */}
        {trigger && <BaseDialog.Trigger {...triggerRenderProps(trigger)} />}
        <BaseDialog.Portal container={container}>
        <PortalBoundary instance={{ subtheme: overrides?.subtheme }}>
          <BaseDialog.Backdrop
            className="ai-modal-overlay"
            style={{
              position: 'fixed',
              ...VIEWPORT_EDGES,
              zIndex,
              background: 'var(--ai-modal-overlay-bg)',
              backdropFilter: 'blur(var(--ai-modal-backdrop-blur))',
              ...modalVars,
            }}
          />
          <BaseDialog.Viewport
            style={{
              position: 'fixed',
              ...VIEWPORT_EDGES,
              zIndex,
              display: 'flex',
              alignItems: align === 'top' ? 'flex-start' : 'center',
              justifyContent: 'center',
              padding: 'var(--ai-padding-lg)',
              paddingTop: align === 'top' ? `calc(10 * (100vh - ${VIEWPORT_INSET.top} - ${VIEWPORT_INSET.bottom}) / 100)` : 'var(--ai-padding-lg)',
            }}
          >
            <BaseDialog.Popup
              {...pickDataAttributes(rest)}
              aria-modal="true"
              data-ai-testid="modal-container"
              data-ai-domain="surface"
              {...surface.attrs}
              className="ai-focus-ring ai-modal-content"
              style={{
                background: surface.background ?? 'var(--ai-color-surface, #ffffff)',
                ...cornerRadius('var(--ai-radius-lg)'),
                border: `${surface.dropEdge ? 'var(--ai-edge-width, thin)' : 'thin'} solid var(--ai-color-border, #e5e7eb)`,
                boxShadow: 'var(--ai-shadow-lg)',
                width,
                height,
                maxWidth: `calc(90 * (100vw - ${VIEWPORT_INSET.left} - ${VIEWPORT_INSET.right}) / 100)`,
                maxHeight: `calc(90 * (100vh - ${VIEWPORT_INSET.top} - ${VIEWPORT_INSET.bottom}) / 100)`,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                position: 'relative',
                zIndex: zIndex + 1,
                contain: 'content',
                // The popup reads --ai-modal-nested-scale-step, so an
                // instance override has to reach it, not just the backdrop.
                ...modalVars,
              }}
            >
              <BaseDialog.Title style={{ display: 'none' }}>{ariaLabel}</BaseDialog.Title>
              <AIErrorBoundary componentName="Modal">
                <InstanceOverrideScope sliceId={modalGrouped.id} groups={overriddenGroups}>
                  {surface.wrap(children)}
                </InstanceOverrideScope>
              </AIErrorBoundary>
            </BaseDialog.Popup>
          </BaseDialog.Viewport>
        </PortalBoundary>
        </BaseDialog.Portal>
      </BaseDialog.Root>
    </OverlayCSP>
  );
};

const ModalHeader: React.FC<ModalSectionProps> = ({ children, ...rest }) => (
  <div
    {...pickDataAttributes(rest)}
    style={{
      padding: 'var(--ai-padding-xl)',
      borderBottom: 'thin solid var(--ai-color-border, #e5e7eb)',
      fontWeight: 'var(--ai-font-weight-bold, 700)',
      fontSize: '1.25rem',
      color: 'var(--ai-color-text, #111827)',
    }}
  >
    {children}
  </div>
);

const ModalBody: React.FC<ModalSectionProps> = ({ children, ...rest }) => (
  <div
    {...pickDataAttributes(rest)}
    style={{
      padding: 'var(--ai-padding-xl)',
      overflowY: 'auto',
      color: 'var(--ai-color-text, #111827)',
      fontSize: '0.875rem',
      flex: 1,
      minHeight: 0,
    }}
  >
    {children}
  </div>
);

const ModalFooter: React.FC<ModalSectionProps> = ({ children, ...rest }) => {
  // Surface mode: the footer paints the level below the panel's, so its rule goes.
  const surface = useOverlayFooterSurface();
  return (
    <div
      {...pickDataAttributes(rest)}
      {...surface?.attrs}
      style={{
        padding: 'var(--ai-padding-xl)',
        borderTop: `${surface ? 'var(--ai-edge-width, thin)' : 'thin'} solid var(--ai-color-border, #e5e7eb)`,
        background: surface?.background ?? 'var(--ai-color-surface-container, #f9fafb)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      {children}
    </div>
  );
};

const ModalActions: React.FC<ModalSectionProps> = ({ children, ...rest }) => (
  <div
    {...pickDataAttributes(rest)}
    style={{
      display: 'flex',
      gap: '0.625rem',
      alignItems: 'center',
      justifyContent: 'flex-end',
    }}
  >
    {children}
  </div>
);

const ModalCloseButton: React.FC<ModalCloseButtonProps> = ({ children = 'Close', ...rest }) => (
  <BaseDialog.Close render={<Button variant="outline" {...pickDataAttributes(rest)} />}>{children}</BaseDialog.Close>
);

/**
 * @manifest Dialog overlay with focus trap, backdrop, and slot composition
 * @manifestCategory Overlays
 */
export const Modal: React.FC<ModalProps> & {
  Header: React.FC<ModalSectionProps>;
  Body: React.FC<ModalSectionProps>;
  Footer: React.FC<ModalSectionProps>;
  Actions: React.FC<ModalSectionProps>;
  CloseButton: React.FC<ModalCloseButtonProps>;
} = /* @__PURE__ */ Object.assign(ModalRoot, {
  Header: /* @__PURE__ */ Object.assign(ModalHeader, { displayName: 'Modal.Header' }),
  Body: /* @__PURE__ */ Object.assign(ModalBody, { displayName: 'Modal.Body' }),
  Footer: /* @__PURE__ */ Object.assign(ModalFooter, { displayName: 'Modal.Footer' }),
  Actions: /* @__PURE__ */ Object.assign(ModalActions, { displayName: 'Modal.Actions' }),
  CloseButton: /* @__PURE__ */ Object.assign(ModalCloseButton, { displayName: 'Modal.CloseButton' }),
  displayName: 'Modal',
});
