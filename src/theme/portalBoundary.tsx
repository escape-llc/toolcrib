'use client';

import { useContext, useMemo, type Context, type CSSProperties, type ReactNode } from 'react';
import { LayoutDomainContext, layoutDomain, type LayoutDomainInfo } from '../components/Splitter/LayoutDomainContext';
import { UIGroupContext } from '../components/UIGroup/UIGroupContext';
import type { SquareCornerOption } from '../components/Card/Card';
import { positionDomain } from '../components/shared/positionDomain';
import { InstanceOverrideContext, NO_SCOPE, type Scope } from './instanceScope';
import { StyleDomainContext, type StyleDomainInfo } from './StyleDomainContext';
import { type SubthemeName } from './subtheme';
import { subthemeAttrs, subthemeDomain } from './subthemeDomain';
import { InsetOfferContext, SurfaceStateContext, rootState } from './SurfaceContext';
import { ambientPaint, overlayState, paintedAttrs, type InsetOffer, type SurfaceState } from './surfaceDomain';

/**
 * The portal boundary.
 *
 * React context folds along the React tree and CSS inheritance folds along the DOM tree; they differ only at a
 * portal, where the DOM parent is `<body>` and the React parent is the trigger. Each structural domain `D`
 * registers
 *   - its carrier `S_D` (what its context holds),
 *   - `root_D`, the value at `<html>` (which `<body>` inherits),
 *   - a witness `w_D : S_D -> { attrs, vars }`, the function that stamps the DOM from a state, and
 *   - a boundary rule `beta_D : S_D -> S_D`, one of `carry` (identity), `fresh` (constant `root_D`) or
 *     `restart f` (a domain map).
 * The boundary is the product `beta = prod beta_D`. Inside a portal the context is `beta_D(s)` and the DOM is
 * `body`'s plus the stamp `w_D(beta_D(s))` minus `w_D(root_D)` (the sparse difference: `fresh` emits nothing).
 *
 * The one exception is the surface domain: its context restarts, but the boundary stamps none of it. A surface
 * attribute comes only from the element that paints that background.
 */

// ---- the rule sum -------------------------------------------------------------------------------------------------

/** What a domain's state becomes when content crosses a portal. */
export type BoundaryRule<S> = { readonly kind: 'carry' } | { readonly kind: 'fresh' } | { readonly kind: 'restart'; readonly f: (s: S) => S };

export const CARRY = { kind: 'carry' } as const satisfies BoundaryRule<never>;
export const FRESH = { kind: 'fresh' } as const satisfies BoundaryRule<never>;
export const restart = <S,>(f: (s: S) => S): BoundaryRule<S> => ({ kind: 'restart', f });

/** The rule as a function: `carry` is the identity, `fresh` the constant `root`, `restart f` is `f`. */
export function applyRule<S>(rule: BoundaryRule<S>, s: S, root: S): S {
  switch (rule.kind) {
    case 'carry':
      return s;
    case 'fresh':
      return root;
    case 'restart':
      return rule.f(s);
  }
}

// ---- the domains --------------------------------------------------------------------------------------------------

/** What a state writes to the DOM at the element that carries it. */
export interface Witness {
  readonly attrs: Readonly<Record<string, string>>;
  readonly vars: Readonly<Record<string, string>>;
}
const NOTHING: Witness = { attrs: {}, vars: {} };

/** `S` is the carrier, `C` the context value it is stored as. */
export interface PortalDomain<S, C> {
  readonly context: Context<C>;
  readonly root: () => S;
  readonly read: (c: C) => S;
  readonly write: (s: S) => C;
  readonly witness: (s: S) => Witness;
}

const domain = <S, C>(d: PortalDomain<S, C>): PortalDomain<S, C> => d;

const uiGroupDomain =/* @__PURE__ */ positionDomain<SquareCornerOption>();

/**
 * Every domain whose React context an overlay's content could read. Domains with no DOM image (a position, the
 * instance-override scope) have an empty witness: their value is read in JavaScript, and an instance writes its
 * own variables.
 */
