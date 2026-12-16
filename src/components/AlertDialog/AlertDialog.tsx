'use client';

// AlertDialog on Base UI's AlertDialog (#670, #696). Base UI's AlertDialog
// root hard-disables pointer dismissal, which is this component's whole
// contract: no light dismiss, Escape still cancels. Portal container,
// stacked z-index, CSP nonce and enter/exit keyframes come from the shared
// overlay layer (../Overlay/baseui/overlayLayer), as for Modal.
import React, { useState, type ReactNode, type ReactElement } from 'react';
import { AlertDialog as BaseAlertDialog } from '@base-ui/react/alert-dialog';
import { aiBus } from '../../eventBus/eventBus';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { cornerRadius } from '../../theme/ruleReads';
import { useAIEvent } from '../../eventBus/useAIEvent';
import { useOwnEmit } from '../../eventBus/useOwnEmit';
import { AIErrorBoundary } from '../ErrorBoundary/AIErrorBoundary';
import { useStableId } from '../shared/useStableId';
import { PortalBoundary } from '../../theme/portalBoundary';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../../theme/instanceScope';
import { useSurfaceOverlay, useOverlayFooterSurface } from '../../theme/SurfaceContext';
import { type SubthemeName } from '../../theme/subtheme';
import { Button } from '../Form/FormComponents';
import { VIEWPORT_EDGES, VIEWPORT_INSET } from '../../theme/viewport';
import { OverlayAnimationSheet, OverlayCSP, triggerRenderProps, useOverlayLayer } from '../Overlay/baseui/overlayLayer';
import { alertDialogGrouped, type AlertDialogSlicePatch } from './AlertDialogSlice';

/**
 * Props for the `<AlertDialog>` blocking confirmation dialog.
 *
 * Slot sub-components: `AlertDialog.Header`, `AlertDialog.Body`,
 * `AlertDialog.Footer`, `AlertDialog.Actions`, `AlertDialog.Cancel`,
 * `AlertDialog.Action`.
 *
 * Unlike `<Modal>`, this cannot be dismissed by clicking outside it: Base
 * UI's AlertDialog root disables pointer dismissal and doesn't expose the
 * option. Escape still closes it, matching a native browser confirm
 * dialog's own Esc-to-cancel convention. Reserve this for interruptions
 * that require an explicit decision (e.g. "Delete this record?"), not
 * general-purpose content — use `<Modal>` for that.
 * AlertDialogs can be opened programmatically via `aiBus.openAlertDialog(id)`
 * without managing state.
 */
export interface AlertDialogProps extends DataAttributes {
  /** Unique identifier used for event bus targeting (e.g. `aiBus.openAlertDialog('confirm-delete')`). Auto-generated if omitted. */
  id?: string;
  /**
   * Element that opens the dialog on click; the dialog manages open/close state automatically.
   * It becomes the trigger itself, not a child of a wrapper: it receives the trigger's props, ARIA and ref, and focus returns to it on close, so it must be a native element or a component that forwards props and a ref to its DOM node (toolcrib's `<Button>` and `<Tooltip>` both do). A non-`<button>` native element gets `role="button"` and keyboard activation automatically.
   */
  trigger?: ReactElement;
  /** Slot content rendered inside the dialog. Use `AlertDialog.Header`, `AlertDialog.Body`, etc. */
  children: ReactNode;
  /** Controlled open state. When provided, the component becomes fully controlled. */
  isOpen?: boolean;
  /** Callback fired when the dialog opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /**
   * Width of the dialog panel.
   * @default '25rem' (400px at 16px base)
   */
  width?: string;
  /**
   * Z-index layer. Uses the toolkit's Z_INDEX.MODAL tier by default. An
   * intentional escape hatch, not guarded against an arbitrary/conflicting
   * value -- most consumers should never need it. See Modal's identical
   * prop for the tie-breaking behavior when two instances share a default.
   * @default Z_INDEX.MODAL (200)
   */
  zIndex?: number;
  /**
   * Accessible name announced by screen readers when the dialog opens.
   * Always visually hidden, matching `Modal`'s `aria-label` — set this
   * explicitly (typically matching your `AlertDialog.Header` text) for a
   * meaningful announcement.
   * @default 'Confirm Action'
   */
  'aria-label'?: string;
  /** Per-instance overrides for backdrop blur and overlay darkness. */
  overrides?: AlertDialogSlicePatch & { subtheme?: SubthemeName };
}

