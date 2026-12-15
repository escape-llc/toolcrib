'use client';

import React, { type ReactNode, createContext, useContext } from 'react';
import { type PaddingMode, resolveLgPaddingSides, resolvePadding } from '../../theme/padding';
import { type StyleFreeAttributes } from '../../theme/safeProps';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../../theme/instanceScope';
import { OfferInset, useSurfaceContainer } from '../../theme/SurfaceContext';
import { insetPartAttrs, insetPartPadding } from '../../theme/insetPart';
import { appShellGrouped, type AppShellSlicePatch } from './AppShellSlice';

// AppShell.Sidebar draws a divider border on the side facing AppShell.Main
// -- which physical side that is depends entirely on the parent
// AppShell's own `layout` prop, not anything Sidebar knows about itself.
// A small local context, the same shape as this codebase's other
// "component needs contextual awareness of a choice it doesn't own
// itself" cases (LayoutDomainContext, StyleDomainContext), rather than
// threading a prop through. `inRow` is true only inside a sidebar layout,
// where the Sidebar also places itself with flex `order`, so Sidebar and
// Main can be written in either order (#860: row-reverse on the children
// as written put the sidebar on the wrong side when Main came first).
const SidebarPositionContext = /* @__PURE__ */ createContext<{ side: 'left' | 'right'; inRow: boolean }>({ side: 'left', inRow: false });
const SIDEBAR_LEFT = { side: 'left', inRow: true } as const;
const SIDEBAR_RIGHT = { side: 'right', inRow: true } as const;

// The reverse direction of the context above: AppShell.Sidebar's own
// <aside> has always sized itself independently of whatever it contains
// -- a fixed `width` with no idea a <Sidebar> inside it can collapse
// itself down to an icon-only rail. Without this, collapsing <Sidebar>
// only shrinks the nav *inside* the aside, leaving the aside itself at
// its full width and a large dead strip of empty background between the
// now-narrow rail and AppShell.Main (reported directly, from a real
// screenshot). `reportCollapsed` lets a <Sidebar> (or anything else that
// wants to) tell its own ancestor <AppShell.Sidebar> to resize alongside
// it; harmless no-op for a consumer that puts something else entirely
// inside AppShell.Sidebar, or renders <Sidebar> outside of it.
const SidebarCollapseContext = /* @__PURE__ */ createContext<{ reportCollapsed: (collapsed: boolean) => void } | undefined>(undefined);

/**
 * For a component (typically `<Sidebar>`) that wants its own collapsed/
 * expanded state to also resize an ancestor `<AppShell.Sidebar>`, if one
 * is present. Safe to call unconditionally -- resolves to a no-op outside
 * an `<AppShell.Sidebar>`. Exported for a consumer building their own
 * custom collapsible nav rail to plug into the same mechanism `<Sidebar>`
 * itself uses, not just for this toolkit's internal use.
 * @barrelExport
 */
export function useReportSidebarCollapsed(collapsed: boolean): void {
  const ctx = useContext(SidebarCollapseContext);
  React.useEffect(() => {
    ctx?.reportCollapsed(collapsed);
  }, [ctx, collapsed]);
}

// Matches Sidebar.tsx's own COLLAPSED_WIDTH literal -- kept in sync by
// hand (same lightweight pattern as this codebase's other small
// cross-file constants, e.g. e2e/nav.ts's own TAB_GROUP comment) rather
// than importing across component folders for one shared literal.
const SIDEBAR_COLLAPSED_WIDTH = '3.5rem';

/**
 * Props for the root `<AppShell>` container — the full-viewport frame every
 * app built with this toolkit starts from.
 *
 * Slot sub-components: `AppShell.Header`, `AppShell.Sidebar`, `AppShell.Main`.
 */
export interface AppShellProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
  /**
   * `'default'` stacks children vertically (the original behavior).
   * `'sidebar-left'`/`'sidebar-right'` separate out `AppShell.Header` (if
   * present, stays full-width on top) and lay out everything else —
   * `AppShell.Sidebar` and `AppShell.Main`, written in either order — as a
   * row, with the sidebar on the named side.
   * @default 'default'
   */
  layout?: 'default' | 'sidebar-left' | 'sidebar-right';
  /** Per-instance override for Header/Main/Sidebar padding density. Since AppShell is meant to render once, this mostly exists for consistency with other components — the global Theme Editor control is the more typical way to change this. */
  overrides?: AppShellSlicePatch;
}

