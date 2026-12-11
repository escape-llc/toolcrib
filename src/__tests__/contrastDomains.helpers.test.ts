/**
 * #1262: self-test of the contrast-domain test helpers (testUtils/domainCss.ts, themeGrid.ts), so the laws that use them
 * cannot pass or fail because of a helper bug. It does not import the module under test. Expected values are plain
 * arithmetic from the CSS Color 4/5 and WCAG 2.2 definitions.
 */
import { describe, it, expect } from 'vitest';
import {
  parseDomainRules,
  strayText,
  paintValue,
  mixToward,
  isGray,
  Y_STAR,
  wcagLuminance8,
  wcagRatio8,
  ALL_DOMAINS,
  nearYStar,
} from './testUtils/domainCss';
import { gridBaseColors, gridThemes, GRID_SIZE } from './testUtils/themeGrid';
import { defaultParameters } from '../theme/defaultParameters';
import { blackOrWhiteOn, lumValue } from '../theme/cssContrast';

describe('parseDomainRules / strayText', () => {
  const css = `
    [data-ai-domain="page"] { --ai-color-text: rgb(1 2 3); color: var(--ai-color-text); color-scheme: light; }
    [data-ai-domain='surface-0'] { --ai-color-text: #fff }
  `;
  it('parses rules and declarations; whitespace, quotes and a missing final semicolon are fine', () => {
    const r = parseDomainRules(css);
    expect([...r.keys()]).toEqual(['page', 'surface-0']);
    expect(r.get('page')).toEqual([
      { name: '--ai-color-text', value: 'rgb(1 2 3)' },
      { name: 'color', value: 'var(--ai-color-text)' },
      { name: 'color-scheme', value: 'light' },
    ]);
    expect(r.get('surface-0')).toEqual([{ name: '--ai-color-text', value: '#fff' }]);
    expect(strayText(css)).toBe('');
  });
  it('fails loudly on an empty parse, a duplicate domain and a stray at-rule', () => {
    expect(() => parseDomainRules('')).toThrow(/no \[data-ai-domain/);
    expect(() => parseDomainRules(':root { --a: 1; }')).toThrow();
    expect(() => parseDomainRules('[data-ai-domain="a"] { --x: 1 } [data-ai-domain="a"] { --x: 2 }')).toThrow(/more than one/);
    expect(strayText('@property --a { syntax: "*"; } [data-ai-domain="a"] { --x: 1 }')).toContain('@property');
  });
  it('strayText allows exactly the forced-colors wrapper around the rules (#1289 N3) and nothing else', () => {
    const rules = '[data-ai-domain="page"] { color: red } [data-ai-domain="surface-1"] { color: blue }';
    expect(strayText(`@media not (forced-colors: active) {\n${rules}\n}`)).toBe('');
    expect(strayText(`@media (forced-colors: none) { ${rules} }`)).toBe('');
    expect(parseDomainRules(`@media not (forced-colors: active) { ${rules} }`).size).toBe(2);
    // A different condition, a second block and text after the wrapper are all stray.
    expect(strayText(`@media (min-width: 1px) { ${rules} }`)).toContain('@media');
    expect(strayText(`@media not (forced-colors: active) { ${rules} } .x { color: red }`)).not.toBe('');
    expect(strayText(`@media not (forced-colors: active) { ${rules} @layer a { } }`)).toContain('@layer');
  });
  it('the domain table has 19 distinct names', () => {
    expect(ALL_DOMAINS).toHaveLength(19);
    expect(new Set(ALL_DOMAINS).size).toBe(19);
  });
});

describe('paintValue', () => {
  it('paints every 8-bit gray literal back to itself: rgb() with spaces, with commas, and hex', () => {
    for (let g = 0; g < 256; g++) {
      const hex = g.toString(16).padStart(2, '0');
      expect(paintValue(`rgb(${g} ${g} ${g})`), `rgb(${g} ${g} ${g})`).toEqual([g, g, g]);
      expect(paintValue(`rgb(${g}, ${g}, ${g})`)).toEqual([g, g, g]);
      expect(paintValue(`#${hex}${hex}${hex}`)).toEqual([g, g, g]);
    }
    expect(paintValue('rgb(10 200 30)')).toEqual([10, 200, 30]);
    expect(paintValue('#abc')).toEqual([0xaa, 0xbb, 0xcc]);
  });
  it('paints hsl() per CSS Color 4 and resolves var()', () => {
    expect(paintValue('hsl(0 100% 50%)')).toEqual([255, 0, 0]);
    expect(paintValue('hsl(var(--h) 100% 50%)', { '--h': '120' })).toEqual([0, 255, 0]);
    expect(paintValue('var(--c)', { '--c': 'rgb(9 8 7)' })).toEqual([9, 8, 7]);
  });
  it('paints a relative color over an rgb() origin (black or white by luminance)', () => {
    // Y* = 0.17913: a background at luminance 0.1 gets white text, one at 0.5 gets black text (WCAG 2.2).
    expect(paintValue(blackOrWhiteOn('rgb(40 40 40)', lumValue(0.1)))).toEqual([255, 255, 255]);
    expect(paintValue(blackOrWhiteOn('rgb(200 200 200)', lumValue(0.5)))).toEqual([0, 0, 0]);
  });
  it('throws on a var() cycle and on an unset variable (a cycle computes to nothing)', () => {
    expect(() => paintValue('var(--a)', { '--a': 'color(from var(--a) srgb-linear r g b)' })).toThrow();
    expect(() => paintValue('var(--nope)', {})).toThrow(/unset/);
  });
});

describe('mixToward, Y*, luminance', () => {
  it('mixes 12% toward black and white in gamma sRGB, rounded', () => {
    expect(mixToward([100, 200, 0], 0)).toEqual([88, 176, 0]);
    expect(mixToward([100, 200, 0], 255)).toEqual([119, 207, 31]);
    expect(mixToward([0, 0, 0], 255)).toEqual([31, 31, 31]);
    expect(mixToward([255, 255, 255], 0)).toEqual([224, 224, 224]);
  });
  it('Y* is where black and white text contrast equally, about 4.58:1', () => {
    expect(Y_STAR).toBeCloseTo(0.17913, 5);
    const onWhite = 1.05 / (Y_STAR + 0.05);
    const onBlack = (Y_STAR + 0.05) / 0.05;
    expect(onWhite).toBeCloseTo(onBlack, 9);
    expect(onWhite).toBeCloseTo(4.583, 2);
    expect(wcagRatio8([255, 255, 255], [0, 0, 0])).toBeCloseTo(21, 9);
    expect(wcagLuminance8([255, 255, 255])).toBeCloseTo(1, 12);
    expect(wcagLuminance8([0, 0, 0])).toBe(0);
    expect(nearYStar(Y_STAR + 5e-5)).toBe(true);
    expect(nearYStar(Y_STAR + 5e-4)).toBe(false);
    expect(isGray([0, 0, 0], 0)).toBe(true);
    expect(isGray([0, 0, 1], 0)).toBe(false);
  });
  it('gray 117 is below Y*, gray 118 at or above (the direction tests rely on it)', () => {
    expect(wcagLuminance8([117, 117, 117])).toBeLessThan(Y_STAR);
    expect(wcagLuminance8([118, 118, 118])).toBeGreaterThan(Y_STAR);
  });
});

describe('the grid is the contract\'s', () => {
  it('37 base colors: hues 0-330 step 30 at three (s,v) pairs, plus defaultParameters.baseColor', () => {
    const cs = gridBaseColors();
    expect(cs).toHaveLength(37);
    expect(cs.slice(0, 3)).toEqual([{ h: 0, s: 76, v: 96 }, { h: 0, s: 90, v: 60 }, { h: 0, s: 30, v: 90 }]);
    expect(cs[35]).toEqual({ h: 330, s: 30, v: 90 });
    expect(cs[36]).toEqual(defaultParameters.baseColor);
    expect(GRID_SIZE).toBe(37 * 8 * 2 * 3);
  });
  it('every 37th theme: 48 themes across modes and contrasts, with a real palette and root map', () => {
    const ts = [...gridThemes(37)];
    expect(ts).toHaveLength(48);
    expect(new Set(ts.map((t) => t.id)).size).toBe(48);
    for (const t of ts) {
      expect(Object.keys(t.root).length).toBeGreaterThan(80);
      expect(t.root['--ai-color-bg']).toBeTruthy();
    }
  });
});