export const PORTAL_DOMAINS = {
  /** Splitter layout position (`LayoutDomainContext`). */
  layout: domain<LayoutDomainInfo | null, LayoutDomainInfo | null>({
    context: LayoutDomainContext,
    root: () => layoutDomain.root,
    read: (c) => c,
    write: (s) => s,
    witness: () => NOTHING,
  }),
  /** `<UIGroup>` membership (`UIGroupContext`). */
  uiGroup: domain<SquareCornerOption | undefined, SquareCornerOption | undefined>({
    context: UIGroupContext,
    root: () => uiGroupDomain.root ?? undefined,
    read: (c) => c,
    write: (s) => s,
    witness: () => NOTHING,
  }),
  /** Surface separation and depth (`SurfaceContext`); its witness names the painted region (not stamped by the boundary). */
  surface: domain<SurfaceState, SurfaceState | null>({
    context: SurfaceStateContext,
    root: rootState,
    read: (c) => c ?? rootState(),
    write: (s) => s,
    witness: (s) => ({ attrs: { ...paintedAttrs(ambientPaint(s)) }, vars: {} }),
  }),
  /** A part's offer of its inset (`InsetOfferContext`); the part marker comes only from the part itself, so the witness stamps nothing. */
  inset: domain<InsetOffer, InsetOffer>({
    context: InsetOfferContext,
    root: () => 'none',
    read: (c) => c,
    write: (s) => s,
    witness: () => NOTHING,
  }),
  /** The style domain's subtheme (`StyleDomainContext`). */
  subtheme: domain<SubthemeName | undefined, StyleDomainInfo | null>({
    context: StyleDomainContext,
    root: () => subthemeDomain.root,
    read: (c) => c?.subtheme,
    write: (s) => (s === undefined ? null : { subtheme: s }),
    witness: (s) => ({ attrs: { ...subthemeAttrs(s) }, vars: {} }),
  }),
  /** Which groups an ancestor instance overrides (`instanceScope`). */
  instanceScope: domain<Scope, Scope>({
    context: InstanceOverrideContext,
    root: () => NO_SCOPE,
    read: (c) => c,
    write: (s) => s,
    witness: () => NOTHING,
  }),
};

export type PortalDomainName = keyof typeof PORTAL_DOMAINS;
export type StateOf<K extends PortalDomainName> = ReturnType<(typeof PORTAL_DOMAINS)[K]['root']>;
/** One state per domain: the product of the carriers. */
export type PortalStates = { readonly [K in PortalDomainName]: StateOf<K> };
/** One rule per domain. A `Record` over the names, so a domain added without a rule does not compile. */
export type PortalRules = { readonly [K in PortalDomainName]: BoundaryRule<StateOf<K>> };

/** The rules the toolkit's overlays use. */
export const PORTAL_RULES: PortalRules = {
  // A position says where something sits; content in a portal is not in the trigger's position.
  layout: FRESH,
  uiGroup: FRESH,
  // The overlay paints, so it starts its own region (level 2 in surface mode, a bordered region in border mode).
  surface: restart((s) => overlayState(s.separation, s.depth)),
  // A portaled overlay is never directly inside the part that offers its inset, so it is never absorbed.
  inset: FRESH,
  // An overlay starts neutral; its own `overrides.subtheme` tints it.
  subtheme: FRESH,
  // An instance's override stops at the instance, so content in a portal starts with no inherited scope.
  instanceScope: FRESH,
};

/** The product of the domains' roots: the state at `<html>`. */
export const rootStates = (): PortalStates => ({
  layout: PORTAL_DOMAINS.layout.root(),
  uiGroup: PORTAL_DOMAINS.uiGroup.root(),
  surface: PORTAL_DOMAINS.surface.root(),
  inset: PORTAL_DOMAINS.inset.root(),
  subtheme: PORTAL_DOMAINS.subtheme.root(),
  instanceScope: PORTAL_DOMAINS.instanceScope.root(),
});

/** `beta`: the state inside a portal, given the state at the trigger. */
export function crossBoundary(rules: PortalRules, s: PortalStates, root: PortalStates = rootStates()): PortalStates {
  return {
    layout: applyRule(rules.layout, s.layout, root.layout),
    uiGroup: applyRule(rules.uiGroup, s.uiGroup, root.uiGroup),
    surface: applyRule(rules.surface, s.surface, root.surface),
    inset: applyRule(rules.inset, s.inset, root.inset),
    subtheme: applyRule(rules.subtheme, s.subtheme, root.subtheme),
    instanceScope: applyRule(rules.instanceScope, s.instanceScope, root.instanceScope),
  };
}

/** `w_D` for every domain at `s`, merged. */
export function witnessOf(s: PortalStates): Witness {
  const parts = [
    PORTAL_DOMAINS.layout.witness(s.layout),
    PORTAL_DOMAINS.uiGroup.witness(s.uiGroup),
    PORTAL_DOMAINS.surface.witness(s.surface),
    PORTAL_DOMAINS.inset.witness(s.inset),
    PORTAL_DOMAINS.subtheme.witness(s.subtheme),
    PORTAL_DOMAINS.instanceScope.witness(s.instanceScope),
  ];
  return { attrs: Object.assign({}, ...parts.map((p) => p.attrs)), vars: Object.assign({}, ...parts.map((p) => p.vars)) };
}

