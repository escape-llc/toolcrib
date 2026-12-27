/**
 * Issue #1232 (scale step: thickness literals). Oracles: the issue's step-0b amendment
 * (arbiter rulings), nothing else.
 *
 * Contract, in the amendment's own terms:
 *   - Kbd: `raised` resolves to thickness `md`; `flat` resolves to `thin`, never `calc(thin ...)`.
 *   - Tab underline: `resolveSize('thickness', 'md')` inside the border shorthand, independent
 *     of `activeBorderWidth`.
 *   - Toast stripe: factor 2.5 at `md`; `border-only` is `none` (`0`).
 *   - Slider cap face: the thickness `md` calc in `background-size`, both orientations; `thin`
 *     is invalid there.
 *   - Focus ring: width and offset are the same step (`md`), built by `resolveSize`, written in
 *     interactionStyles.ts and Combobox.tsx. The ring has no variable of its own: harmonies.ts
 *     no longer emits `--ai-focus-ring-width` / `-offset`, and `--ai-scale` and
 *     `--ai-unit-thickness` carry `@property` initial values so it resolves with no provider.
 *   - Out of scope and untouched: the slice-variable fallbacks in Kbd.tsx and Toast.tsx, the
 *     radius fallback, ToggleGroup; `appearance` and `accentStyle` stay kinds.
 *
 * The default scale resolves thickness `md` to 0.125rem (unit 0.125rem x scale 1 x step 1).
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './testUtils/ladderScan';
import { resolveSize, sizeTokens, scaleInitialValuesCSS, SCALE_UNITS, STEP_MULTIPLIERS } from '../theme/scale';
import { getKbdVariables, defaultKbdState, KbdThemeSlice } from '../components/Kbd/KbdSlice';
import { getToastVariables, defaultToastState, ToastThemeSlice } from '../components/Toast/ToastSlice';
import { getSliderVariables, defaultSliderState, SliderThemeSlice } from '../components/Form/SliderSlice';
import { getTabVariables, defaultTabState } from '../components/TabStrip/TabSlice';
import { generateHarmonyPalette, paletteToCSSVariables } from '../theme/harmonies';
import { defaultParameters } from '../theme/serverThemeCSS';

const SRC = path.join(REPO_ROOT, 'src');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
/** Executable text only: block and line comments dropped. */
const code = (rel: string) => read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const T_MD = resolveSize('thickness', 'md');

describe('the thickness md expression the sites must use', () => {
  it('is the calc over the thickness unit, the global scale and the md step, and equals 0.125rem at defaults', () => {
    expect(T_MD).toMatch(/^calc\(var\(--ai-unit-thickness\) \* var\(--ai-scale\) \* var\(--ai-scale-md\)( \* 1)?\)$/);
    expect(SCALE_UNITS.thickness).toBe('0.125rem');
    expect(STEP_MULTIPLIERS.md).toBe(1);
  });
  it('resolveSize / sizeTokens give `thin` only for the hairline sentinel, and never inside a calc', () => {
    expect(resolveSize('thickness', 'hairline')).toBe('thin');
    expect(sizeTokens('thickness', 'hairline', [1, 1])).toBe('thin thin');
    for (const s of ['xs', 'sm', 'md', 'lg', 'xl'] as const) expect(resolveSize('thickness', s)).not.toMatch(/thin/);
  });
});

describe('Kbd: raised is thickness md, flat is `thin`', () => {
  // #1308 step 7: Kbd is grouped; the one group is `bottomEdge`, holding `{ appearance }`
  const v = (appearance: unknown) => getKbdVariables({ ...defaultKbdState, bottomEdge: { appearance } } as never)['--ai-kbd-border-bottom-width'];
  it('the default (raised) emits the md calc', () => {
    expect(defaultKbdState.bottomEdge.appearance).toBe('raised');
    expect(getKbdVariables()['--ai-kbd-border-bottom-width']).toBe(T_MD);
    expect(v('raised')).toBe(T_MD);
  });
  it('flat emits exactly the keyword `thin`, never a calc around it', () => {
    expect(v('flat')).toBe('thin');
    expect(v('flat')).not.toMatch(/calc/);
  });
  it('an unknown or legacy appearance falls back to raised', () => {
    for (const bad of ['banana', undefined, null, 3]) expect(v(bad), String(bad)).toBe(T_MD);
  });
  it('appearance is still a kind (raised | flat) driving the one variable, with no new state field', () => {
    expect(Object.keys(KbdThemeSlice.defaultState)).toEqual(['bottomEdge']);
    expect(KbdThemeSlice.defaultState).toEqual({ bottomEdge: { appearance: 'raised' } });
    expect(KbdThemeSlice.ownedVars).toEqual({ bottomEdge: ['--ai-kbd-border-bottom-width'] });
  });
});

