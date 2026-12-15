'use client';

import React, { useState, type ReactNode } from 'react';
import { Collapsible as BaseCollapsible } from '@base-ui/react/collapsible';
import { aiBus } from '../../eventBus/eventBus';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { useAIEvent } from '../../eventBus/useAIEvent';
import { useOwnEmit } from '../../eventBus/useOwnEmit';
import { useStableId } from '../shared/useStableId';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../../theme/instanceScope';
import { ComponentSheet } from '../../theme/styleWriter';
import { CONTROL_RESET, cornerRadius, paintBg } from '../../theme/ruleReads';
import { collapsibleGrouped, type CollapsibleSlicePatch } from './CollapsibleSlice';

const COLLAPSIBLE_STYLE_ID = 'toolcrib-collapsible-styles';

// The expand/collapse animation needs a *different* keyframe depending on
// [data-open]/[data-closed] (Base UI, #702), which an inline style.animation
// can't express (its value doesn't change between renders just because a
// data-attribute did, so the browser never restarts it) -- only a real
// stylesheet rule reacting to the attribute change can. The open half is in
// collapsibleFirstPaint.ts.
const COLLAPSIBLE_CSS = `
    @keyframes ai-collapsible-slide-up {
      from { height: var(--collapsible-panel-height); opacity: 1; }
      to { height: 0; opacity: 0; }
    }
    .ai-collapsible-content {
      /* Keyframe-driven: the theme-wide transition rule would give Base UI a second animation type to detect on this panel (it warns, and has to guess which one to wait on). */
      transition: none;
    }
    .ai-collapsible-content[data-closed] {
      animation: ai-collapsible-slide-up var(--ai-duration-normal) var(--ai-easing-emphasized);
    }
`;

/**
 * Props for the `<Collapsible>` single expand/collapse panel.
 *
 * For a data-driven set of multiple panels, use `<Accordion>` instead —
 * this is for a single standalone disclosure (e.g. "Show more options"),
 * controllable via `aiBus` the same way `<Modal>`/`<Drawer>` are.
 */
export interface CollapsibleProps extends DataAttributes {
  /** Unique identifier for event bus targeting. Auto-generated if omitted. */
  id?: string;
  /** Clickable header content that toggles the panel. */
  trigger: ReactNode;
  /** Panel content, shown when open. */
  children: ReactNode;
  /** Initial open state (uncontrolled). @default false */
  defaultOpen?: boolean;
  /** Controlled open state. When provided, the component becomes fully controlled. */
  isOpen?: boolean;
  /** Callback fired when the panel opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** If true, the trigger is non-interactive and the panel can't be toggled. */
  disabled?: boolean;
  /** Per-instance override for header/content padding. */
  overrides?: CollapsibleSlicePatch;
}

/**
 * @manifest Single expand/collapse content panel — see Accordion for a data-driven set of panels
 * @manifestCategory Containers
 */
export const Collapsible: React.FC<CollapsibleProps> = ({
  id: propId,
  trigger,
  children,
  defaultOpen = false,
  isOpen: externalIsOpen,
  onOpenChange,
  disabled = false,
  overrides,
  ...rest
}) => {
  const id = useStableId(propId, 'collapsible');
  const { vars: collapsibleVars, groups: overriddenGroups } = useInstanceScopedOverrides(collapsibleGrouped, overrides);
  const [internalIsOpen, setInternalIsOpen] = useState(defaultOpen);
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
    if (!fromBus) {
      emitOwn(() => aiBus.emit(open ? 'collapsible:opened' : 'collapsible:closed', { id }));
    }
  };

  useAIEvent('collapsible:opened', e => {
    if (e.id === id && !isOpen && !isOwnEcho()) handleOpenChange(true, true);
  });
  useAIEvent('collapsible:closed', e => {
    if (e.id === id && isOpen && !isOwnEcho()) handleOpenChange(false, true);
  });

  return (
    <>
    <ComponentSheet id={COLLAPSIBLE_STYLE_ID} css={COLLAPSIBLE_CSS} />
    <BaseCollapsible.Root
      {...pickDataAttributes(rest)}
      open={isOpen}
      onOpenChange={open => handleOpenChange(open)}
      disabled={disabled}
      style={{ width: '100%', ...collapsibleVars }}
    >
      <InstanceOverrideScope sliceId={collapsibleGrouped.id} groups={overriddenGroups}>
      <BaseCollapsible.Trigger
        className="ai-btn"
        style={{
          ...CONTROL_RESET,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          boxSizing: 'border-box',
          padding: 'var(--ai-collapsible-header-padding)',
          ...cornerRadius('var(--ai-radius-md)'),
          background: paintBg('var(--ai-color-surface-container, #f9fafb)'),
          fontWeight: 'var(--ai-font-weight-semibold, 600)',
          fontSize: '0.9rem',
          color: 'var(--ai-color-text, #111827)',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.6 : 1,
          // No inline outline or transition -- .ai-btn's own shared rule
          // (interactionStyles.ts) declares both (issue #411).
          ['--ai-btn-bg' as string]: 'var(--ai-color-surface-container, #f9fafb)',
        }}
      >
        <span>{trigger}</span>
        <span
          style={{
            fontSize: '0.75rem',
            color: 'var(--ai-color-text-muted, #6b7280)',
            transform: isOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform var(--ai-duration-fast) var(--ai-easing)',
          }}
        >
          ▼
        </span>
      </BaseCollapsible.Trigger>

      <BaseCollapsible.Panel
        className="ai-collapsible-content"
        style={{
          // No padding/font styling directly here, deliberately — this is
          // the element injectCollapsibleStyles' keyframes actually animate
          // the `height` of, and CSS floors a box's rendered height at its
          // own padding+border sum regardless of box-sizing. Accordion hit
          // exactly this padding-on-the-animated-element bug for real (a
          // measured discrete snap at the end of every collapse — see
          // Accordion.tsx's own comment for the full mechanism); keeping
          // padding on the inner wrapper below instead avoids it here too.
          contain: 'content',
        }}
      >
        <div
          style={{
            padding: 'var(--ai-collapsible-content-padding)',
            fontSize: '0.875rem',
            color: 'var(--ai-color-text, #111827)',
          }}
        >
          {children}
        </div>
      </BaseCollapsible.Panel>
      </InstanceOverrideScope>
    </BaseCollapsible.Root>
    </>
  );
};
