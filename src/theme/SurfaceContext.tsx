'use client';

import { createContext, useContext, useMemo, type CSSProperties, type ReactNode } from 'react';
import { defaultParameters, resolveSeparation, type Separation } from './defaultParameters';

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

interface SurfaceState extends SurfaceInfo {
  /** An enclosing border-mode container that draws a line sits above, inside this region's parent. */
  bordered: boolean;
  /** The region began inside a bordered container: its first container keeps its border (and is still level 1). */
  keepFirst: boolean;
}

const SurfaceStateContext = /* @__PURE__ */ createContext<SurfaceState | null>(null);

/** The outermost state: the theme's separation, no container above. Read at call time so `defaultParameters` stays the one fallback source. */
const rootState = (): SurfaceState => ({ separation: defaultParameters.separation, depth: 0, bordered: false, keepFirst: false });

function useSurfaceState(): SurfaceState {
  return useContext(SurfaceStateContext) ?? rootState();
}

/**
 * Carries the theme's `separation` to the components below it. `ThemeProvider` renders this; it is not part of
 * the public surface. React context only, so portaled overlays see it too.
 */
export function ThemeSeparationProvider({ separation, children }: { separation: Separation; children: ReactNode }) {
  const value = useMemo<SurfaceState>(() => ({ separation, depth: 0, bordered: false, keepFirst: false }), [separation]);
  return <SurfaceStateContext.Provider value={value}>{children}</SurfaceStateContext.Provider>;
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
  const resolved = separation === undefined ? parent.separation : resolveSeparation(separation);
  // Inside a bordered container the region's own first container keeps its border.
  const keepFirst = resolved === 'surface' && parent.bordered;
  const value = useMemo<SurfaceState>(() => ({ separation: resolved, depth: 0, bordered: false, keepFirst }), [resolved, keepFirst]);
  return <SurfaceStateContext.Provider value={value}>{children}</SurfaceStateContext.Provider>;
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

/** The deepest surface level (page plus three). */
const MAX_LEVEL = 3;

/** The level a container at `depth` paints (1 to 3). */
export const levelAtDepth = (depth: number): number => Math.min(depth + 1, MAX_LEVEL);

/** The level one step below `level`, capped. */
export const nextLevel = (level: number): number => Math.min(level + 1, MAX_LEVEL);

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
  level: number | null;
  /** True when the container's edge is dropped (surface mode, a level, and not the region's kept first edge). */
  dropEdge: boolean;
  /** `data-ai-domain` and `data-ai-edge` for the painting element; empty when the container paints no level. */
  attrs: { 'data-ai-domain'?: string; 'data-ai-edge'?: 'drop' };
  /** The inline background that paints the level, or `undefined`. */
  background: string | undefined;
  /** Wraps the container's content so it sees the next depth. A no-op when nothing changes. */
  wrap: (children: ReactNode) => ReactNode;
}

const NO_ATTRS: SurfaceContainer['attrs'] = {};

export const levelBackground = (level: number): string => `var(--ai-color-surface-${level})`;

/**
 * What a container component needs in surface mode. In `border` mode (and for a container that kept an explicit
 * border) it changes nothing for the container itself. In `surface` mode the container takes the level for its
 * depth, drops its edge (unless it is the first container of a region started inside a bordered container) and
 * its content sees the next depth.
 */
export function useSurfaceContainer(options: SurfaceContainerOptions = {}): SurfaceContainer {
  const { container = true, explicitBorder = false, drawsBorder = true } = options;
  const state = useSurfaceState();
  const { separation, depth, keepFirst } = state;

  // Only these decide the child context, so a memoized value is stable across renders.
  const mode: 'pass' | 'border' | 'level' = !container ? 'pass' : separation === 'border' ? (drawsBorder ? 'border' : 'pass') : explicitBorder ? 'pass' : 'level';
  const childValue = useMemo<SurfaceState | null>(() => {
    if (mode === 'border') return { separation: 'border', depth, bordered: true, keepFirst: false };
    if (mode === 'level') return { separation: 'surface', depth: depth + 1, bordered: false, keepFirst: false };
    return null;
  }, [mode, depth]);

  const level = mode === 'level' ? levelAtDepth(depth) : null;
  const dropEdge = level !== null && !keepFirst;
  const wrap = (children: ReactNode): ReactNode =>
    childValue ? <SurfaceStateContext.Provider value={childValue}>{children}</SurfaceStateContext.Provider> : children;

  if (level === null) return { level, dropEdge: false, attrs: NO_ATTRS, background: undefined, wrap };
  return {
    level,
    dropEdge,
    attrs: dropEdge ? { 'data-ai-domain': `surface-${level}`, 'data-ai-edge': 'drop' } : { 'data-ai-domain': `surface-${level}` },
    background: levelBackground(level),
    wrap,
  };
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
 * The container used by an overlay that is portaled out of its trigger's place (Modal, Popup, menus, ...). In
 * `surface` mode it is level 2 whatever the trigger's depth, drops its edge, and its content is at depth 2 (a
 * nested container is level 3). In `border` mode it changes nothing. The separation comes from context, never
 * from DOM ancestors, so a portal keeps it. An overlay whose instance asked for its own border
 * (`explicitBorder`) keeps that line and takes no level, like any container.
 */
export function useSurfaceOverlay(explicitBorder = false): SurfaceContainer & { surface: boolean } {
  const { separation, depth } = useSurfaceState();
  const surface = separation === 'surface' && !explicitBorder;
  const childValue = useMemo<SurfaceState | null>(() => {
    if (surface) return { separation: 'surface', depth: 2, bordered: false, keepFirst: false };
    if (separation === 'border') return { separation: 'border', depth, bordered: true, keepFirst: false };
    return null;
  }, [surface, separation, depth]);
  const wrap = (children: ReactNode): ReactNode =>
    childValue ? <SurfaceStateContext.Provider value={childValue}>{children}</SurfaceStateContext.Provider> : children;
  if (!surface) return { surface, level: null, dropEdge: false, attrs: NO_ATTRS, background: undefined, wrap };
  return {
    surface,
    level: 2,
    dropEdge: true,
    attrs: { 'data-ai-domain': 'surface-2', 'data-ai-edge': 'drop' },
    background: levelBackground(2),
    wrap,
  };
}

/**
 * The footer of an overlay panel (Modal, AlertDialog) in surface mode: it paints the level below the panel's
 * (the panel is level 2, so level 3), a different tone from the body, so its rule is dropped. `null` in border
 * mode, where the footer is unchanged.
 */
export function useOverlayFooterSurface(): { attrs: { 'data-ai-domain': string; 'data-ai-edge': 'drop' }; background: string } | null {
  const { separation, depth } = useSurfaceState();
  if (separation !== 'surface') return null;
  const level = levelAtDepth(depth);
  return { attrs: { 'data-ai-domain': `surface-${level}`, 'data-ai-edge': 'drop' }, background: levelBackground(level) };
}

/** The separation at this point, for components that only need to know the mode (controls). */
export function useSeparation(): Separation {
  return useSurfaceState().separation;
}

/** The border color a control's outline reads: the domain's 3:1 `input-border` in surface mode, else the theme border. */
export function controlBorderColor(separation: Separation, fallback: string): string {
  return separation === 'surface' ? `var(--ai-color-input-border, ${fallback})` : `var(--ai-color-border, ${fallback})`;
}