describe('Toast: stripe is thickness md at factor 2.5; border-only is none', () => {
  // #1308 step 7 batch 2: Toast is grouped; the accent is the choice group `accent`, holding `{ style }`
  const w = (style: unknown) => getToastVariables({ ...defaultToastState, accent: { style } } as never)['--ai-toast-accent-width'];
  it('stripe emits resolveSize(thickness, md, 2.5)', () => {
    expect(defaultToastState.accent.style).toBe('stripe');
    expect(w('stripe')).toBe(resolveSize('thickness', 'md', 2.5));
    expect(w('stripe')).toMatch(/\* 2\.5\)$/);
    expect(getToastVariables()['--ai-toast-accent-width']).toBe(resolveSize('thickness', 'md', 2.5));
  });
  it('border-only is the bare 0 (what `none` resolves to), not 0rem and not a calc', () => {
    expect(w('border-only')).toBe('0');
    expect(w('border-only')).toBe(resolveSize('thickness', 'none'));
  });
  it('the accent stays a kind driving the one variable, with no new state field', () => {
    expect(Object.keys(ToastThemeSlice.defaultState).sort()).toEqual(Object.keys(defaultToastState).sort());
    expect(Object.keys(defaultToastState).sort()).toEqual(['accent', 'shadow']);
    expect(ToastThemeSlice.ownedVars?.accent).toEqual(['--ai-toast-accent-width']);
    expect(Object.keys(defaultToastState)).not.toContain('accentWidth');
  });
});

