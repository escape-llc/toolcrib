import { describe, it, expect } from 'vitest';
import { ThemeSliceRegistry, getSparseVariables } from '../theme/slice';
import { defineGroupedSlice, defineKindedGroup } from '../theme/groupedSlice';
import { css } from '../theme/cssKinds';
import { setTo } from '../theme/patchAlgebra';
import { ShadowThemeSlice, getShadowVariables, resolveShadow } from '../theme/shadow';
import { MarginThemeSlice } from '../theme/margin';
import { PaddingThemeSlice } from '../theme/padding';
import { generateHarmonyPalette } from '../theme/harmonies';
import { defaultParameters } from '../theme/serverThemeCSS';

describe('Modular Theme Slice Engine', () => {
  it('registers theme slices and computes combined CSS variables', () => {
    const registry = new ThemeSliceRegistry();
    registry.register(MarginThemeSlice);
    registry.register(PaddingThemeSlice);
    registry.register(ShadowThemeSlice);

    expect(registry.getAll().length).toBe(3);

    // #1308 step 7, batch 9b: the four parameter-driven slices are grouped, one group `mode`; the registry is handed that state
    // (the provider hands it the parameter: a section over the viewport, or for shadow a bare depth).
    const vars = registry.computeAllVariables({
      margin: { mode: { base: 'xs' } },
      padding: { mode: { base: 'xl' } },
      shadow: { mode: 'lg' },
    }, { palette: generateHarmonyPalette(defaultParameters), isDarkMode: false });

    // each slice is computed from its own mode: the step variable names the mode.
    expect(vars['--ai-margin-sm']).toContain('var(--ai-scale-xs)');
    expect(vars['--ai-padding-sm']).toContain('var(--ai-scale-xl)');
    expect(vars['--ai-shadow-sm']).toContain('var(--ai-scale-lg)');
  });

  it('generates correct shadow elevation variables', () => {
    const lg = getShadowVariables('lg');
    const sm = getShadowVariables('sm');
    expect(lg['--ai-shadow-md']).toContain('var(--ai-scale-lg)');
    expect(sm['--ai-shadow-md']).toContain('var(--ai-scale-sm)');
    expect(lg['--ai-shadow-md']).not.toBe(sm['--ai-shadow-md']);
  });

  it('generates flat (no shadow) variables for the "none" mode', () => {
    const noneVars = getShadowVariables('none');
    expect(noneVars['--ai-shadow-sm']).toBe('none');
    expect(noneVars['--ai-shadow-md']).toBe('none');
    expect(noneVars['--ai-shadow-lg']).toBe('none');
  });

  describe('resolveShadow', () => {
    it('falls back to the CSS custom property reference when no mode is given', () => {
      expect(resolveShadow(undefined, 'lg')).toBe('var(--ai-shadow-lg)');
    });

    it('resolves the concrete value for a given mode and size', () => {
      expect(resolveShadow('lg', 'sm')).toBe(getShadowVariables('lg')['--ai-shadow-sm']);
    });
  });
});

// #1308 step 7, batch 9c: the fixture is grouped (the legacy `fieldVars` form is gone, and with it the fallback to the
// full result of a slice that declared none).
const choice = <const K extends string, const T extends string>(names: readonly K[], values: readonly T[], fallback: T, emit: (v: T) => Record<K, string>) =>
  defineKindedGroup({
    vars: Object.fromEntries(names.map((n) => [n, 'other'])) as Record<K, 'other'>,
    defaultValue: fallback,
    emit: (v: T) => Object.fromEntries(Object.entries<string>(emit(v)).map(([k, x]) => [k, css.other(x)])) as Record<K, ReturnType<typeof css.other>>,
    normalize: (x) => (values.includes(x as T) ? (x as T) : fallback),
    schema: (z) => z.enum(values as [T, ...T[]]) as never,
  });

const fixtureSlice = defineGroupedSlice({
  id: 'fixture',
  name: 'Fixture',
  category: 'Containers',
  groups: {
    padding: choice(['--fixture-padding', '--fixture-header-padding'], ['compact', 'normal'], 'normal', (v) => {
      const size = v === 'compact' ? '0.5rem' : '1rem';
      return { '--fixture-padding': size, '--fixture-header-padding': size };
    }),
    headerStyle: choice(['--fixture-header-border'], ['flush', 'bordered'], 'bordered', (v) => ({
      '--fixture-header-border': v === 'flush' ? 'none' : '1px solid gray',
    })),
  },
}).theme;

describe('getSparseVariables', () => {
  it('emits only the variables of the groups the patch names', () => {
    const sparse = getSparseVariables(fixtureSlice, { padding: setTo('compact') });

    expect(sparse).toEqual({
      '--fixture-padding': '0.5rem',
      '--fixture-header-padding': '0.5rem',
    });
    expect(sparse['--fixture-header-border']).toBeUndefined();
  });

  it('combines variables from multiple provided groups', () => {
    const sparse = getSparseVariables(fixtureSlice, {
      padding: setTo('compact'),
      headerStyle: setTo('flush'),
    });

    expect(Object.keys(sparse).sort()).toEqual([
      '--fixture-header-border',
      '--fixture-header-padding',
      '--fixture-padding',
    ]);
  });

  it('ignores explicitly-undefined groups', () => {
    const sparse = getSparseVariables(fixtureSlice, { padding: undefined });
    expect(sparse).toEqual({});
  });

  it('returns an empty patch for an empty patch', () => {
    expect(getSparseVariables(fixtureSlice, {})).toEqual({});
  });
});
