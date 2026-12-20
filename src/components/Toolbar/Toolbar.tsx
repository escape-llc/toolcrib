'use client';

import React, { type ReactNode, createContext, useContext } from 'react';
import { Toolbar as BaseToolbar } from '@base-ui/react/toolbar';
import { type PaddingMode, resolvePadding } from '../../theme/padding';
import { type MarginMode } from '../../theme/margin';
import { type CornerRadiusMode, resolveRadius } from '../../theme/radius';
import { type StyleFreeAttributes, type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { cornerRadius } from '../../theme/ruleReads';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../../theme/instanceScope';
import { toolbarGrouped, type ToolbarSlicePatch } from './ToolbarSlice';
import { Button, type ButtonProps } from '../Form/FormComponents';
import { TooltipGroup } from '../Tooltip/Tooltip';

/**
 * Not exported — purely internal plumbing so `Toolbar.Left`/`.Center`/
 * `.Right`/`.Separator` (each its own component, rendered as arbitrary
 * `children` rather than known to `Toolbar` by literal type) can read the
 * orientation their parent `<Toolbar>` was given, the same "no prop-drilling"
 * shape `StyleDomainContext`/`LayoutDomainContext` already use elsewhere in
 * the toolkit for this exact kind of parent-configures-descendants need.
 */
const ToolbarOrientationContext = /* @__PURE__ */ createContext<'horizontal' | 'vertical'>('horizontal');

/**
 * Props for the `<Toolbar>` horizontal container.
 *
 * Slot sub-components: `Toolbar.Left`, `Toolbar.Center`, `Toolbar.Right`.
 * Opt-in sub-components for arrow-key roving navigation between actions:
 * `Toolbar.Button`, `Toolbar.Separator`.
 */
// `dir` omitted: toolcrib has no RTL story elsewhere to make exposing it
// meaningful yet.
export interface ToolbarProps extends Omit<StyleFreeAttributes<HTMLDivElement>, 'dir'> {
  children: ReactNode;
  /** Override padding using the theme padding token scale. */
  paddingMode?: PaddingMode;
  /** Override margin using the theme margin token scale (unused, reserved). */
  marginMode?: MarginMode;
  /** Override corner radius using the theme radius token scale. */
  cornerRadiusMode?: CornerRadiusMode;
  /**
   * Arrow-key axis for the roving-tabindex group the toolbar root
   * establishes. Only affects children rendered via `<Toolbar.Button>` —
   * arbitrary children (a plain `<Button>`, a `<Select>`, a `<Tooltip>`
   * trigger) never joined the group in the first place, so they keep normal
   * tab order regardless of this setting.
   * @default 'horizontal'
   */
  orientation?: 'horizontal' | 'vertical';
  /** Per-instance override for the gap within each slot (`Toolbar.Left`/`.Center`/`.Right`). */
  overrides?: ToolbarSlicePatch;
}

/** Props for Toolbar slot sub-components (`Toolbar.Left`, `Toolbar.Center`, `Toolbar.Right`). */
export interface ToolbarSlotProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
}

/** Props for the `<Toolbar.Separator>` slot. */
export interface ToolbarSeparatorProps extends DataAttributes {}

const ToolbarRoot: React.FC<ToolbarProps> = ({ children, paddingMode, marginMode, cornerRadiusMode, orientation = 'horizontal', overrides, ...props }) => {
  const { vars: toolbarVars, groups: overriddenGroups } = useInstanceScopedOverrides(toolbarGrouped, overrides);
  return (
    // Base UI's Toolbar.Root: a div with role="toolbar" plus the roving-focus
    // context that `Toolbar.Button` below participates in.
    // Existing arbitrary children (this component's whole point — a plain
    // Button, a Select, a Tooltip-wrapped trigger, a bare <span>) never
    // register with that group, so they're entirely unaffected; only
    // children explicitly authored as `<Toolbar.Button>` get roving nav.
    <BaseToolbar.Root
      orientation={orientation}
      {...props}
      style={{
        display: 'flex',
        flexDirection: orientation === 'vertical' ? 'column' : 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        boxSizing: 'border-box',
        gap: 'var(--ai-margin-gap)',
        padding: paddingMode ? resolvePadding(paddingMode, 'sm') : undefined,
        ...(cornerRadiusMode ? cornerRadius(resolveRadius(cornerRadiusMode)) : {}),
        ...toolbarVars,
      }}
    >
      {/* Tooltips anywhere in the toolbar form one group (#739): sweeping
          across icon buttons opens each tooltip instantly after the first. */}
      <ToolbarOrientationContext.Provider value={orientation}>
        <InstanceOverrideScope sliceId={toolbarGrouped.id} groups={overriddenGroups}>
          <TooltipGroup>{children}</TooltipGroup>
        </InstanceOverrideScope>
      </ToolbarOrientationContext.Provider>
    </BaseToolbar.Root>
  );
};

const ToolbarLeft: React.FC<ToolbarSlotProps> = ({ children, ...props }) => {
  const orientation = useContext(ToolbarOrientationContext);
  return (
    <div
      {...props}
      style={{
        display: 'flex',
        flexDirection: orientation === 'vertical' ? 'column' : 'row',
        alignItems: 'center',
        gap: 'var(--ai-toolbar-slot-gap)',
        justifyContent: 'flex-start',
        flexShrink: 0,
      }}
    >
      {children}
    </div>
  );
};

