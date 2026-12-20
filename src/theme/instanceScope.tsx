'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { GroupDefs, GroupedSlice, SlicePatch } from './groupedSlice';
import { useSliceOverrides } from './useSliceOverrides';
import { useThemeSliceContext } from './SliceContextContext';
import type { SubthemeName } from './subtheme';

/**
 * Instance-scoped overrides. An instance override applies to its own instance and is never inherited by a
 * descendant of the same slice. Instance overrides are inline CSS variables, so without this scope a Card inside an
 * overridden Card would inherit them through the CSS cascade (see `overrideInheritance.card.test.tsx`). Here every
 * grouped-slice instance publishes, through a context keyed by slice id, the set of groups it overrides. A descendant of the same slice that does not override group `g`, but whose ancestor does, writes the
 * THEME's value for `g`'s variables: `emit(themeState)` restricted to `g`. A variable the theme does not write
 * (`null`) is written as `initial`, the guaranteed-invalid value, so a `var(--x, fallback)` reader takes its fallback.
 *
 * Algebraically: along a DOM path the groups act by a right-biased monoid on the state a node sees, and the
 * instance override is `reset` where the descendant domain is concerned: the contribution of an ancestor reaches
 * the instance itself and stops. `concat(x, reset) = reset` (a right zero), exactly the `LastOrReset` instance of
 * `fold.ts`. The scope a node passes down is just the groups it overrides itself (not the union with the inherited
 * ones): what it inherited it has already reset.
 *
 * React context follows portals and the DOM does not. The portal boundary gives this domain the `fresh` rule
 * (`PORTAL_RULES.instanceScope`), so a portaled descendant starts with no inherited scope and writes no resets: its
 * DOM parent is `<body>`, which carries none of the instance's variables.
 */
export type Scope = ReadonlyMap<string, ReadonlySet<string>>;
export const NO_SCOPE: Scope = /* @__PURE__ */ new Map();
export const InstanceOverrideContext =/* @__PURE__ */ createContext<Scope>(NO_SCOPE);

/** Publishes the groups this instance overrides to its descendants. */
export function InstanceOverrideScope({ sliceId, groups, children }: { sliceId: string; groups: readonly string[]; children: ReactNode }) {
  const parent = useContext(InstanceOverrideContext);
  const key = groups.join('\n');
  const value = useMemo<Scope>(() => {
    // Read back from `key`, so an unchanged set of groups keeps the same context value.
    const next = new Map(parent);
    if (key === '') next.delete(sliceId);
    else next.set(sliceId, new Set(key.split('\n')));
    return next;
  }, [parent, sliceId, key]);
  return <InstanceOverrideContext.Provider value={value}>{children}</InstanceOverrideContext.Provider>;
}

/** The scoped result: the instance's own variables, the resets, the subtheme, and the groups to publish. */
export interface ScopedOverridesResult {
  /** Spread into the instance's root `style`. */
  vars: Record<string, string>;
  subtheme: SubthemeName | undefined;
  /** The groups this instance overrides (give them to `<InstanceOverrideScope>` around the descendants). */
  groups: readonly string[];
}

/**
 * `useSliceOverrides` for a grouped slice, scoped to the instance (see the header). `vars` is the sparse emission of the
 * instance's own groups, plus the theme's value for every group an ancestor overrides and this instance does not.
 */
export function useInstanceScopedOverrides<D extends GroupDefs>(
  slice: GroupedSlice<D>,
  overrides?: SlicePatch<D> & { subtheme?: SubthemeName },
): ScopedOverridesResult {
  const { vars: own, subtheme } = useSliceOverrides(slice.theme, overrides);
  const inherited = useContext(InstanceOverrideContext).get(slice.id);
  const sliceContext = useThemeSliceContext();

  const keys = Object.keys(slice.groups) as (keyof D & string)[];
  // The groups an instance overrides are the keys of its normalized patch: an `id` patch is an absent key.
  const normalized = slice.normalizePatch(overrides) as Record<string, unknown>;
  const groups = keys.filter((k) => normalized[k] !== undefined);
  const reset = inherited ? keys.filter((k) => inherited.has(k) && !groups.includes(k)) : [];

  const vars: Record<string, string> = {};
  if (reset.length > 0) {
    const themeState = slice.normalizeState(sliceContext?.sliceStates?.[slice.id]);
    for (const k of reset) {
      for (const [name, value] of Object.entries(slice.groups[k].emit(themeState[k], sliceContext))) vars[name] = value === null ? 'initial' : (value as string);
    }
  }
  return { vars: Object.assign(vars, own), subtheme, groups };
}
