/**
 * What CSS inheritance would resolve for custom properties in jsdom (spike #1307): the nearest inline declaration of
 * each name on an element or an ancestor; none anywhere means the theme's root value. `initial` is the guaranteed-invalid
 * value: the variable is unset there (it does NOT fall through to an ancestor or to the root).
 */
import type { GroupedSlice, GroupDefs } from '../../theme/groupedSlice';
import { setTo } from '../../theme/patchAlgebra';

export function effectiveVars(el: Element, names: readonly string[], themeVars: Record<string, string>): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const name of names) {
    let resolved: string | undefined;
    let found = false;
    for (let node: Element | null = el; node; node = node.parentElement) {
      const value = (node as HTMLElement).style?.getPropertyValue(name);
      if (value) {
        resolved = value === 'initial' ? undefined : value;
        found = true;
        break;
      }
    }
    out[name] = found ? resolved : themeVars[name];
  }
  return out;
}

/** A partial state as a patch: every group present is replaced whole (`setTo`). The overrides prop takes patches. */
export function constPatch(state: object): Record<string, ReturnType<typeof setTo>> {
  return Object.fromEntries(Object.entries(state).map(([k, v]) => [k, setTo(v)]));
}

/** The theme's root value of every variable of a slice, for a theme state (`separation: border`: what the tests mount). */
export function themeVarsOf<D extends GroupDefs>(slice: GroupedSlice<D>, themeState: unknown): Record<string, string> {
  return slice.theme.getCSSVariables(slice.normalizeState(themeState), { separation: 'border' } as never);
}