const ToolbarCenter: React.FC<ToolbarSlotProps> = ({ children, ...props }) => {
  const orientation = useContext(ToolbarOrientationContext);
  return (
    <div
      {...props}
      style={{
        display: 'flex',
        flexDirection: orientation === 'vertical' ? 'column' : 'row',
        alignItems: 'center',
        gap: 'var(--ai-toolbar-slot-gap)',
        justifyContent: 'center',
        flex: 1,
      }}
    >
      {children}
    </div>
  );
};

const ToolbarRight: React.FC<ToolbarSlotProps> = ({ children, ...props }) => {
  const orientation = useContext(ToolbarOrientationContext);
  return (
    <div
      {...props}
      style={{
        display: 'flex',
        flexDirection: orientation === 'vertical' ? 'column' : 'row',
        alignItems: 'center',
        gap: 'var(--ai-toolbar-slot-gap)',
        justifyContent: 'flex-end',
        flexShrink: 0,
        // 'auto' margin consumes leftover space along the flex container's
        // MAIN axis, which flips with flexDirection — marginLeft pushes to
        // the end of a row, but does nothing useful in a column (that's the
        // cross axis there); marginTop is the column equivalent.
        marginLeft: orientation === 'vertical' ? undefined : 'auto',
        marginTop: orientation === 'vertical' ? 'auto' : undefined,
      }}
    >
      {children}
    </div>
  );
};

/**
 * Opt-in `<Button>` that joins the toolbar's roving-tabindex group — arrow
 * keys move focus between every `<Toolbar.Button>` in the bar instead of
 * each one taking its own Tab stop. Composed via Base UI's `render` prop,
 * so it's toolcrib's actual `<Button>` underneath — same variants/sizes/
 * icons, not a reimplementation — with roving focus layered on top.
 *
 * forwardRef, not a plain function component — a very natural composition
 * is wrapping this in `<Tooltip>` for an icon-only toolbar action, and
 * Tooltip's trigger needs a ref-forwarding child (same requirement, same
 * reasoning, as `Button`'s own forwardRef). Base UI merges this forwarded
 * ref with its own internal one, so both the outer Tooltip and the
 * roving-focus group get a working ref to the same real `<button>` node.
 */
const ToolbarButton = /* @__PURE__ */ React.forwardRef<HTMLButtonElement, ButtonProps>(({ children, ...buttonProps }, ref) => (
  <BaseToolbar.Button render={<Button {...buttonProps}>{children}</Button>} ref={ref} />
));

/**
 * Divider between toolbar sections — a vertical line in a horizontal
 * toolbar, a horizontal line in a vertical one. Skipped automatically by
 * roving arrow-key navigation. Thickness reads `--ai-separator-thickness`,
 * not a hardcoded value, so it responds to the same Theme Editor control
 * (and any instance/domain override) the standalone `<Separator>` does —
 * The toolbar's own `BaseToolbar.Separator` is still required over reusing
 * `<Separator>` directly (it participates in the roving-focus group's
 * skip-on-navigate behavior), but that's a structural reason, not a reason
 * for the thickness *value* to diverge from the rest of the toolkit.
 */
const ToolbarSeparator: React.FC<ToolbarSeparatorProps> = props => {
  const orientation = useContext(ToolbarOrientationContext);
  const thickness = 'var(--ai-separator-thickness)';
  return (
    <BaseToolbar.Separator
      {...pickDataAttributes(props)}
      style={
        orientation === 'vertical'
          ? { height: thickness, width: '100%', background: 'var(--ai-color-border)', margin: '0.125rem 0', flexShrink: 0 }
          : { width: thickness, alignSelf: 'stretch', background: 'var(--ai-color-border)', margin: '0 0.125rem', flexShrink: 0 }
      }
    />
  );
};

/**
 * @manifest Horizontal action bar with left/center/right slot areas
 * @manifestCategory Layout Primitives
 * @manifestChildren Toolbar.Left, Toolbar.Center, Toolbar.Right, Toolbar.Button, Toolbar.Separator
 */
export const Toolbar: React.FC<ToolbarProps> & {
  Left: React.FC<ToolbarSlotProps>;
  Center: React.FC<ToolbarSlotProps>;
  Right: React.FC<ToolbarSlotProps>;
  Button: React.ForwardRefExoticComponent<ButtonProps & React.RefAttributes<HTMLButtonElement>>;
  Separator: React.FC<ToolbarSeparatorProps>;
} = /* @__PURE__ */ Object.assign(ToolbarRoot, {
  Left: /* @__PURE__ */ Object.assign(ToolbarLeft, { displayName: 'Toolbar.Left' }),
  Center: /* @__PURE__ */ Object.assign(ToolbarCenter, { displayName: 'Toolbar.Center' }),
  Right: /* @__PURE__ */ Object.assign(ToolbarRight, { displayName: 'Toolbar.Right' }),
  Button: /* @__PURE__ */ Object.assign(ToolbarButton, { displayName: 'Toolbar.Button' }),
  Separator: /* @__PURE__ */ Object.assign(ToolbarSeparator, { displayName: 'Toolbar.Separator' }),
  displayName: 'Toolbar',
});