const sparse = (inside: Readonly<Record<string, string>>, root: Readonly<Record<string, string>>): Record<string, string> =>
  Object.fromEntries(Object.entries(inside).filter(([k, v]) => root[k] !== v));

/**
 * What the boundary stamps: `w(inside)` minus `w(root)`. `<body>` already inherits `root`, so an entry equal to
 * the root's is not written. (A root entry that `inside` lacks cannot be unset by an attribute; no domain has one.)
 * The surface domain is left out: only a painting element names a surface level.
 */
export function boundaryStamp(inside: PortalStates, root: PortalStates = rootStates()): Witness {
  const w = witnessOf({ ...inside, surface: root.surface });
  const r = witnessOf(root);
  return { attrs: sparse(w.attrs, r.attrs), vars: sparse(w.vars, r.vars) };
}

// ---- the component ------------------------------------------------------------------------------------------------

/** Marks the boundary's element: it paints nothing and carries no surface attribute (a painter carries its own). */
export const BOUNDARY_ATTR = 'data-ai-portal-boundary';

/** What the overlay instance itself adds inside the portal, on top of `beta(s)`. */
export interface PortalInstance {
  /** The overlay's own `overrides.subtheme`: the instance wins over what the boundary leaves. */
  subtheme?: SubthemeName;
}

export interface PortalBoundaryProps {
  /** The overlay's own contribution to the domains (its `overrides`). */
  instance?: PortalInstance;
  /** The rule per domain. Omit for the toolkit's `PORTAL_RULES`; a test passes its own. */
  rules?: PortalRules;
  children: ReactNode;
}

/**
 * Place this inside a portal, around the overlay's content (every overlay does). It reads each domain's context
 * at the trigger, provides `beta_D(s)` as each context below, and stamps the sparse difference on a
 * `display: contents` element, so the DOM below it agrees with the context below it.
 */
export function PortalBoundary({ instance, rules = PORTAL_RULES, children }: PortalBoundaryProps) {
  const layout = useContext(PORTAL_DOMAINS.layout.context);
  const uiGroup = useContext(PORTAL_DOMAINS.uiGroup.context);
  const surfaceCtx = useContext(PORTAL_DOMAINS.surface.context);
  const insetOffer = useContext(PORTAL_DOMAINS.inset.context);
  const styleDomain = useContext(PORTAL_DOMAINS.subtheme.context);
  const scope = useContext(PORTAL_DOMAINS.instanceScope.context);

  const subtheme = instance?.subtheme;
  const outerSubtheme = styleDomain?.subtheme;
  const inside = useMemo<PortalStates>(() => {
    const crossed = crossBoundary(rules, {
      layout: PORTAL_DOMAINS.layout.read(layout),
      uiGroup: PORTAL_DOMAINS.uiGroup.read(uiGroup),
      surface: PORTAL_DOMAINS.surface.read(surfaceCtx),
      inset: PORTAL_DOMAINS.inset.read(insetOffer),
      subtheme: outerSubtheme,
      instanceScope: PORTAL_DOMAINS.instanceScope.read(scope),
    });
    return { ...crossed, subtheme: subthemeDomain.act(crossed.subtheme, subtheme) };
  }, [rules, layout, uiGroup, surfaceCtx, insetOffer, outerSubtheme, scope, subtheme]);

  const stamp = useMemo(() => boundaryStamp(inside), [inside]);
  const style = useMemo<CSSProperties>(() => ({ display: 'contents', ...stamp.vars }), [stamp]);
  const subthemeContext = useMemo(() => PORTAL_DOMAINS.subtheme.write(inside.subtheme), [inside.subtheme]);

  return (
    <LayoutDomainContext.Provider value={PORTAL_DOMAINS.layout.write(inside.layout)}>
      <UIGroupContext.Provider value={PORTAL_DOMAINS.uiGroup.write(inside.uiGroup)}>
        <SurfaceStateContext.Provider value={PORTAL_DOMAINS.surface.write(inside.surface)}>
          <InsetOfferContext.Provider value={PORTAL_DOMAINS.inset.write(inside.inset)}>
            <StyleDomainContext.Provider value={subthemeContext}>
              <InstanceOverrideContext.Provider value={PORTAL_DOMAINS.instanceScope.write(inside.instanceScope)}>
                <div {...stamp.attrs} {...{ [BOUNDARY_ATTR]: '' }} style={style}>
                  {children}
                </div>
              </InstanceOverrideContext.Provider>
            </StyleDomainContext.Provider>
          </InsetOfferContext.Provider>
        </SurfaceStateContext.Provider>
      </UIGroupContext.Provider>
    </LayoutDomainContext.Provider>
  );
}