/** Props for the `<AppShell.Header>` slot. Renders as a `<header>` with themed padding, background, and a bottom border. */
export interface AppShellHeaderProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
  /** Overrides the default padding using the theme padding token scale. */
  paddingMode?: PaddingMode;
}

/** Props for the `<AppShell.Main>` slot. Renders as a `<main>` that fills remaining vertical space. */
export interface AppShellMainProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
  /** Overrides the default padding using the theme padding token scale. */
  paddingMode?: PaddingMode;
}

/** Props for the `<AppShell.Sidebar>` slot. Renders as an `<aside>` with a fixed themed width, only meaningful when the parent `<AppShell>`'s `layout` is `'sidebar-left'`/`'sidebar-right'`. */
export interface AppShellSidebarProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
  /** Overrides the default padding using the theme padding token scale. */
  paddingMode?: PaddingMode;
}

const AppShellRoot: React.FC<AppShellProps> = ({ children, layout = 'default', overrides, ...props }) => {
  const { vars: appShellVars, groups: overriddenGroups } = useInstanceScopedOverrides(appShellGrouped, overrides);
  const scoped = (content: ReactNode) => (
    <InstanceOverrideScope sliceId={appShellGrouped.id} groups={overriddenGroups}>
      {content}
    </InstanceOverrideScope>
  );
  const rootStyle: React.CSSProperties = {
    height: '100vh',
    width: '100vw',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    background: 'var(--ai-color-bg)',
    color: 'var(--ai-color-text)',
    ...appShellVars,
  };

  if (layout === 'default') {
    return (
      <div {...props} style={rootStyle}>
        {scoped(children)}
      </div>
    );
  }

  const childArray = React.Children.toArray(children);
  const headerChild = childArray.find(c => React.isValidElement(c) && c.type === AppShell.Header);
  const bodyChildren = childArray.filter(c => c !== headerChild);

  return (
    <div {...props} style={rootStyle}>
      {scoped(<>
        {headerChild}
        <SidebarPositionContext.Provider value={layout === 'sidebar-left' ? SIDEBAR_LEFT : SIDEBAR_RIGHT}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              flex: '1 1 0px',
              minHeight: 0,
              overflow: 'hidden',
            }}
          >
            {bodyChildren}
          </div>
        </SidebarPositionContext.Provider>
      </>)}
    </div>
  );
};

const AppShellHeader: React.FC<AppShellHeaderProps> = ({ children, paddingMode, ...props }) => {
  // Surface mode: the header takes a level (its content sees the next) and drops its bottom rule.
  const surface = useSurfaceContainer();
  return (
    <header
      {...props}
      {...surface.attrs}
      style={{
        padding: paddingMode ? resolvePadding(paddingMode, 'lg') : 'var(--ai-appshell-header-padding)',
        background: surface.background ?? 'var(--ai-color-surface)',
        borderBottom: `${surface.dropEdge ? 'var(--ai-edge-width, thin)' : 'thin'} solid var(--ai-color-border)`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        // flexWrap + gap, not overflow/nowrap: a header's typical two
        // children (a title block, an actions cluster) each have their own
        // natural content width, and neither this element nor a plain flex
        // row gives either child anywhere to shrink to below that — so at
        // a narrow viewport they don't compress, they overlap. Wrapping
        // instead lets the actions cluster drop to its own line below the
        // title once they no longer fit side by side, which is what a
        // real header needs regardless of what a given consumer puts in
        // it. No visual change for anything that already fits on one line
        // — this only activates once content actually doesn't fit.
        flexWrap: 'wrap',
        gap: '0.75rem',
        flexShrink: 0,
      }}
    >
      {surface.wrap(children)}
    </header>
  );
};

const AppShellMain: React.FC<AppShellMainProps> = ({ children, paddingMode, ...props }) => {
  return (
    <main
      {...props}
      style={{
        flex: '1 1 0px',
        width: '100%',
        // border-box, so width: 100% plus the padding does not overflow the viewport.
        boxSizing: 'border-box',
        minHeight: 0,
        overflow: 'hidden',
        padding: paddingMode ? resolvePadding(paddingMode, 'lg') : 'var(--ai-appshell-main-padding)',
      }}
    >
      {children}
    </main>
  );
};

