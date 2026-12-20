'use client';

import { createContext, useContext, useMemo, type CSSProperties, type ReactNode } from 'react';
import { defaultParameters, type Separation } from './defaultParameters';
import { type Level } from './contrastDomainName';
import {
  type InsetOffer,
  type Painted,
  type SurfaceState,
  containerChild,
  containerMode,
  containerPaint,
  levelAtDepth,
  levelBackground,
  nextLevel,
  overlayFooterPaint,
  overlayPaint,
  paintedAttrs,
  paintedBackground,
  paintedDropsEdge,
  paintedLevel,
  regionState,
  rootSurface,
} from './surfaceDomain';

export { levelAtDepth, levelBackground, nextLevel };

/**
 * What a component can read about how its region separates containers.
 * @barrelExport
 */
export interface SurfaceInfo {
  /** `border` draws container lines (the original look); `surface` drops them and tells containers apart by their surface level. */
  separation: Separation;
  /** How many surface-mode containers are above this point since the region started (0 at the start). The next container's level is `min(depth + 1, 3)`. */
  depth: number;
}

export const SurfaceStateContext = /* @__PURE__ */ createContext<SurfaceState | null>(null);

/**
 * Whether the nearest enclosing part (Card content, the sidebar) offers its inset to the container directly inside
 * it (`JointState.inset`). A part provides `offered`; a container or a region resets it. The CSS gate takes the
 * offer up, so nothing reads this in React except the portal boundary, which starts a portaled overlay at `none`.
 */
export const InsetOfferContext = /* @__PURE__ */ createContext<InsetOffer>('none');

/** The outermost state: the theme's separation, no container above. Read at call time so `defaultParameters` stays the one fallback source. */
export const rootState = (): SurfaceState => rootSurface(defaultParameters.separation);

function useSurfaceState(): SurfaceState {
  return useContext(SurfaceStateContext) ?? rootState();
}

/**
 * Carries the theme's `separation` to the components below it. `ThemeProvider` renders this; it is not part of
 * the public surface. React context only, so portaled overlays see it too.
 */
export function ThemeSeparationProvider({ separation, children }: { separation: Separation; children: ReactNode }) {
  const value = useMemo<SurfaceState>(() => rootSurface(separation), [separation]);
  return <SurfaceStateContext.Provider value={value}>{children}</SurfaceStateContext.Provider>;
}

/** A part's offer: the containers directly inside see `offered` (`JointState.inset`). */
export function OfferInset({ children }: { children: ReactNode }) {
  return <InsetOfferContext.Provider value="offered">{children}</InsetOfferContext.Provider>;
}

export interface SurfaceProviderProps {
  /** The separation of this region. Omitted: inherits the enclosing one (the theme's, unless a region above set it). An invalid value resolves to the default. */
  separation?: Separation;
  children: ReactNode;
}

/**
 * Starts a region: sets its `separation` (React context only, renders no element and sets no attribute or
 * variable) and restarts the surface levels at 0, so the region's first container is level 1. Context, not a
 * CSS variable, so portaled popups and modals follow it.
 * @barrelExport
 */
export function SurfaceProvider({ separation, children }: SurfaceProviderProps) {
  const parent = useSurfaceState();
  // Inside a bordered container the region's own first container keeps its border.
  const { separation: parentSeparation, bordered: parentBordered } = parent;
  const value = useMemo<SurfaceState>(
    () => regionState({ ...rootSurface(parentSeparation), bordered: parentBordered }, separation),
    [parentSeparation, parentBordered, separation],
  );
  return (
    <SurfaceStateContext.Provider value={value}>
      <InsetOfferContext.Provider value="none">{children}</InsetOfferContext.Provider>
    </SurfaceStateContext.Provider>
  );
}

/**
 * The separation and depth at this point of the tree: the nearest `SurfaceProvider`'s region, else the theme's
 * setting, at depth 0.
 * @barrelExport
 */
export function useSurface(): SurfaceInfo {
  const { separation, depth } = useSurfaceState();
  return useMemo(() => ({ separation, depth }), [separation, depth]);
}

export interface SurfaceContainerOptions {
  /** False for a component that is not a container in this case (a transparent Block): it passes through untouched. @default true */
  container?: boolean;
  /** The instance asked for a border line (a prop or `overrides`): it keeps it, takes no level and does not step the depth. @default false */
  explicitBorder?: boolean;
  /** In border mode, whether this container draws a line (so a surface region below it keeps its first edge). @default true */
  drawsBorder?: boolean;
}

