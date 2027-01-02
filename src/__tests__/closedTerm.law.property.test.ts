/**
 * LAWS.md T96 (emitted text refers to no `--ai-*` variable that nothing declares).
 * Spike #1307, trouble spot 5 (the closed-term law): every `var(--ai-...)` a grouped slice emits refers to a
 * variable somebody owns. A slice's emission is a term over CSS variables; the variables it WRITES are owned by its
 * groups, the ones it only READS must be written by the theme (the root sheet: palette, scale, radius, motion, surface
 * tokens) or by another group. A reference to anything else is a free variable: it would resolve to nothing, silently.
 *
 * Owners are found, not listed: the group-owned set is every registered slice's `ownedVars`, the theme-owned set is
 * every custom property the theme's root sheet declares (`computeServerThemeCSS`, light and dark). The scan runs at each
 * grouped slice's default state and at random valid states, under every separation.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { globalThemeSliceRegistry, type ThemeSlice, type ThemeSliceContext } from '../theme/slice';
import { ensureThemeSlicesRegistered } from '../theme/registerThemeSlices';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { GROUP_ARBS } from './testUtils/groupedSliceArbs';

const cfg = { seed: 20261214, numRuns: 150 } as const;

const grouped = (): ThemeSlice[] => {
  ensureThemeSlicesRegistered();
  return globalThemeSliceRegistry.getAll().filter((s) => s.sparseVariables !== undefined);
};

/** Every `--ai-*` a value reads through `var(...)`. */
export const referencedVars = (value: string): string[] => [...value.matchAll(/var\(\s*(--ai-[\w-]+)/g)].map((m) => m[1]);

/** The custom properties declared by any of the theme's sheets (the root variables, the extent unit, the contrast domains, ...). */
function themeOwned(): Set<string> {
  const names = new Set<string>();
  for (const isDarkMode of [false, true]) {
    for (const sheet of Object.values(computeServerThemeCSS({ isDarkMode }))) {
      if (typeof sheet !== 'string') continue;
      for (const m of sheet.matchAll(/(--[\w-]+)\s*:/g)) names.add(m[1]);
    }
  }
  return names;
}

/** The variables every registered slice's groups own. */
function groupOwned(): Set<string> {
  ensureThemeSlicesRegistered();
  return new Set(globalThemeSliceRegistry.getAll().flatMap((s) => Object.values(s.ownedVars ?? {}).flat() as string[]));
}

/** The references of `emitted` (name -> value) that no owner declares: the free variables. */
export function freeVariables(emitted: Record<string, string>, owners: ReadonlySet<string>): string[] {
  return Object.entries(emitted).flatMap(([name, value]) => referencedVars(value).filter((r) => !owners.has(r)).map((r) => `${name} reads ${r}`));
}

const owners = (): Set<string> => new Set([...themeOwned(), ...groupOwned()]);
const ctxArb = fc.constantFrom('border', 'surface', undefined).map((separation) => ({ separation }) as unknown as ThemeSliceContext);

describe('the scan finds a free variable', () => {
  it('a reference to a variable nobody owns is reported, an owned one is not', () => {
    const o = new Set(['--ai-a']);
    expect(freeVariables({ '--x': 'calc(var(--ai-a) + var(--ai-ghost, 1px))' }, o)).toEqual(['--x reads --ai-ghost']);
    expect(freeVariables({ '--x': 'var(--ai-a, red)', '--y': '1px' }, o)).toEqual([]);
  });
});

describe('closed terms: no grouped slice emits a free variable', () => {
  it('the owners are non-trivial: the theme declares the surface tokens, the scale and the motion tokens', () => {
    const o = owners();
    for (const v of ['--ai-color-surface', '--ai-color-surface-container', '--ai-color-surface-3', '--ai-scale', '--ai-scale-md', '--ai-unit-space', '--ai-radius-md', '--ai-color-border', '--ai-duration-normal', '--ai-easing']) {
      expect(o.has(v), v).toBe(true);
    }
  });

  it('every grouped slice is covered by the generators here', () => {
    expect(grouped().map((s) => s.id).sort()).toEqual(Object.keys(GROUP_ARBS).sort());
  });

  it.each(['animation', 'card', 'table', 'modal', 'drawer', 'separator', 'breadcrumb', 'toolbar', 'uigroup', 'gallery', 'kbd', 'alertdialog', 'popup', 'hoverCard', 'dropdownmenu', 'contextmenu', 'toast', 'label', 'button', 'input', 'fileUpload', 'toggle', 'text', 'select', 'combobox', 'tree', 'rating', 'commandpalette', 'carousel', 'chart', 'scrollArea', 'datepicker', 'togglecontrol', 'avatar', 'progress', 'vumeter', 'radiogroup', 'slider', 'tooltip', 'viewer', 'typography', 'viewport', 'livingColor', 'padding', 'margin', 'radius', 'shadow'])('%s: the default state under every separation', (id) => {
    const slice = grouped().find((s) => s.id === id)!;
    const o = owners();
    for (const separation of ['border', 'surface', undefined]) {
      const emitted = slice.getCSSVariables(slice.defaultState, { separation } as unknown as ThemeSliceContext) as Record<string, string>;
      expect(Object.keys(emitted).length).toBeGreaterThan(0);
      expect(freeVariables(emitted, o), `${id} @ ${separation}`).toEqual([]);
    }
  });

  it.each(['animation', 'card', 'table', 'modal', 'drawer', 'separator', 'breadcrumb', 'toolbar', 'uigroup', 'gallery', 'kbd', 'alertdialog', 'popup', 'hoverCard', 'dropdownmenu', 'contextmenu', 'toast', 'label', 'button', 'input', 'fileUpload', 'toggle', 'text', 'select', 'combobox', 'tree', 'rating', 'commandpalette', 'carousel', 'chart', 'scrollArea', 'datepicker', 'togglecontrol', 'avatar', 'progress', 'vumeter', 'radiogroup', 'slider', 'tooltip', 'viewer', 'typography', 'viewport', 'livingColor', 'padding', 'margin', 'radius', 'shadow'])('%s: random valid states', async (id) => {
    const slice = grouped().find((s) => s.id === id)!;
    const o = owners();
    const stateArb = fc.record(GROUP_ARBS[id]);
    await fc.assert(
      fc.property(stateArb, ctxArb, (state, ctx) => {
        const emitted = slice.getCSSVariables(state as never, ctx) as Record<string, string>;
        expect(freeVariables(emitted, o), id).toEqual([]);
      }),
      cfg,
    );
  });

  it('a surface-role fill reads only the theme\'s surface tokens', () => {
    const o = themeOwned();
    for (const id of ['card', 'table']) {
      const slice = grouped().find((s) => s.id === id)!;
      const state = { ...slice.defaultState, ...(id === 'card' ? { headerPaint: { paint: 'tone' } } : { stripes: { on: true } }) };
      const emitted = slice.getCSSVariables(state as never, { separation: 'border' } as unknown as ThemeSliceContext) as Record<string, string>;
      const bg = emitted['--ai-card-header-bg'] ?? emitted['--ai-table-stripe-bg'];
      expect(referencedVars(bg).length).toBeGreaterThan(0);
      for (const r of referencedVars(bg)) expect(o.has(r), r).toBe(true);
    }
  });
});
