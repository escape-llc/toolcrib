/**
 * #1262 (part 2a of #1252), law T54: the direction (lighten or darken) of a contrast domain is a function of the
 * background's luminance alone, never of `isDarkMode`.
 *
 * API designed by these tests (see the report): `contrastDomainRule(domain, background, palette, isDarkMode,
 * surfaceContrast?)` in `src/theme/contrastDomains.ts` returns the one rule
 * `[data-ai-domain="<domain>"] { ... }` for a background `{ color, luminance }` (a CSS color literal and its
 * WCAG relative luminance as a number). `buildContrastDomainsCSS` is made of it.
 *
 * Sources outside the code:
 *  - Y* = sqrt(1.05 * 0.05) - 0.05 = 0.17913: black and white text contrast equally with a background of that
 *    luminance (WCAG 2.2 contrast ratio, solving (1.05)/(y+0.05) = (y+0.05)/0.05).
 *  - Contract (#1262): strictly below Y* the text lightens; at or above, it darkens; neutral highlights mix toward
 *    white when the text lightens and toward black when it darkens; a filled domain's text is white below Y*, black at
 *    or above, with the highlight mixed away from the text; `color-scheme` is `dark` when the text is light, else
 *    `light`; each rule declares `color: var(--ai-color-text)`.
 *
 * Misreading caught here (frozen at step 0b of #1262):
 *  3. direction taken from `isDarkMode` instead of the background's luminance -> every case below runs with a dark
 *     background in light mode and a light background in dark mode (a real theme never does, which is why this has
 *     to be tested on the per-domain function with synthetic backgrounds).
 */
import { describe, it, expect } from 'vitest';
import { contrastDomainRule } from '../theme/contrastDomains';
import { generateHarmonyPalette } from '../theme/harmonies';
import { defaultParameters } from '../theme/defaultParameters';
import type { ContrastDomainName } from '../theme/contrastDomainName';
import {
  ALL_DOMAINS,
  NEUTRAL_DOMAINS,
  FILLED_DOMAINS,
  parseDomainRules,
  paintValue,
  mixToward,
  isGray,
  Y_STAR,
  wcagLuminance8,
  gridThemes,
  viewTheme,
  report,
  type RGB8,
} from './testUtils/contrastDomains';

const palettes = [
  { name: 'default analogous', palette: generateHarmonyPalette({ ...defaultParameters, isDarkMode: false }) },
  { name: 'tritan-safe dark', palette: generateHarmonyPalette({ ...defaultParameters, harmonyMode: 'tritan-safe', isDarkMode: true, baseColor: { h: 120, s: 90, v: 60 } }) },
];

interface Probe {
  rule: Map<string, string>;
  text: RGB8;
  hover: RGB8;
  scheme: string | undefined;
  colorDecl: string | undefined;
}

function probe(domain: string, color: RGB8, luminance: number, isDarkMode: boolean, palette: (typeof palettes)[number]['palette']): Probe {
  const css = contrastDomainRule(domain as ContrastDomainName,{ color: `rgb(${color[0]} ${color[1]} ${color[2]})`, luminance }, palette, isDarkMode);
  const rules = parseDomainRules(css);
  if (rules.size !== 1 || !rules.has(domain)) throw new Error(`expected exactly the one rule for ${domain}, got ${[...rules.keys()].join(', ')}`);
  const decls = rules.get(domain)!;
  const by = new Map(decls.map((d) => [d.name, d.value]));
  const vars = Object.fromEntries(decls.filter((d) => d.name.startsWith('--')).map((d) => [d.name, d.value]));
  const paint = (t: string) => {
    const v = by.get(t);
    if (v === undefined) throw new Error(`${domain}: ${t} not declared`);
    return paintValue(v, vars);
  };
  return { rule: by, text: paint('--ai-color-text'), hover: paint('--ai-color-hover-bg'), scheme: by.get('color-scheme'), colorDecl: by.get('color') };
}

const gray = (g: number): RGB8 => [g, g, g];