const AppShellSidebar: React.FC<AppShellSidebarProps> = ({ children, paddingMode, ...props }) => {
  const { side: position, inRow } = useContext(SidebarPositionContext);
  const [collapsed, setCollapsed] = React.useState(false);
  const contextValue = React.useMemo(() => ({ reportCollapsed: setCollapsed }), []);
  // Surface mode: the sidebar takes a level (its content sees the next) and drops its divider.
  const surface = useSurfaceContainer();
  const dividerWidth = surface.dropEdge ? 'var(--ai-edge-width, thin)' : 'thin';
  // A part (surface mode, theme padding): a container directly inside takes the sidebar's inset, see insetFirstPaint.ts.
  const part = surface.level !== null && !paddingMode;
  // Horizontal padding drops to 0 while collapsed, regardless of paddingMode (see below).
  const own = collapsed
    ? { block: '1rem', inline: '0' }
    : paddingMode
      ? resolveLgPaddingSides(paddingMode)
      : { block: 'var(--ai-appshell-sidebar-padding-block)', inline: 'var(--ai-appshell-sidebar-inset)' };

  return (
    <aside
      {...props}
      {...surface.attrs}
      {...insetPartAttrs(part)}
      style={{
        flexShrink: 0,
        order: inRow ? (position === 'left' ? -1 : 1) : undefined,
        // The aside is content-box: when the gate zeroes the inline padding, `--ai-surface-gain` (the inset) adds it
        // back to the width, so the aside and Main do not move.
        width: collapsed ? SIDEBAR_COLLAPSED_WIDTH : part ? 'calc(var(--ai-appshell-sidebar-width) + 2 * var(--ai-surface-gain, 0px))' : 'var(--ai-appshell-sidebar-width)',
        // Same timing as Sidebar's own inner rail (Sidebar.tsx) -- both
        // widths need to animate in lockstep, or the rail visibly outruns
        // (or lags) the aside's own edge during the collapse. Collapsing
        // changes the width and the horizontal padding, so those two are
        // the properties named.
        transitionProperty: 'width, padding',
        transitionDuration: 'var(--ai-duration-normal)',
        transitionTimingFunction: 'var(--ai-easing)',
        overflowX: 'hidden',
        overflowY: 'auto',
        background: surface.background ?? 'var(--ai-color-surface)',
        borderRight: position === 'left' ? `${dividerWidth} solid var(--ai-color-border)` : undefined,
        borderLeft: position === 'right' ? `${dividerWidth} solid var(--ai-color-border)` : undefined,
        // Horizontal padding drops to 0 while collapsed, regardless of
        // paddingMode -- the aside's own content-box width has to equal
        // SIDEBAR_COLLAPSED_WIDTH exactly, matching the fixed collapsed
        // width <Sidebar> itself renders at, or its normal horizontal
        // padding eats into that fixed budget and the inner nav (still
        // its own full COLLAPSED_WIDTH wide) overflows its now-narrower
        // parent -- invisible before this component set overflowX to
        // 'auto' (a barely-there scrollbar was the only sign), a hard
        // right-edge crop on every icon once it became 'hidden' instead
        // (reported directly, from a real screenshot).
        ...insetPartPadding(part, own, collapsed ? '0px' : own.inline),
      }}
    >
      <SidebarCollapseContext.Provider value={contextValue}>{surface.wrap(part ? <OfferInset>{children}</OfferInset> : children)}</SidebarCollapseContext.Provider>
    </aside>
  );
};

/**
 * @manifest Full-viewport root layout frame with Header, Sidebar, and Main slots — the top-level wrapper for an entire app
 * @manifestConstraints Intended to be rendered once, at the root of the component tree
 * @manifestCategory Containers
 * @manifestAntiPatternAvoid Hand-roll a full-viewport app layout frame with header/sidebar/main regions and manual sidebar-collapse state
 * @manifestAntiPatternInstead Use `<AppShell layout="sidebar-left"|"sidebar-right">` + `<AppShell.Sidebar>` — icon-only collapse and the correct divider border side come for free
 * @manifestAntiPatternDetect Grep for a full-viewport wrapper (`100vh`, `100dvh`, `position: fixed` on a root layout) containing a `<header>`, `<nav>` or `<aside>` plus a boolean for sidebar collapse; read each match
 */
export const AppShell: React.FC<AppShellProps> & {
  Header: React.FC<AppShellHeaderProps>;
  Main: React.FC<AppShellMainProps>;
  Sidebar: React.FC<AppShellSidebarProps>;
} = /* @__PURE__ */ Object.assign(AppShellRoot, {
  Header: /* @__PURE__ */ Object.assign(AppShellHeader, { displayName: 'AppShell.Header' }),
  Main: /* @__PURE__ */ Object.assign(AppShellMain, { displayName: 'AppShell.Main' }),
  Sidebar: /* @__PURE__ */ Object.assign(AppShellSidebar, { displayName: 'AppShell.Sidebar' }),
  displayName: 'AppShell',
});