describe('Slider cap face: thickness md calc in background-size, both orientations', () => {
  // #1308 step 7 batch 7: Slider is grouped; the thumb is the sum `thumb` = `{ shape, size }`
  const cap = getSliderVariables({ ...defaultSliderState, thumb: { shape: 'cap', size: 'md' } } as never);
  const faceH = cap['--ai-slider-thumb-face'];
  const faceV = cap['--ai-slider-thumb-face-vertical'];
  it('the face (horizontal slider, narrow tall cap) sizes the centre line as `<thickness md> 100%`', () => {
    expect(faceH).toContain('180deg');
    expect(faceH).toContain(`center / ${T_MD} 100% no-repeat`);
  });
  it('the vertical face sizes the centre line as `100% <thickness md>`', () => {
    expect(faceV).toContain('90deg');
    expect(faceV).toContain(`center / 100% ${T_MD} no-repeat`);
  });
  it('neither face holds the 0.125rem literal, and `thin` never appears (invalid in background-size)', () => {
    for (const f of [faceH, faceV]) {
      expect(f).not.toMatch(/0\.125rem/);
      expect(f).not.toMatch(/\bthin\b/);
      expect(f).not.toMatch(/calc\(thin/);
    }
  });
  it('no emitted Slider variable, in either shape, holds a 0.125rem literal or `thin`', () => {
    for (const shape of ['round', 'cap']) {
      const all = Object.values(getSliderVariables({ ...defaultSliderState, thumb: { shape, size: 'md' } } as never)).join('\n');
      expect(all, shape).not.toMatch(/0\.125rem|\bthin\b/);
    }
  });
  it('the shape stays a kind: the thumb group owns the size, width, height, radius and both faces, in both shapes', () => {
    expect([...(SliderThemeSlice.ownedVars?.thumb ?? [])].sort()).toEqual([
      '--ai-slider-thumb-face', '--ai-slider-thumb-face-vertical', '--ai-slider-thumb-height', '--ai-slider-thumb-radius', '--ai-slider-thumb-size', '--ai-slider-thumb-width',
    ]);
  });
});

describe('Tab underline: thickness md inside the border shorthand, independent of activeBorderWidth', () => {
  // var() fallbacks are not part of the contract (#1308 step 5, B1).
  const active = (width: unknown, variant = 'underline') => {
    const edge = width === 'none' ? { line: 'none' } : { line: 'solid', width };
    const value = getTabVariables({ ...defaultTabState, active: { variant, subtheme: 'primary', edge } } as never)['--ai-tab-active-border'];
    return value.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
  };
  const EXPECTED = `${T_MD} solid var(--ai-color-primary)`;
  it('emits `<thickness md> solid <active colour>`', () => {
    expect(active('hairline')).toBe(EXPECTED);
  });
  it('is the same for every activeBorderWidth: hairline, none, each step, and garbage', () => {
    for (const w of ['hairline', 'none', 'xs', 'sm', 'md', 'lg', 'xl', 'banana', undefined, 3]) expect(active(w), String(w)).toBe(EXPECTED);
  });
  it('never carries `thin` or the 0.125rem literal', () => {
    expect(active('hairline')).not.toMatch(/\bthin\b|0\.125rem/);
  });
  it('the other variants are unchanged: cards follows activeBorderWidth, pills and segment are none', () => {
    expect(active('hairline', 'cards')).toBe('thin solid var(--ai-color-border)');
    expect(active('pills', 'pills')).toBe('none');
    expect(active('none', 'segment')).toBe('none');
  });
});

describe('focus ring: width and offset are the thickness md calc, with no variable of their own', () => {
  const lightVars = paletteToCSSVariables(generateHarmonyPalette({ ...defaultParameters, isDarkMode: false }), 'md', 'md', 'md', false);
  const darkVars = paletteToCSSVariables(generateHarmonyPalette({ ...defaultParameters, isDarkMode: true }), 'md', 'md', 'md', true);

  it('harmonies no longer emits --ai-focus-ring-width or --ai-focus-ring-offset, in either mode', () => {
    for (const vars of [lightVars, darkVars]) {
      expect(Object.keys(vars).filter((k) => /focus-ring-(width|offset)/.test(k))).toEqual([]);
      expect(Object.values(vars).join('\n')).not.toMatch(/focus-ring-(width|offset)/);
    }
  });
  it('the ring colour variable is still emitted (only width and offset went)', () => {
    expect(lightVars['--ai-color-focus-ring']).toBeTruthy();
  });
  it('harmonies.ts source never names the two variables, and holds no 0.125rem literal', () => {
    const src = code('theme/harmonies.ts');
    expect(src).not.toMatch(/focus-ring-(width|offset)/);
    expect(src).not.toMatch(/0\.125rem/);
  });
  it('the width and the offset are the same step: one expression, thickness md, following --ai-scale', () => {
    expect(T_MD).toContain('var(--ai-scale)');
    expect(T_MD).toContain('var(--ai-scale-md)');
    expect(T_MD).toContain('var(--ai-unit-thickness)');
  });
  it('without a provider the ring resolves: --ai-scale, --ai-scale-md and --ai-unit-thickness have @property initial values', () => {
    const css = scaleInitialValuesCSS();
    expect(css).toMatch(/@property --ai-scale \{[^}]*initial-value: 1;/);
    expect(css).toMatch(/@property --ai-scale-md \{[^}]*initial-value: 1;/);
    expect(css).toMatch(/@property --ai-unit-thickness \{[^}]*initial-value: 0\.125rem;/);
    // Browsers register a rem initial value only under the universal syntax (#1308 ruling).
    expect(css).toMatch(/@property --ai-unit-thickness \{[^}]*syntax: '\*';/);
  });
  it('Combobox writes the ring from the same expression and no provider-only ring variable', () => {
    // The chip-remove ring box is a first-paint rule, so it sits beside the component (#1303).
    const src = read('components/Form/Combobox.tsx') + read('components/Form/comboboxFirstPaint.ts');
    expect(src).not.toMatch(/--ai-focus-ring-(width|offset)/);
    expect(src).toMatch(/outline:[^\n]*resolveSize\('thickness', 'md'\)[^\n]*solid transparent/);
    expect(src).toMatch(/outline-offset:[^\n]*resolveSize\('thickness', 'md'\)/);
    expect(src).not.toMatch(/outline(-offset)?:[^\n]*\d*\.?\d+rem/);
  });
  it('interactionStyles.ts source never names the two variables', () => {
    expect(code('theme/interactionStyles.ts')).not.toMatch(/--ai-focus-ring-(width|offset)/);
  });
});

describe('no thickness literal is moved into a constant or left behind in the converted slices', () => {
  const REM = /\d*\.?\d+rem/;
  it('KbdSlice and ToastSlice hold no rem literal at all (their other values are keywords and calcs)', () => {
    expect(code('components/Kbd/KbdSlice.tsx')).not.toMatch(REM);
    expect(code('components/Toast/ToastSlice.tsx')).not.toMatch(REM);
  });
  it('SliderSlice and TabSlice hold no 0.125rem; TabSlice keeps its typography literals only', () => {
    expect(code('components/Form/SliderSlice.tsx')).not.toMatch(/0?\.125rem/);
    const tab = code('components/TabStrip/TabSlice.tsx');
    expect(tab).not.toMatch(/0?\.125rem/);
    expect(tab).not.toMatch(/0?\.0625rem/);
  });
  it('the slices call resolveSize / sizeTokens for the thickness values (not a hand-built calc)', () => {
    for (const f of ['components/Kbd/KbdSlice.tsx', 'components/Toast/ToastSlice.tsx', 'components/Form/SliderSlice.tsx', 'components/TabStrip/TabSlice.tsx']) {
      const src = code(f);
      expect(src, f).toMatch(/resolveSize|sizeTokens/);
      expect(src, f).not.toMatch(/--ai-unit-thickness/);
    }
  });
});

describe('scope kept: the slice-variable fallbacks and other sites are untouched', () => {
  it('Kbd.tsx keeps `var(--ai-kbd-border-bottom-width, 0.125rem)` and its padding', () => {
    const src = read('components/Kbd/Kbd.tsx');
    expect(src).toContain('var(--ai-kbd-border-bottom-width, 0.125rem)');
    expect(src).toMatch(/padding:\s*'0\.0625rem 0\.375rem'/);
  });
  it('Toast.tsx keeps `var(--ai-toast-accent-width, 0.3125rem)`', () => {
    expect(read('components/Toast/Toast.tsx')).toContain('var(--ai-toast-accent-width, 0.3125rem)');
  });
  it('the interactionStyles radius read is the bare token, no literal fallback (#1246)', () => {
    expect(read('theme/interactionStyles.ts')).toContain('border-radius: var(--ai-radius-sm);');
  });
  it('the focus-ring colour variable is still the ring colour (only the width and offset moved)', () => {
    expect(read('theme/interactionStyles.ts')).toContain('var(--ai-color-focus-ring, #3b82f6)');
  });
});
