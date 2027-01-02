/**
 * #1262 (part 2a of #1252), laws T55 and T56, plus the stylesheet's structure.
 *
 * Sources outside the code:
 *  - T55: CSS Syntax 3 (`;` ends a declaration, `}` a block); HTML Standard (`<style>` is raw text ended by the first
 *    `</style`); contract (#1262): server and client emit identical domain text; every declaration is a `--*` custom
 *    property, `color` or `color-scheme`; no value contains `< > { } ;`; the text has no `<`, braces balance, no
 *    `@property`; it depends only on normalized palette numbers, never on raw parameters. Same split as T33's.
 *  - T56: CSS Custom Properties 1, cycles: a custom property whose value references itself through var() is in a
 *    cycle and computes to the guaranteed-invalid value (nothing paints). Contract: every value is a literal built at
 *    theme time and "No value references, through var(), a property the same rule declares".
 *  - Structure: contract (#1262): one rule per domain, 19 domains, selected by `[data-ai-domain="<name>"]`; no
 *    `@scope`, no `@layer`; each rule declares the listed custom properties, `color` and `color-scheme`.
 *
 * Misreading caught here (frozen at step 0b of #1262):
 *  6. a domain value written as var() of the token it declares (computes to nothing) -> T56, and every painting test
 *     in the other files (the evaluator throws on a cyclic var()).
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { buildContrastDomainsCSS } from '../theme/contrastDomains';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { generateHarmonyPalette } from '../theme/harmonies';
import { defaultParameters } from '../theme/defaultParameters';
import {
  GRID_SIZE,
  ALL_DOMAINS,
  DOMAIN_CUSTOM_PROPERTIES,
  gridThemes,
  gridBaseColors,
  parseDomainRules,
  strayText,
  report,
} from './testUtils/contrastDomains';

const SLOW = 300_000;
const NAME_RE = /^--[\w-]+$/;
const BAD_VALUE_RE = /[<>{};]/;

/** Violations of the T55 text rules on one stylesheet text. Empty = lawful. */
function t55Violations(css: string): string[] {
  const out: string[] = [];
  if (css.includes('<')) out.push('contains <');
  if (/@property/i.test(css)) out.push('contains @property');
  if (/@scope|@layer/.test(css)) out.push('contains @scope or @layer');
  let depth = 0;
  for (const ch of css) {
    if (ch === '{') depth++;
    if (ch === '}' && --depth < 0) { out.push('unbalanced }'); break; }
  }
  if (depth > 0) out.push('unclosed {');
  const stray = strayText(css);
  if (stray !== '') out.push(`text outside the [data-ai-domain] rules: ${stray.slice(0, 80)}`);
  for (const [domain, decls] of parseDomainRules(css)) {
    for (const d of decls) {
      const okName = NAME_RE.test(d.name) || d.name === 'color' || d.name === 'color-scheme';
      if (!okName) out.push(`[${domain}] declaration name ${d.name} is not a custom property, color or color-scheme`);
      if (BAD_VALUE_RE.test(d.value)) out.push(`[${domain}] ${d.name}: value contains one of < > { } ; : ${d.value.slice(0, 60)}`);
    }
  }
  return out;
}