describe('T54: direction is a function of the background luminance alone (per-domain function, synthetic backgrounds)', () => {
  it('every 8-bit gray as background, all 19 domains, light and dark mode, two palettes', () => {
    const failures: string[] = [];
    let checks = 0;
    let lighten = 0;
    let darken = 0;
    for (const { name: pname, palette } of palettes) {
      for (const isDarkMode of [false, true]) {
        for (const domain of ALL_DOMAINS) {
          const neutral = domain in NEUTRAL_DOMAINS;
          for (let g = 0; g < 256; g++) {
            const color = gray(g);
            const y = wcagLuminance8(color);
            const where = `${pname} ${isDarkMode ? 'dark' : 'light'} [${domain}] bg gray ${g} (lum ${y.toFixed(4)})`;
            const p = probe(domain, color, y, isDarkMode, palette);
            checks++;
            const lightens = y < Y_STAR;
            if (lightens) lighten++; else darken++;
            if (neutral) {
              // Text goes toward white below Y*, toward black at or above; highlight mixes the same way.
              const textLum = wcagLuminance8(p.text);
              if (lightens ? !(textLum > y) : !(textLum < y)) failures.push(`${where}: text ${p.text} (lum ${textLum.toFixed(4)}) should be ${lightens ? 'lighter' : 'darker'} than the background`);
              const want = mixToward(color, lightens ? 255 : 0);
              if (want.join() !== p.hover.join()) failures.push(`${where}: hover-bg ${p.hover}, expected ${want} (toward ${lightens ? 'white' : 'black'})`);
              const expectScheme = lightens ? 'dark' : 'light';
              if (p.scheme !== expectScheme) failures.push(`${where}: color-scheme ${p.scheme}, expected ${expectScheme}`);
            } else {
              // Filled: white text below Y*, black at or above; highlight away from the text.
              if (!isGray(p.text, lightens ? 255 : 0)) failures.push(`${where}: text ${p.text}, expected ${lightens ? 'white' : 'black'}`);
              const want = mixToward(color, lightens ? 0 : 255);
              if (want.join() !== p.hover.join()) failures.push(`${where}: hover-bg ${p.hover}, expected ${want} (away from ${lightens ? 'white' : 'black'} text)`);
              const expectScheme = lightens ? 'dark' : 'light';
              if (p.scheme !== expectScheme) failures.push(`${where}: color-scheme ${p.scheme}, expected ${expectScheme}`);
            }
            if (p.colorDecl?.replace(/\s+/g, '') !== 'var(--ai-color-text)') failures.push(`${where}: color is ${p.colorDecl}, expected var(--ai-color-text)`);
          }
        }
      }
    }
    expect(checks).toBe(palettes.length * 2 * 19 * 256);
    // Both sides of Y* were really exercised.
    expect(lighten).toBeGreaterThan(1000);
    expect(darken).toBeGreaterThan(1000);
    expect(failures, report(failures)).toEqual([]);
  }, 300_000);

  it('a dark background in light mode lightens, a light background in dark mode darkens (misreading 3)', () => {
    const { palette } = palettes[0];
    for (const domain of ['surface-0', 'error-bg', 'primary']) {
      const darkBgLightMode = probe(domain, gray(10), wcagLuminance8(gray(10)), false, palette);
      const lightBgDarkMode = probe(domain, gray(245), wcagLuminance8(gray(245)), true, palette);
      expect(wcagLuminance8(darkBgLightMode.text), `${domain}: dark bg, light mode`).toBeGreaterThan(wcagLuminance8(gray(10)));
      expect(wcagLuminance8(lightBgDarkMode.text), `${domain}: light bg, dark mode`).toBeLessThan(wcagLuminance8(gray(245)));
    }
  });

  // Boundary ruled in the contract: "strictly below Y* lightens; at or above darkens". The luminance handed to the
  // function is exactly Y*. Flagged in the report: an implementation that rounds to the 4-decimals `lumValue` before
  // comparing (0.1791 < Y*) would lighten here; the contract's wording says darken.
  it('a background luminance of exactly Y* darkens (at or above)', () => {
    const { palette } = palettes[0];
    for (const isDarkMode of [false, true]) {
      for (const domain of ['surface', 'primary']) {
        const color = gray(118); // luminance 0.1811, just above Y*; the luminance argument is what decides
        const p = probe(domain, color, Y_STAR, isDarkMode, palette);
        if (domain === 'surface') {
          expect(wcagLuminance8(p.text), `${domain} ${isDarkMode}`).toBeLessThan(Y_STAR);
          expect(p.hover.join()).toBe(mixToward(color, 0).join());
        } else {
          expect(isGray(p.text, 0), `${domain} ${isDarkMode}: text ${p.text}`).toBe(true);
          expect(p.hover.join()).toBe(mixToward(color, 255).join());
        }
      }
    }
  });
});

describe('contract: every real rule declares color: var(--ai-color-text) and a color-scheme that follows its text', () => {
  it('sampled grid (every 7th theme), all 19 domains', () => {
    const failures: string[] = [];
    let checks = 0;
    for (const theme of gridThemes(7)) {
      const view = viewTheme(theme);
      for (const [name, d] of view.domains) {
        checks++;
        const colorDecl = d.byName.get('color');
        if (colorDecl?.replace(/\s+/g, '') !== 'var(--ai-color-text)') failures.push(`${theme.id} [${name}] color: ${colorDecl}`);
        const scheme = d.byName.get('color-scheme');
        const textLight = wcagLuminance8(d.paint('--ai-color-text')) > d.bgLum;
        const expectScheme = textLight ? 'dark' : 'light';
        if (scheme !== expectScheme) failures.push(`${theme.id} [${name}] color-scheme ${scheme}, text is ${textLight ? 'lighter' : 'darker'} than the background, expected ${expectScheme}`);
      }
    }
    expect(checks).toBeGreaterThan(19 * 200);
    expect(failures, report(failures)).toEqual([]);
  }, 300_000);
});

describe('the synthetic probes are not vacuous', () => {
  it('both groups are real domains of the contract', () => {
    expect(Object.keys(FILLED_DOMAINS)).toContain('primary');
    expect(Object.keys(NEUTRAL_DOMAINS)).toContain('surface');
  });
});
