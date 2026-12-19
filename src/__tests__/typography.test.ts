import { describe, it, expect } from 'vitest';
import {
  getTypographyVariables,
  TypographyThemeSlice,
  defaultTypographyState,
  FONT_MONO_FALLBACK,
  type FontFamilyPreset,
  type MonoFamilyPreset,
} from '../theme/typography';

// #1308 step 7, batch 9a: typography is grouped. The state is one group per field: the two families are choices (`{ family }`), the
// master font size and the line height are clamped numbers (`{ value }`). Every behavioural assertion of the flat tests is kept.
const state = (fontFamily: FontFamilyPreset, monoFamily: MonoFamilyPreset, masterFontSize: number, baseLineHeight: number) => ({
  fontFamily: { family: fontFamily },
  monoFamily: { family: monoFamily },
  masterFontSize: { value: masterFontSize },
  baseLineHeight: { value: baseLineHeight },
});
const sorted = (xs: readonly string[] | undefined): string[] => [...(xs ?? [])].sort();

describe('Typography Theme Slice Engine', () => {
  it('generates the system font stack and px font size by default', () => {
    const vars = getTypographyVariables(state('system', 'system', 16, 1.5));

    expect(vars['--ai-font-sans']).toBe('Inter, system-ui, Avenir, Helvetica, Arial, sans-serif');
    expect(vars['--ai-font-size-base']).toBe('16px');
  });

  it('switches to the serif and monospace stacks', () => {
    expect(getTypographyVariables(state('serif', 'system', 16, 1.5))['--ai-font-sans']).toContain('Georgia');
    expect(getTypographyVariables(state('monospace', 'system', 16, 1.5))['--ai-font-sans']).toContain('Consolas');
  });

  it('scales --ai-font-size-base with the raw px number', () => {
    expect(getTypographyVariables(state('system', 'system', 20, 1.5))['--ai-font-size-base']).toBe('20px');
  });

  it('emits --ai-line-height as the raw unitless multiplier, controlling body-text density', () => {
    expect(getTypographyVariables(state('system', 'system', 16, 1.5))['--ai-line-height']).toBe('1.5');
    expect(getTypographyVariables(state('system', 'system', 16, 1.8))['--ai-line-height']).toBe('1.8');
  });

  it('exports correct ThemeSlice metadata', () => {
    expect(TypographyThemeSlice.id).toBe('typography');
    expect(TypographyThemeSlice.category).toBe('Layout Primitives');
    expect(TypographyThemeSlice.defaultState.fontFamily).toEqual({ family: 'system' });
    expect(TypographyThemeSlice.defaultState.masterFontSize).toEqual({ value: 16 });
    expect(TypographyThemeSlice.defaultState.baseLineHeight).toEqual({ value: 1.5 });
  });

  it('lists --ai-line-height under baseLineHeight in the derived field map so a sparse baseLineHeight-only override emits just that variable', () => {
    expect(TypographyThemeSlice.fieldVars?.baseLineHeight).toEqual(['--ai-line-height']);
  });

  it('derives --ai-font-size-control-sm/md/lg as ratios of masterFontSize (75%/87.5%/100%), so every sized control rescales with the one slider', () => {
    const vars = getTypographyVariables(state('system', 'system', 16, 1.5));
    expect(vars['--ai-font-size-control-sm']).toBe('12px');
    expect(vars['--ai-font-size-control-md']).toBe('14px');
    expect(vars['--ai-font-size-control-lg']).toBe('16px');

    const scaled = getTypographyVariables(state('system', 'system', 20, 1.5));
    expect(scaled['--ai-font-size-control-sm']).toBe('15px');
    expect(scaled['--ai-font-size-control-md']).toBe('17.5px');
    expect(scaled['--ai-font-size-control-lg']).toBe('20px');
  });

  it('emits --ai-font-mono for each monoFamily preset, led by the preset font and ending in monospace', () => {
    const mono = (monoFamily: MonoFamilyPreset) =>
      getTypographyVariables({ ...defaultTypographyState, monoFamily: { family: monoFamily } })['--ai-font-mono'];
    expect(mono('system')).toBe(FONT_MONO_FALLBACK);
    expect(mono('system').startsWith('ui-monospace')).toBe(true);
    expect(mono('cascadia').startsWith('"Cascadia Code"')).toBe(true);
    expect(mono('fira').startsWith('"Fira Code"')).toBe(true);
    expect(mono('courier').startsWith('"Courier New"')).toBe(true);
    for (const p of ['system', 'cascadia', 'fira', 'courier'] as const) expect(mono(p).endsWith('monospace')).toBe(true);
  });

  it('the legacy monospace fontFamily preset reuses the same mono stack', () => {
    expect(getTypographyVariables({ ...defaultTypographyState, fontFamily: { family: 'monospace' } })['--ai-font-sans']).toBe(FONT_MONO_FALLBACK);
  });

  it('falls back to the default mono stack when persisted state predates monoFamily', () => {
    const { monoFamily: _omit, ...legacy } = defaultTypographyState;
    const vars = getTypographyVariables(legacy as never);
    expect(vars['--ai-font-mono']).toBe(FONT_MONO_FALLBACK);
  });

  it('lists --ai-font-mono under monoFamily in the derived field map', () => {
    expect(TypographyThemeSlice.defaultState.monoFamily).toEqual({ family: 'system' });
    expect(TypographyThemeSlice.fieldVars?.monoFamily).toEqual(['--ai-font-mono']);
  });

  it('lists all three control-font-size variables under masterFontSize in the derived field map, alongside --ai-font-size-base itself and the five ladder sizes', () => {
    // the flat assertion was an exact ordered list; the order of a derived map is not part of the contract, the set is
    expect(sorted(TypographyThemeSlice.fieldVars?.masterFontSize)).toEqual(sorted([
      '--ai-font-size-base',
      '--ai-font-size-control-sm',
      '--ai-font-size-control-md',
      '--ai-font-size-control-lg',
      '--ai-font-size-xs',
      '--ai-font-size-sm',
      '--ai-font-size-md',
      '--ai-font-size-lg',
      '--ai-font-size-xl',
    ]));
  });
});