export interface SurfaceContainer {
  /** The surface level (1 to 3) this container paints, or `null` when it paints no level (border mode, an explicit border, a non-container). */
  level: Level | null;
  /** True when the container's edge is dropped (surface mode, a level, and not the region's kept first edge). */
  dropEdge: boolean;
  /** `data-ai-domain` and `data-ai-edge` for the painting element; empty when the container paints no level. Derived from `painted`. */
  attrs: ReturnType<typeof paintedAttrs>;
  /** The inline background that paints the level, or `undefined`. Derived from `painted`. */
  background: string | undefined;
  /** What the container paints: the one source `level`, `dropEdge`, `attrs` and `background` are derived from. */
  painted: Painted;
  /** Wraps the container's content so it sees the next depth. A no-op when nothing changes. */
  wrap: (children: ReactNode) => ReactNode;
}

/** The container fields that are derived from what it paints, so they cannot disagree. */
function fromPainted(painted: Painted): Pick<SurfaceContainer, 'level' | 'dropEdge' | 'attrs' | 'background' | 'painted'> {
  return {
    level: paintedLevel(painted),
    dropEdge: paintedDropsEdge(painted),
    attrs: paintedAttrs(painted),
    background: paintedBackground(painted),
    painted,
  };
}

/**
 * What a container component needs in surface mode. In `border` mode (and for a container that kept an explicit
 * border) it changes nothing for the container itself. In `surface` mode the container takes the level for its
 * depth, drops its edge (unless it is the first container of a region started inside a bordered container) and
 * its content sees the next depth.
 */
export function useSurfaceContainer(options: SurfaceContainerOptions = {}): SurfaceContainer {
  const state = useSurfaceState();
  const { depth, keepFirst } = state;

  // Only these decide the child context, so a memoized value is stable across renders.
  const mode = containerMode(state, options);
  const childValue = useMemo<SurfaceState | null>(() => containerChild(mode, depth), [mode, depth]);

  const wrap = (children: ReactNode): ReactNode =>
    childValue ? (
      <SurfaceStateContext.Provider value={childValue}>
        <InsetOfferContext.Provider value="none">{children}</InsetOfferContext.Provider>
      </SurfaceStateContext.Provider>
    ) : (
      children
    );

  return { ...fromPainted(containerPaint(mode, depth, keepFirst)), wrap };
}

/**
 * The inline style of a composite's frame (a slide, a thumbnail, a viewer stage) in surface mode: the level's
 * background and an edge whose width the theme stylesheet zeroes (`--ai-edge-width`). Empty when the container
 * paints no level, so border mode is unchanged.
 */
export function frameStyle(surface: SurfaceContainer): CSSProperties {
  if (surface.level === null) return {};
  return {
    background: surface.background,
    border: `${surface.dropEdge ? 'var(--ai-edge-width, thin)' : 'thin'} solid var(--ai-color-border, #d1d5db)`,
    boxSizing: 'border-box',
  };
}

/**
 * What the panel of an overlay that is portaled out of its trigger's place (Modal, Popup, menus, ...) paints. In
 * `surface` mode it is level 2 whatever the trigger's depth and drops its edge. In `border` mode it changes
 * nothing. The separation comes from context, never from DOM ancestors, so a portal keeps it. An overlay whose
 * instance asked for its own border (`explicitBorder`) keeps that line and takes no level, like any container.
 * It says nothing about the content: `<PortalBoundary>` puts the content at depth 2 (a nested container is level 3).
 */
export function useSurfaceOverlay(explicitBorder = false): Omit<SurfaceContainer, 'wrap'> {
  return fromPainted(overlayPaint(useSeparation(), explicitBorder));
}

/**
 * The footer of an overlay panel (Modal, AlertDialog) in surface mode: it paints the level below the panel's
 * (the panel is level 2, so level 3), a different tone from the body, so its rule is dropped. `null` in border
 * mode, where the footer is unchanged.
 */
export function useOverlayFooterSurface(): { attrs: ReturnType<typeof paintedAttrs>; background: string } | null {
  const { separation, depth } = useSurfaceState();
  const painted = overlayFooterPaint(separation, depth);
  if (painted.kind !== 'level') return null;
  return { attrs: paintedAttrs(painted), background: paintedBackground(painted) };
}

/** The separation at this point, for components that only need to know the mode (controls). */
export function useSeparation(): Separation {
  return useSurfaceState().separation;
}

/** The border color a control's outline reads: the domain's 3:1 `input-border` in surface mode, else the theme border. */
export function controlBorderColor(separation: Separation, fallback: string): string {
  return separation === 'surface' ? `var(--ai-color-input-border, ${fallback})` : `var(--ai-color-border, ${fallback})`;
}