/** Props for the `<AlertDialog.Header>`, `.Body`, `.Footer` and `.Actions` slots. */
export interface AlertDialogSectionProps extends DataAttributes {
  children: ReactNode;
}

/** Props for the `<AlertDialog.Cancel>` slot. */
export interface AlertDialogCancelProps extends DataAttributes {
  children?: ReactNode;
}

/** Props for the `<AlertDialog.Action>` slot. */
export interface AlertDialogActionProps extends DataAttributes {
  children?: ReactNode;
  onClick?: () => void;
}

const AlertDialogRoot: React.FC<AlertDialogProps> = ({
  id: propId,
  trigger,
  children,
  isOpen: externalIsOpen,
  onOpenChange,
  width = '25rem',
  zIndex: zIndexProp,
  'aria-label': ariaLabel = 'Confirm Action',
  overrides,
  ...rest
}) => {
  const id = useStableId(propId, 'alertdialog');
  const { container, zIndex } = useOverlayLayer('MODAL', zIndexProp);
  const { vars: alertDialogVars, groups: overriddenGroups } = useInstanceScopedOverrides(alertDialogGrouped, overrides);
  // Surface mode (from React context, so the portal follows): level 2, no border.
  const surface = useSurfaceOverlay();
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = externalIsOpen !== undefined ? externalIsOpen : internalIsOpen;

  // Own emissions are marked so the listeners below skip their echo (#705).
  const { emitOwn, isOwnEcho } = useOwnEmit();
  const handleOpenChange = (open: boolean, fromBus = false) => {
    if (externalIsOpen === undefined) {
      setInternalIsOpen(open);
    }
    if (onOpenChange) {
      onOpenChange(open);
    }
    if (!fromBus) emitOwn(() => aiBus.emit(open ? 'alertdialog:shown' : 'alertdialog:hidden', { id }));
  };

  useAIEvent('alertdialog:shown', e => {
    if (e.id === id && !isOpen && !isOwnEcho()) handleOpenChange(true, true);
  });

  useAIEvent('alertdialog:hidden', e => {
    if (e.id === id && isOpen && !isOwnEcho()) handleOpenChange(false, true);
  });

  return (
    <OverlayCSP>
      <OverlayAnimationSheet
        styleId="toolcrib-alertdialog-animations"
        parts={[
          { className: 'ai-alertdialog-overlay', enter: 'ai-fade-in', exit: 'ai-fade-out' },
          { className: 'ai-alertdialog-content', enter: 'ai-scale-in', exit: 'ai-scale-out' },
        ]}
      />
      <BaseAlertDialog.Root open={isOpen} onOpenChange={open => handleOpenChange(open)}>
        {/* render, not a wrapper div: trigger semantics and focus return
            land on the consumer's own element (see Modal). */}
        {trigger && <BaseAlertDialog.Trigger {...triggerRenderProps(trigger)} />}
        <BaseAlertDialog.Portal container={container}>
        <PortalBoundary instance={{ subtheme: overrides?.subtheme }}>
          <BaseAlertDialog.Backdrop
            className="ai-alertdialog-overlay"
            style={{
              position: 'fixed',
              ...VIEWPORT_EDGES,
              zIndex,
              background: 'var(--ai-alertdialog-overlay-bg)',
              backdropFilter: 'blur(var(--ai-alertdialog-backdrop-blur))',
              ...alertDialogVars,
            }}
          />
          <BaseAlertDialog.Viewport
            style={{
              position: 'fixed',
              ...VIEWPORT_EDGES,
              zIndex,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 'var(--ai-padding-lg)',
            }}
          >
            <BaseAlertDialog.Popup
              {...pickDataAttributes(rest)}
              aria-modal="true"
              data-ai-testid="alertdialog-container"
              data-ai-domain="surface"
              {...surface.attrs}
              className="ai-focus-ring ai-alertdialog-content"
              style={{
                background: surface.background ?? 'var(--ai-color-surface, #ffffff)',
                ...cornerRadius('var(--ai-radius-lg)'),
                border: `${surface.dropEdge ? 'var(--ai-edge-width, thin)' : 'thin'} solid var(--ai-color-border, #e5e7eb)`,
                boxShadow: 'var(--ai-shadow-lg)',
                width,
                maxWidth: `calc(90 * (100vw - ${VIEWPORT_INSET.left} - ${VIEWPORT_INSET.right}) / 100)`,
                maxHeight: `calc(90 * (100vh - ${VIEWPORT_INSET.top} - ${VIEWPORT_INSET.bottom}) / 100)`,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                position: 'relative',
                zIndex: zIndex + 1,
                // See Modal.tsx: the same self-contained dialog-panel shape.
                contain: 'content',
                // The popup reads the overridden variables too, not just the backdrop.
                ...alertDialogVars,
              }}
            >
              <BaseAlertDialog.Title style={{ display: 'none' }}>{ariaLabel}</BaseAlertDialog.Title>
              <AIErrorBoundary componentName="AlertDialog">
                <InstanceOverrideScope sliceId={alertDialogGrouped.id} groups={overriddenGroups}>
                  {children}
                </InstanceOverrideScope>
              </AIErrorBoundary>
            </BaseAlertDialog.Popup>
          </BaseAlertDialog.Viewport>
        </PortalBoundary>
        </BaseAlertDialog.Portal>
      </BaseAlertDialog.Root>
    </OverlayCSP>
  );
};

