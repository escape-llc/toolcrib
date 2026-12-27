/**
 * LAWS.md T96 (closed terms) and T117 (a flat saved state is rejected for every slice; consumer slices use
 * `defineGroupedSlice`).
 * #1308 step 7, batch 9c (the last of step 7): `fieldVars` and hand-written `getCSSVariables` are gone.
 *
 * Contract (#1308 comment 7757591601: "Contract for every batch", the blockers for the end state, ruling D3, and the
 * batch 9c brief). Oracles: the contract's words; the types of the public interface (checked by `tsc`, the lines marked
 * "type law"); the frozen baselines of the earlier batches, which stay green (emission is unchanged, so this batch has
 * none of its own).
 *
 * SPECIFIED SHAPE (the test author's API choices):
 *  - The registry shape KEEPS `getCSSVariables`, derived by `defineGroupedSlice` only. Reason (the smaller change): the
 *    registry loop, the server CSS, fifty `getXVariables` wrappers and the existing suites read it; having the registry
 *    read groups instead would rewrite all of them for no change of output.
 *  - `fieldVars` becomes `ownedVars` (`{ [group]: string[] }`), required, derived from the groups.
 *  - Every grouped member of `ThemeSlice` is required (`ownedVars`, `sparseVariables`, `normalizePatch`, `patchSchema`,
 *    `applyPatch`, `statePatch`, `compileMoves`): a hand-written object is then a type error for `register()`.
 *  - `register()` throws on an object that lacks them or carries `fieldVars`, and does not store it. No message is pinned.
 *  - `getSparseVariables` is `slice.sparseVariables(override, ctx)`; the legacy merge of `defaultState` goes.
 *  - Consumers author with `defineGroupedSlice`, `defineKindedGroup` (a custom `emit(value, ctx)`, which gives the
 *    palette-derived `hue` example) and `css`, exported from the barrel (`#toolcrib`); they are not exported today.
 *  - The colour-fallback scan covers `src/components/**` (component code, as the brief says), comments stripped.
 *
 * EXISTING TESTS (behavioural assertions kept): `fieldVars` readers moved to `ownedVars`; hand-written slices
 * (`slice.test`, `appThemeSlice`, `documentStyles.server.law`, `lazyThemeSliceRegistration`, `serverThemeCSS.law`,
 * `serverThemeCSS.sanitize`) rebuilt with `defineGroupedSlice`; assertions on a component's painted colour compare with
 * the colour fallback stripped (`testUtils/slicesBatch9c.ts`). One assertion is retired with the behaviour it pinned:
 * `slice.test` "falls back to the full computed result when the slice has no fieldVars" (that legacy branch is removed).
 * The CLI's detection moves to `defineGroupedSlice` (`cli/test/exportPatches.test.js` and its fixture). The docs
 * generator's object-literal requirement is exercised by `docsInSync.test` over every built-in slice, Card's
 * `{ ...grouped.theme, id, name }` form included. The repo has no checker that type-checks docs samples; the API the
 * samples must use is type-checked here and in `appThemeSlice.test`.
 *
 * STATE-SHAPE REMNANTS found at d87e310 (brief item 5): editor controls with a flat patch: 0 (every control uses
 * `moves`); components building a flat patch: 0 (Calendar, RangeCalendar, FileUpload, RadioGroup, Text all build group
 * patches); flat demo overrides: 0; slices missing a `ToolcribSlicePatchMap` entry: none expected (the type law below).
 * These are pinned (true today). The literal colour fallbacks are the one remnant left (about 330 sites in components).
 *
 * DOUBTS (rulings assumed; the arbiter confirms or amends):
 *  D1 `ownedVars` is the new name of the ownership map.
 *  D2 `register()` rejects by shape, not by provenance: `{ ...grouped.theme, getCSSVariables: custom }` is not detected
 *     at runtime or by type. Rejecting it would need a brand; say so if wanted.
 *  D3 literal fallbacks in `src/theme` (interactionStyles, colorVariant, presetThemes, serverThemeCSS, SurfaceContext,
 *     14 sites) are NOT scanned: they are not component code. Ruling wanted if they go too.
 *  D4 `<ThemeEditor sliceControls>`'s JSDoc still says `onChange` takes a partial state; for a grouped slice it takes a
 *     patch. Not asserted (the wording is the implementer's), but it is wrong once consumers author grouped slices.
 *  D5 a consumer's ids are detected by the CLI from any `id:` literal in a file calling `defineGroupedSlice`, as before.
 *
 * MUTATION PROOFS (plausible misreadings, and the law that catches each):
 *  M1  `fieldVars` kept on `ThemeSlice` or derived alongside `ownedVars` -> "has no fieldVars", the scan.
 *  M2  `ownedVars` missing a group or a variable -> "ownedVars is the groups' variables".
 *  M3  a hand-written `getCSSVariables` left in a slice file -> "only the type member and the derivation define it".
 *  M4  the legacy merge left in `getSparseVariables` -> "slice.ts calls getCSSVariables once".
 *  M5  `register()` with no runtime check, or one that stores before throwing -> "register rejects a hand-written slice".
 *  M6  grouped members left optional -> the type laws.
 *  M7  `defineGroupedSlice` / `defineKindedGroup` / `css` not exported -> "the barrel exports the authoring API".
 *  M8  the docs still teaching the old form -> "docs" laws.
 *  M9  a literal colour fallback left in a component -> the fallback scan.
 *  M10 an editor control emitting a flat key -> "every editor control emits only strict patches".
 *  M11 a slice with no patch map entry -> "every slice state has a patch entry".
 *  M12 the persisted-theme schema accepting a flat state -> "a saved flat state is rejected".
 *  M13 a component building a flat override -> "no component builds a flat patch".
 *  M14 a flat demo override -> "demo overrides are group patches".
 *  M15 the CLI still detecting `: ThemeSlice<` -> `cli/test/exportPatches.test.js`.
 *
 * MUTATION RUN AT d87e310 (src reverted after; only the laws that pass against today's code can see a mutant):
 *  caught: M3 (`getCSSVariables` added to KbdSlice), M10 (one editor control calls `onChange({ step })`), M12 (the
 *  persisted schema ignores `patchSchema`), M13 (Calendar builds `{ cellSize: size }`), M14 (a flat Kbd override in the
 *  demo), M11 (the Kbd patch map entry removed: `tsc` error at `PATCH_MAP_LAW`).
 *  NOT RUN: M1, M2, M4 to M9 and M15. Their laws fail at d87e310 by construction (the mutant is today's code or needs
 *  the implementation); the arbiter plants them once it exists.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { isValidElement,type ReactElement, type ReactNode } from 'react';
import { renderHook, cleanup } from '@testing-library/react';
import { z } from 'zod';
import * as toolkit from '../index';
import { globalThemeSliceRegistry, ThemeSliceRegistry, getSparseVariables, type ThemeSlice } from '../theme/slice';
import { ensureThemeSlicesRegistered } from '../theme/registerThemeSlices';
import { defineGroupedSlice, defineKindedGroup } from '../theme/groupedSlice';
import { css } from '../theme/cssKinds';
import { setTo } from '../theme/patchAlgebra';
import { isThemeSnapshotLike } from '../theme/themePersistence';
import { SLICE_EDITOR_CONTROLS } from './testUtils/slicesBatch8c';
import type { ToolcribSliceStateMap, ToolcribSlicePatchMap } from '../theme/sliceStateMap';
import { LITERAL_COLOR_FALLBACK, readRepo, stripColorFallbacks, walk } from './testUtils/slicesBatch9c';

// ------------------------------------------------------------------------------------------------ type laws (tsc)
type Has<K extends string> = K extends keyof ThemeSlice ? true : false;
type IsRequired<K extends keyof ThemeSlice> = undefined extends ThemeSlice[K] ? false : true;
/** type law: the public slice type has no `fieldVars`, has `ownedVars`, and no grouped member is optional. */
export const TYPE_LAWS: [
  Has<'fieldVars'> extends false ? true : never,
  Has<'ownedVars'> extends true ? true : never,
] = [true, true];
type Grouped = 'ownedVars' | 'sparseVariables' | 'normalizePatch' | 'patchSchema' | 'applyPatch' | 'statePatch' | 'compileMoves';
export const REQUIRED_LAWS: { [K in Grouped]: K extends keyof ThemeSlice ? (IsRequired<K> extends true ? true : never) : never } = {
  ownedVars: true, sparseVariables: true, normalizePatch: true, patchSchema: true, applyPatch: true, statePatch: true, compileMoves: true,
};
/** type law: every slice state has a patch entry (the brief's `ToolcribSlicePatchMap`). */
export const PATCH_MAP_LAW: [Exclude<keyof ToolcribSliceStateMap, keyof ToolcribSlicePatchMap>] extends [never] ? true : never = true;