describe('structure: one rule per domain, 19 domains, the contract\'s declarations', () => {
  it('every grid theme emits exactly the 19 domains, once each, each with every contract property, color and color-scheme', () => {
    const failures: string[] = [];
    let themes = 0;
    for (const theme of gridThemes(5)) {
      themes++;
      const css = buildContrastDomainsCSS(theme.palette, theme.isDarkMode, theme.surfaceContrast);
      const rules = parseDomainRules(css); // throws on an empty parse or a duplicate domain
      const names = [...rules.keys()].sort();
      if (names.join() !== [...ALL_DOMAINS].sort().join()) failures.push(`${theme.id}: domains ${names.join(',')}`);
      for (const [domain, decls] of rules) {
        const have = new Set(decls.map((d) => d.name));
        const missing = [...DOMAIN_CUSTOM_PROPERTIES, 'color', 'color-scheme'].filter((n) => !have.has(n));
        if (missing.length) failures.push(`${theme.id} [${domain}] missing ${missing.join(', ')}`);
        if (have.size !== decls.length) failures.push(`${theme.id} [${domain}] declares a property twice`);
      }
    }
    expect(themes).toBeGreaterThan(300);
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);

  it('the stylesheet parser is not vacuous: it rejects text with no domain rule', () => {
    expect(() => parseDomainRules(':root { --a: b; }')).toThrow();
    expect(() => parseDomainRules('')).toThrow();
  });
});

describe('T55: server and client emit identical domain text, and it is safe in a <style> tag', () => {
  it('computeServerThemeCSS().contrastDomainsCSS equals buildContrastDomainsCSS(palette, ...), whole grid', () => {
    const failures: string[] = [];
    let themes = 0;
    for (const theme of gridThemes()) {
      themes++;
      const server = (computeServerThemeCSS(theme.params) as unknown as { contrastDomainsCSS: unknown }).contrastDomainsCSS;
      const client = buildContrastDomainsCSS(theme.palette, theme.isDarkMode, theme.surfaceContrast);
      if (typeof server !== 'string') { failures.push(`${theme.id}: server field is ${typeof server}`); continue; }
      if (server !== client) failures.push(`${theme.id}: server text differs from the client builder's text`);
    }
    expect(themes).toBe(GRID_SIZE);
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);

  it('every declaration is a custom property, color or color-scheme; no value has < > { } ;; no < ; braces balance; no @property', () => {
    const failures: string[] = [];
    let themes = 0;
    for (const theme of gridThemes(3)) {
      themes++;
      const css = buildContrastDomainsCSS(theme.palette, theme.isDarkMode, theme.surfaceContrast);
      for (const v of t55Violations(css)) failures.push(`${theme.id}: ${v}`);
    }
    expect(themes).toBeGreaterThan(500);
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);

  it('the violation checker itself catches each kind of violation (not vacuous)', () => {
    const ok = '[data-ai-domain="x"] { --a: red; color: var(--a); color-scheme: dark; }';
    expect(t55Violations(ok)).toEqual([]);
    expect(t55Violations('[data-ai-domain="x"] { --a: red; background: red; }').length).toBeGreaterThan(0);
    expect(t55Violations('[data-ai-domain="x"] { --a: red</style>; }').length).toBeGreaterThan(0);
    expect(t55Violations(`${ok} @property --a { syntax: "*"; }`).length).toBeGreaterThan(0);
    expect(t55Violations('[data-ai-domain="x"] { --a: a>b; }').length).toBeGreaterThan(0);
  });

  it('depends only on the normalized palette: parameters that do not change the palette never change the text', () => {
    const failures: string[] = [];
    let compared = 0;
    const base = gridBaseColors()[7];
    for (const isDarkMode of [false, true]) {
      const reference = computeServerThemeCSS({ baseColor: base, isDarkMode }) as unknown as { contrastDomainsCSS: string };
      const variants = [
        { paddingMode: 'xl' as const },
        { cornerRadiusMode: 'none' as const },
        { marginMode: 'lg' as const },
        { scale: 2 },
        { masterFontSize: 11 },
        // hostile / out-of-range raw values that normalize to the same palette
        { baseColor: { ...base, h: base.h + 360 } },
        { baseColor: { ...base, h: base.h - 720 } },
        { harmonyMode: '</style><script>x</script>' as never }, // unknown mode behaves as the default mode (LAWS T37)
      ];
      const referencePalette = JSON.stringify(generateHarmonyPalette({ ...defaultParameters, baseColor: base, isDarkMode }));
      for (const v of variants) {
        const got = computeServerThemeCSS({ baseColor: base, isDarkMode, ...v }) as unknown as { contrastDomainsCSS: string };
        const expected = 'harmonyMode' in v
          ? (computeServerThemeCSS({ baseColor: base, isDarkMode, harmonyMode: defaultParameters.harmonyMode }) as unknown as { contrastDomainsCSS: string })
          : reference;
        // Only compare when the palette really is the same one (an un-normalized hue may legitimately change palette numbers).
        const samePalette = JSON.stringify(generateHarmonyPalette({ ...defaultParameters, baseColor: base, isDarkMode, ...v })) === referencePalette
          || 'harmonyMode' in v;
        if (samePalette) {
          compared++;
          if (got.contrastDomainsCSS !== expected.contrastDomainsCSS) failures.push(`${isDarkMode ? 'dark' : 'light'} ${JSON.stringify(v)}: text changed`);
        }
        if (/<|<\/style/i.test(got.contrastDomainsCSS)) failures.push(`${JSON.stringify(v)}: contains <`);
      }
    }
    expect(compared).toBeGreaterThanOrEqual(2 * 6); // the non-hue variants always share the palette
    expect(failures, report(failures)).toEqual([]);
  });

  it('the text is a pure function of (palette, isDarkMode, surfaceContrast), property test with a fixed seed', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 359 }),
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 0, max: 100 }),
        fc.boolean(),
        fc.constantFrom('sm', 'md', 'lg' as const),
        (h, s, v, isDarkMode, surfaceContrast) => {
          const params = { ...defaultParameters, baseColor: { h, s, v }, isDarkMode, surfaceContrast: surfaceContrast as 'sm' | 'md' | 'lg' };
          const palette = generateHarmonyPalette(params);
          const a = buildContrastDomainsCSS(palette, isDarkMode, params.surfaceContrast);
          const b = buildContrastDomainsCSS(generateHarmonyPalette(params), isDarkMode, params.surfaceContrast);
          const server = (computeServerThemeCSS(params) as unknown as { contrastDomainsCSS: string }).contrastDomainsCSS;
          return a === b && a === server && t55Violations(a).length === 0;
        }
      ),
      { seed: 1262, numRuns: 60 }
    );
  }, SLOW);
});

describe('T56: no declared custom property\'s name appears inside its own rule\'s values', () => {
  it('whole grid, every custom-property value of every rule', () => {
    const failures: string[] = [];
    let values = 0;
    for (const theme of gridThemes()) {
      const css = buildContrastDomainsCSS(theme.palette, theme.isDarkMode, theme.surfaceContrast);
      for (const [domain, decls] of parseDomainRules(css)) {
        const declared = decls.filter((d) => d.name.startsWith('--')).map((d) => d.name);
        for (const d of decls) {
          if (!d.name.startsWith('--')) continue; // `color: var(--ai-color-text)` is allowed: color is not a custom property
          values++;
          for (const n of declared) {
            const re = new RegExp(`${n.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')}(?![\\w-])`);
            if (re.test(d.value)) failures.push(`${theme.id} [${domain}] ${d.name} references ${n} (declared by the same rule): ${d.value.slice(0, 70)}`);
          }
        }
      }
    }
    expect(values).toBeGreaterThan(GRID_SIZE * 19 * 15);
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);

  it('the checker catches the cycle shape (not vacuous)', () => {
    const decls = parseDomainRules('[data-ai-domain="x"] { --ai-color-text: color(from var(--ai-color-text) srgb-linear r g b); }').get('x')!;
    const declared = decls.map((d) => d.name);
    expect(declared.some((n) => new RegExp(`${n}(?![\\w-])`).test(decls[0].value))).toBe(true);
  });
});
