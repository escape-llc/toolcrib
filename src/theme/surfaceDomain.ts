import { endoDomain, saturating, type Domain, type Monoid } from './fold';
import { resolveSeparation, type Separation } from './defaultParameters';
import { type ContrastDomainName, type Level } from './contrastDomainName';
import { type SubthemeName } from './subtheme';

/**
 * The surface domain as a fold over `(subtheme, surface)` (`jointDomain`). Pure: no React, so the laws can be property-tested directly and
 * `SurfaceContext` computes its context values through these functions.
 *
 * A container's depth only matters through `level = min(depth + 1, 3)`, which cannot tell any `depth >= 2`
 * apart, so the depth quotient is `({0, 1, 2}, min(a + b, 2))` (`DEPTH_MONOID`): reading the level and stepping
 * the depth both factor through `min(d, 2)`. The context keeps the real count for `useSurface().depth`.
 */

/** The deepest surface level (page plus three). */
const MAX_LEVEL = 3;

/** Type-level saturating successor on `Level`: `Next<1> = 2`, `Next<2> = 3`, `Next<3> = 3`. */
export type Next<L extends Level> = L extends 1 ? 2 : 3;

/** The level a container at `depth` paints (1 to 3). */
export const levelAtDepth = (depth: number): Level => Math.min(depth + 1, MAX_LEVEL) as Level;

/** The level one step below `level`, capped. */
export const nextLevel = <L extends Level>(level: L): Next<L> => Math.min(level + 1, MAX_LEVEL) as Next<L>;

export const levelBackground = (level: Level): string => `var(--ai-color-surface-${level})`;

/** The depth quotient: `{0, 1, 2}` under `min(a + b, 2)`. */
export const DEPTH_QUOTIENT_MAX = 2;
export const DEPTH_MONOID: Monoid<number> = /* @__PURE__ */ saturating(DEPTH_QUOTIENT_MAX);
/** The class of a depth in the quotient. */
export const depthClass = (depth: number): number => Math.min(depth, DEPTH_QUOTIENT_MAX);

// ---- what an element paints ---------------------------------------------------------------------------------------

/**
 * What a painting element paints. `attrs` and `background` are DERIVED from it, never set separately, so
 * `data-ai-domain` always names what the element's background is (the coherence law).
 */
export type Painted = { readonly kind: 'none' } | { readonly kind: 'level'; readonly level: Level; readonly edge: 'keep' | 'drop' };
export type PaintedLevel = Extract<Painted, { kind: 'level' }>;

export const PAINTS_NOTHING: Painted = { kind: 'none' };

export const paintedLevel = (p: Painted): Level | null => (p.kind === 'level' ? p.level : null);
export const paintedDropsEdge = (p: Painted): boolean => p.kind === 'level' && p.edge === 'drop';

export interface PaintedAttrs {
  'data-ai-domain'?: ContrastDomainName;
  'data-ai-edge'?: 'drop';
}
const NO_ATTRS: PaintedAttrs = {};

export function paintedAttrs(p: PaintedLevel): PaintedAttrs & { 'data-ai-domain': ContrastDomainName };
export function paintedAttrs(p: Painted): PaintedAttrs;
export function paintedAttrs(p: Painted): PaintedAttrs {
  if (p.kind === 'none') return NO_ATTRS;
  const domain: ContrastDomainName = `surface-${p.level}`;
  return p.edge === 'drop' ? { 'data-ai-domain': domain, 'data-ai-edge': 'drop' } : { 'data-ai-domain': domain };
}

export function paintedBackground(p: PaintedLevel): string;
export function paintedBackground(p: Painted): string | undefined;
export function paintedBackground(p: Painted): string | undefined {
  return p.kind === 'level' ? levelBackground(p.level) : undefined;
}

// ---- the state and its generators -----------------------------------------------------------------------------------

/** What a node sees of its region (SurfaceContext's value). */
export interface SurfaceState {
  /** `border` draws container lines; `surface` drops them and tells containers apart by level. */
  separation: Separation;
  /** How many surface-mode containers are above since the region started. */
  depth: number;
  /** An enclosing border-mode container that draws a line sits above, inside this region's parent. */
  bordered: boolean;
  /** The region began inside a bordered container: its first container keeps its border (and is still level 1). */
  keepFirst: boolean;
}

/** The outermost state: the theme's separation, no container above. */
export const rootSurface = (separation: Separation): SurfaceState => ({ separation, depth: 0, bordered: false, keepFirst: false });

export interface ContainerOptions {
  container?: boolean;
  explicitBorder?: boolean;
  drawsBorder?: boolean;
}

export type ContainerMode = 'pass' | 'border' | 'level';

/** How a container acts at `state`. */
export function containerMode(state: Pick<SurfaceState, 'separation'>, options: ContainerOptions = {}): ContainerMode {
  const { container = true, explicitBorder = false, drawsBorder = true } = options;
  return !container ? 'pass' : state.separation === 'border' ? (drawsBorder ? 'border' : 'pass') : explicitBorder ? 'pass' : 'level';
}