const priority = () =>
  defineGroupedSlice({
    id: 'law-9c-priority',
    name: 'Priority',
    category: 'Data Display',
    groups: {
      hue: defineKindedGroup({
        vars: { '--app-9c-bg': 'color' },
        defaultValue: { hue: 20 },
        emit: (v: { hue: number }, ctx) => ({ '--app-9c-bg': css.color(ctx ? `hsl(${v.hue} 50% ${ctx.isDarkMode ? 20 : 80}%)` : 'var(--ai-color-primary)') }),
        normalize: (x) => (typeof x === 'object' && x !== null && typeof (x as { hue?: unknown }).hue === 'number' ? { hue: (x as { hue: number }).hue } : { hue: 20 }),
        schema: (zod) => zod.strictObject({ hue: zod.number() }),
      }),
    },
  });

/** The old, hand-written form. */
const handWritten = {
  id: 'law-9c-hand', name: 'Hand', category: 'Data Display' as const, defaultState: { hue: 1 },
  getCSSVariables: () => ({ '--app-9c-hand': '1' }),
};

/** Never called: each `@ts-expect-error` must stay an error (type law). */
export function typeOnly(registry: ThemeSliceRegistry) {
  const theme = priority().theme;
  registry.register(theme);
  registry.register({ ...theme, id: 'renamed', name: 'Renamed' });
  // @ts-expect-error a hand-written slice is not a ThemeSlice
  registry.register(handWritten);
  // @ts-expect-error fieldVars is not a member of ThemeSlice
  const legacy: ThemeSlice = { ...theme, fieldVars: {} };
  return legacy;
}