const AlertDialogHeader: React.FC<AlertDialogSectionProps> = ({ children, ...rest }) => (
  <div
    {...pickDataAttributes(rest)}
    style={{
      padding: 'var(--ai-padding-xl)',
      borderBottom: 'thin solid var(--ai-color-border, #e5e7eb)',
      fontWeight: 'var(--ai-font-weight-bold, 700)',
      fontSize: '1.125rem',
      color: 'var(--ai-color-text, #111827)',
    }}
  >
    {children}
  </div>
);

const AlertDialogBody: React.FC<AlertDialogSectionProps> = ({ children, ...rest }) => (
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

const AlertDialogFooter: React.FC<AlertDialogSectionProps> = ({ children, ...rest }) => {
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

const AlertDialogActions: React.FC<AlertDialogSectionProps> = ({ children, ...rest }) => (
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

const AlertDialogCancel: React.FC<AlertDialogCancelProps> = ({ children = 'Cancel', ...rest }) => (
  <BaseAlertDialog.Close render={<Button variant="outline" {...pickDataAttributes(rest)} />}>{children}</BaseAlertDialog.Close>
);

// Close merges its own click handler with the Button's, so the consumer's
// onClick runs and the dialog closes. There's no separate "confirm" state:
// AlertDialog only closes on an explicit choice (Cancel, Action, Escape),
// never a timer or swipe.
const AlertDialogAction: React.FC<AlertDialogActionProps> = ({ children = 'Confirm', onClick, ...rest }) => (
  <BaseAlertDialog.Close render={<Button variant="danger" {...pickDataAttributes(rest)} onClick={onClick} />}>{children}</BaseAlertDialog.Close>
);

/**
 * @manifest Blocking confirmation dialog that cannot be light-dismissed — for destructive/irreversible actions
 * @manifestCategory Overlays
 */
export const AlertDialog: React.FC<AlertDialogProps> & {
  Header: React.FC<AlertDialogSectionProps>;
  Body: React.FC<AlertDialogSectionProps>;
  Footer: React.FC<AlertDialogSectionProps>;
  Actions: React.FC<AlertDialogSectionProps>;
  Cancel: React.FC<AlertDialogCancelProps>;
  Action: React.FC<AlertDialogActionProps>;
} = /* @__PURE__ */ Object.assign(AlertDialogRoot, {
  Header: /* @__PURE__ */ Object.assign(AlertDialogHeader, { displayName: 'AlertDialog.Header' }),
  Body: /* @__PURE__ */ Object.assign(AlertDialogBody, { displayName: 'AlertDialog.Body' }),
  Footer: /* @__PURE__ */ Object.assign(AlertDialogFooter, { displayName: 'AlertDialog.Footer' }),
  Actions: /* @__PURE__ */ Object.assign(AlertDialogActions, { displayName: 'AlertDialog.Actions' }),
  Cancel: /* @__PURE__ */ Object.assign(AlertDialogCancel, { displayName: 'AlertDialog.Cancel' }),
  Action: /* @__PURE__ */ Object.assign(AlertDialogAction, { displayName: 'AlertDialog.Action' }),
  displayName: 'AlertDialog',
});