/** The state a container's content sees, or `null` when it sees the container's own state unchanged. Only `mode` and `depth` matter. */
export function containerChild(mode: ContainerMode, depth: number): SurfaceState | null {
  if (mode === 'border') return { separation: 'border', depth, bordered: true, keepFirst: false };
  if (mode === 'level') return { separation: 'surface', depth: depth + 1, bordered: false, keepFirst: false };
  return null;
}

/** What the container itself paints. */
export function containerPaint(mode: ContainerMode, depth: number, keepFirst: boolean): Painted {
  if (mode !== 'level') return PAINTS_NOTHING;
  return { kind: 'level', level: levelAtDepth(depth), edge: keepFirst ? 'keep' : 'drop' };
}

/** The state an overlay's content sees (`null`: unchanged). Constant depth 2 in surface mode. */
export function overlayChild(separation: Separation, depth: number, explicitBorder: boolean): SurfaceState | null {
  return separation === 'surface' && explicitBorder ? null : overlayState(separation, depth);
}

/** The state an overlay's content sees when nothing at the overlay asks for a border: total over `Separation`. */
export function overlayState(separation: Separation, depth: number): SurfaceState {
  return separation === 'surface'
    ? { separation: 'surface', depth: 2, bordered: false, keepFirst: false }
    : { separation: 'border', depth, bordered: true, keepFirst: false };
}

/** What an overlay paints: level 2 with its edge dropped in surface mode. */
export function overlayPaint(separation: Separation, explicitBorder: boolean): Painted {
  return separation === 'surface' && !explicitBorder ? { kind: 'level', level: 2, edge: 'drop' } : PAINTS_NOTHING;
}

/**
 * What the region at `state` is painted by: the nearest enclosing container's level (a container at depth `d`
 * paints `levelAtDepth(d)` and its content sees depth `d + 1`). `none` at the region's start and in border mode.
 * It is the portal boundary's witness for this domain: `paintedAttrs(ambientPaint(containerChild('level', d)))`
 * names what `containerPaint('level', d, _)` paints.
 */
export function ambientPaint(state: SurfaceState): Painted {
  return state.separation === 'surface' && state.depth >= 1 ? { kind: 'level', level: levelAtDepth(state.depth - 1), edge: 'keep' } : PAINTS_NOTHING;
}

/** What an overlay's footer paints: the level below the panel's, rule dropped; `none` in border mode. */
export function overlayFooterPaint(separation: Separation, depth: number): Painted {
  return separation === 'surface' ? { kind: 'level', level: levelAtDepth(depth), edge: 'drop' } : PAINTS_NOTHING;
}

/** A region (`SurfaceProvider`): restarts the depth; omitted separation reads the parent's. */
export function regionState(parent: SurfaceState, separation?: Separation): SurfaceState {
  const resolved = separation === undefined ? parent.separation : resolveSeparation(separation);
  return { separation: resolved, depth: 0, bordered: false, keepFirst: resolved === 'surface' && parent.bordered };
}

// ---- the joint fold over (subtheme, surface) ----------------------------------------------------------------------

/** The Card reads the subtheme fold (`explicitBorder: subtheme !== undefined`), so the two folds are one. */
export interface JointState {
  subtheme: SubthemeName | undefined;
  surface: SurfaceState;
}
export type JointStep = (s: JointState) => JointState;

const stepSurface = (s: JointState, child: SurfaceState | null): JointState => (child === null ? s : { ...s, surface: child });

export const jointGenerators = {
  /** A `<StyleDomainProvider subtheme>`: `Last`. */
  styleDomain:
    (subtheme: SubthemeName | undefined): JointStep =>
    (s) => ({ ...s, subtheme: subtheme ?? s.subtheme }),
  /** A `<SurfaceProvider separation>`. */
  region:
    (separation?: Separation): JointStep =>
    (s) => ({ ...s, surface: regionState(s.surface, separation) }),
  /** A container that is not subtheme-aware. */
  container:
    (options: ContainerOptions = {}): JointStep =>
    (s) => stepSurface(s, containerChild(containerMode(s.surface, options), s.surface.depth)),
  /** A `<Card>`: an explicit instance subtheme or an inherited one keeps its border, so it takes no level. */
  card:
    (instanceSubtheme?: SubthemeName): JointStep =>
    (s) => {
      const explicitBorder = (instanceSubtheme ?? s.subtheme) !== undefined;
      return stepSurface(s, containerChild(containerMode(s.surface, { explicitBorder }), s.surface.depth));
    },
  /** A portaled overlay. */
  overlay:
    (explicitBorder = false): JointStep =>
    (s) => stepSurface(s, overlayChild(s.surface.separation, s.surface.depth, explicitBorder)),
};

export const jointDomain = (separation: Separation): Domain<JointState, JointStep> =>
  endoDomain<JointState>({ subtheme: undefined, surface: rootSurface(separation) });