// ------------------------------------------------------------------------------------------------ type and runtime
const builtIns = () => {
  ensureThemeSlicesRegistered();
  return globalThemeSliceRegistry.getAll();
};

afterEach(cleanup);

describe('every registered slice is grouped: ownedVars, no fieldVars', () => {
  it('has no fieldVars', () => {
    const slices = builtIns();
    expect(slices.length).toBeGreaterThan(40);
    for (const s of slices) expect('fieldVars' in s, s.id).toBe(false);
  });

  it('ownedVars is the groups\' variables: one entry per group of the state, and nothing emitted is unowned', () => {
    for (const s of builtIns()) {
      const owned = (s as unknown as { ownedVars?: Record<string, string[]> }).ownedVars;
      expect(owned, s.id).toBeDefined();
      expect(Object.keys(owned!).sort(), s.id).toEqual(Object.keys(s.defaultState).sort());
      const all = new Set(Object.values(owned!).flat());
      for (const name of Object.keys(s.getCSSVariables(s.defaultState))) expect(all.has(name), `${s.id} ${name}`).toBe(true);
    }
  });

  it('a consumer slice has the same derived map', () => {
    expect((priority().theme as unknown as { ownedVars?: unknown }).ownedVars).toEqual({ hue: ['--app-9c-bg'] });
  });
});

const SCANNED = ['src', 'demo', 'cli/src', 'ai-docs', 'templates', 'llms.txt', 'llms-full.txt'].flatMap((d) => walk(d));

describe('source scans: fieldVars and hand-written getCSSVariables are gone', () => {
  it('the scan reads the trees it claims to', () => {
    for (const f of ['src/theme/slice.ts', 'demo/App.tsx', 'cli/src/lib/exportPatches.js', 'ai-docs/core/theme-slices.md', 'ai-docs/templates/CORE.md.hbs', 'llms-full.txt']) {
      expect(SCANNED).toContain(f);
    }
  });

  it('`fieldVars` appears nowhere in src, demo, cli, ai-docs or templates', () => {
    expect(SCANNED.filter((f) => /\bfieldVars\b/.test(readRepo(f)))).toEqual([]);
  });

  /** A definition (`getCSSVariables:` / `getCSSVariables(` not reached through a `.`), comments stripped. */
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
  const definitions = (src: string) => strip(src).match(/(?<![.\w])getCSSVariables\s*[:(]/g)?.length ?? 0;

  it('only the type member (slice.ts) and the derivation (groupedSlice.ts) define getCSSVariables', () => {
    const defining = walk('src', /\.tsx?$/).filter((f) => definitions(readRepo(f)) > 0).sort();
    expect(defining).toEqual(['src/theme/groupedSlice.ts', 'src/theme/slice.ts']);
    expect(definitions(readRepo('src/theme/slice.ts'))).toBe(1);
    expect(definitions("const s = { getCSSVariables: () => ({}) };"), 'self-test').toBe(1);
    expect(definitions("return xGrouped.theme.getCSSVariables(state);"), 'self-test').toBe(0);
  });

  it('slice.ts calls getCSSVariables once (computeAllVariables): getSparseVariables has no legacy branch', () => {
    expect(strip(readRepo('src/theme/slice.ts')).match(/\.getCSSVariables\s*\(/g)).toHaveLength(1);
  });

  it('getSparseVariables is the slice\'s sparseVariables, for a patch and for none', () => {
    const theme = priority().theme;
    const patch = { hue: setTo({ hue: 200 }) };
    expect(getSparseVariables(theme, patch)).toEqual(theme.sparseVariables!(patch));
    expect(getSparseVariables(theme, {})).toEqual({});
  });
});

// ------------------------------------------------------------------------------------------------ consumer authoring (D3)
describe('consumer slices are authored with defineGroupedSlice (D3)', () => {
  it('the barrel exports the authoring API', () => {
    const barrel = toolkit as unknown as Record<string, unknown>;
    expect(barrel.defineGroupedSlice).toBe(defineGroupedSlice);
    expect(barrel.defineKindedGroup).toBe(defineKindedGroup);
    expect(barrel.css).toBe(css);
  });

  it('register takes a grouped theme, also spread with another id and name', () => {
    const registry = new ThemeSliceRegistry();
    const theme = priority().theme;
    registry.register(theme);
    registry.register({ ...theme, id: 'other', name: 'Other' });
    expect(registry.getAll().map((s) => s.id)).toEqual(['law-9c-priority', 'other']);
  });

  it.each([
    ['a hand-written getCSSVariables', handWritten],
    ['a hand-written getCSSVariables and fieldVars', { ...handWritten, fieldVars: { hue: ['--app-9c-hand'] } }],
    ['a grouped theme carrying fieldVars', { ...priority().theme, id: 'law-9c-hand', fieldVars: {} }],
  ])('register rejects %s and does not store it', (_label, slice) => {
    const registry = new ThemeSliceRegistry();
    expect(() => registry.register(slice as never)).toThrow();
    expect(registry.get('law-9c-hand')).toBeUndefined();
  });

  it('a custom kind derives its value from the theme context, in the root values and in an instance override', () => {
    const registry = new ThemeSliceRegistry();
    const theme = priority().theme;
    registry.register(theme);
    const dark = { isDarkMode: true } as never;
    expect(registry.computeAllVariables({}, dark)).toEqual({ '--app-9c-bg': 'hsl(20 50% 20%)' });
    expect(getSparseVariables(theme, { hue: setTo({ hue: 200 }) }, dark)).toEqual({ '--app-9c-bg': 'hsl(200 50% 20%)' });
  });
});

describe('a saved theme holding a flat state is rejected for every slice (M12)', () => {
  it('rejects a flat key and a whole state, and takes the empty patch', () => {
    const slices = builtIns();
    for (const s of slices) {
      const saved = (entry: unknown) => isThemeSnapshotLike({ schemaVersion: 1, sliceStates: { [s.id]: entry } });
      expect(saved({}), `${s.id} empty`).toBe(true);
      expect(saved({ law9cFlatKey: 'md' }), `${s.id} flat key`).toBe(false);
      expect(saved(s.defaultState), `${s.id} state`).toBe(false);
    }
    // Three schema parses per built-in slice: 5.3 s locally under coverage, about 3x that on CI (#1332).
  }, 45_000);
});

// ------------------------------------------------------------------------------------------------ consumer docs
const DOCS = ['ai-docs/core/theme-slices.md', 'ai-docs/templates/CORE.md.hbs', 'ai-docs/CORE.md', 'llms-full.txt'];
describe('consumer docs teach grouped authoring only (D3)', () => {
  it.each([...DOCS, 'ai-docs/core/overrides.md'])('%s names defineGroupedSlice and never the old form', (file) => {
    const text = readRepo(file);
    expect(text).toContain('defineGroupedSlice');
    expect(text).not.toMatch(/getCSSVariables|fieldVars|:\s*ThemeSlice</);
  });

  /** The tsx samples that author a slice. */
  const samples = (file: string) => [...readRepo(file).matchAll(/```tsx?\r?\n([\s\S]*?)```/g)].map((m) => m[1]).filter((c) => c.includes('defineGroupedSlice('));

  it.each(DOCS)('%s: the palette-derived example is a custom kind whose emit reads ctx.palette, and is registered', (file) => {
    const code = samples(file).find((c) => /\bhue\b/.test(c));
    expect(code, 'a tsx sample authoring the hue slice').toBeDefined();
    expect(code).toContain('defineKindedGroup');
    expect(code).toMatch(/emit\s*(?::\s*)?\([^)]*\bctx\b/);
    expect(code).toContain('ctx.palette');
    expect(code).toContain('globalThemeSliceRegistry.register(');
  });
});

// ------------------------------------------------------------------------------------------------ state-shape remnants
/** Calls `onChange` of every control element in the tree with every value it offers. */
function drive(node: ReactNode): void {
  if (Array.isArray(node)) return node.forEach(drive);
  if (!isValidElement(node)) return;
  const { type, props } = node as ReactElement<Record<string, any>>;
  if (typeof props.onChange === 'function') {
    if (Array.isArray(props.options)) props.options.forEach((o: { value: string }) => props.onChange(o.value));
    else if (props.checked !== undefined) [true, false].forEach((v) => props.onChange(v));
    else if (props.edge !== undefined) [{ line: 'none' }, { line: 'solid', width: 'hairline' }].forEach((v) => props.onChange(v));
    else if (props.min !== undefined) [props.min, props.max].forEach((v) => props.onChange(v));
  }
  // A control with its own component (VuMeter) is rendered to reach its slider.
  if (typeof type === 'function' && 'state' in props) {
    const { result } = renderHook(() => (type as (p: unknown) => ReactNode)(props));
    drive(result.current);
    return;
  }
  drive(props.children);
}

describe('state-shape remnants (pinned: true at d87e310)', () => {
  it('every editor control emits only patches the slice\'s strict schema takes (M10)', () => {
    let emitted = 0;
    for (const s of builtIns()) {
      const control = SLICE_EDITOR_CONTROLS[s.id];
      if (!control) continue;
      const patches: unknown[] = [];
      drive(control(s.defaultState, (p) => patches.push(p)));
      expect(patches.length, `${s.id}: no change was driven`).toBeGreaterThan(0);
      for (const p of patches) {
        expect(s.patchSchema!(z).safeParse(p).success, `${s.id} ${JSON.stringify(p)}`).toBe(true);
        expect(Object.keys(p as object).length, `${s.id} empty patch`).toBeLessThanOrEqual(1);
      }
      emitted += patches.length;
      cleanup();
    }
    expect(emitted).toBeGreaterThan(200);
  });

  /** The object literal an override hook is handed, when it is handed one. */
  const literals = (src: string) => [...src.matchAll(/use(?:InstanceScoped|Slice)Overrides\(\s*\w+\s*,\s*\{([^\n]*)\}\s*\)\s*;/g)].map((m) => m[1]);
  const keyed = (body: string) => [...body.replace(/\([^()]*\{[^{}]*\}[^()]*\)/g, '()').matchAll(/(?:^|,)\s*(\w+)\s*:\s*([^,]+)/g)].map((m) => [m[1], m[2]] as const);

  it('no component builds a flat patch: every key it writes is a group patch (M13)', () => {
    const found: string[] = [];
    let seen = 0;
    for (const f of walk('src/components', /\.tsx?$/)) {
      for (const body of literals(readRepo(f))) {
        seen++;
        for (const [key, value] of keyed(body)) if (key !== 'subtheme' && !/^\s*(setTo|shift)\(/.test(value)) found.push(`${f}: ${key}: ${value}`);
      }
    }
    expect(seen, 'non-vacuous').toBeGreaterThan(3);
    expect(found).toEqual([]);
    expect(keyed(' cellSize: size, ...overrides').map(([k]) => k), 'self-test').toEqual(['cellSize']);
  });

  it('demo overrides are group patches (M14)', () => {
    const bodies = walk('demo', /\.tsx$/).flatMap((f) => [...readRepo(f).matchAll(/\boverrides=\{\{(.*?)\}\}/g)].map((m) => m[1].trim()));
    expect(bodies.length).toBeGreaterThan(5);
    expect(bodies.filter((b) => b !== '' && !/^\w+: (setTo|shift)\(/.test(b))).toEqual([]);
  });
});

describe('no literal colour fallback is left in component code', () => {
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');

  it('the scan can fail (self-test)', () => {
    for (const bad of ["'var(--ai-color-border, #e5e7eb)'", 'var(--ai-color-${type}-bg, #fff)', 'var(--ai-x, var(--ai-color-text,#000))', 'var(--ai-color-info-bg, rgba(0,0,0,.1))']) {
      expect(bad.match(LITERAL_COLOR_FALLBACK), bad).toHaveLength(1);
    }
    for (const ok of ['var(--ai-color-border)', 'var(--ai-radius-sm, 4px)', 'var(--ai-toast-shadow, none)', 'var(--ai-viewer-caption-bg, transparent)', 'var(--ai-color-primary, var(--ai-color-text))']) {
      expect(ok.match(LITERAL_COLOR_FALLBACK), ok).toBeNull();
    }
    expect(stripColorFallbacks('1px solid var(--ai-color-border, #e5e7eb)')).toBe('1px solid var(--ai-color-border)');
  });

  it('src/components holds no `var(--ai-color-x, <literal>)` (M9)', () => {
    const left = walk('src/components', /\.tsx?$/).flatMap((f) => (strip(readRepo(f)).match(LITERAL_COLOR_FALLBACK) ?? []).map((m) => `${f}: ${m}`));
    expect(left.length, left.slice(0, 10).join('\n')).toBe(0);
  });
});
