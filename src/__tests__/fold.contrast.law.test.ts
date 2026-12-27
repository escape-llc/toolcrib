/**
 * LAWS.md T98 (the contrast names are a closed union).
 * Spike #1307: contrast domain names are a closed template-literal union. The union and the rule table in
 * `src/theme/contrastDomains.ts` are pinned equal by a type-level assertion (this file does not compile if
 * either gains or loses a name), and the emitted stylesheet carries one rule per name of the union.
 */
import { describe, it, expect } from 'vitest';
import { buildContrastDomainsCSS, type ContrastDomainKeys } from '../theme/contrastDomains';
import type { ContrastDomainName } from '../theme/contrastDomainName';
import { generateHarmonyPalette } from '../theme/harmonies';
import { defaultParameters } from '../theme/defaultParameters';
import { paintedAttrs } from '../theme/surfaceDomain';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

// ---- type level ---------------------------------------------------------------------------------------------------------
/** The rule table and the union name exactly the same set. */
const tableEqualsUnion: Equal<ContrastDomainKeys, ContrastDomainName> = true;
/** Every name, listed once: the `satisfies` rejects an unknown name, the equality rejects a missing one. */
const ALL = [
  'page', 'surface', 'surface-container', 'surface-0', 'surface-1', 'surface-2', 'surface-3',
  'error-bg', 'success-bg', 'warning-bg', 'info-bg', 'primary', 'secondary', 'accent', 'quaternary',
  'error', 'success', 'warning', 'info',
] as const satisfies readonly ContrastDomainName[];
const listIsComplete: Equal<(typeof ALL)[number], ContrastDomainName> = true;
// @ts-expect-error 'surface-4' is not a domain (levels stop at 3)
const tooDeep: ContrastDomainName = 'surface-4';
// @ts-expect-error a status without -bg is a fill, but 'warn-bg' is nothing
const typo: ContrastDomainName = 'warn-bg';
void [tableEqualsUnion, listIsComplete, tooDeep, typo];

describe('fold.contrast: the closed name union', () => {
  it('the emitted stylesheet has exactly one rule per name of the union', () => {
    const css = buildContrastDomainsCSS(generateHarmonyPalette({ ...defaultParameters, isDarkMode: false }), false);
    const names = [...css.matchAll(/\[data-ai-domain="([^"]+)"\]/g)].map((m) => m[1]);
    expect([...names].sort()).toEqual([...ALL].sort());
    expect(new Set(names).size).toBe(names.length);
  });

  it('a painted surface level always names a domain that has a rule', () => {
    for (const level of [1, 2, 3] as const) {
      const domain = paintedAttrs({ kind: 'level', level, edge: 'keep' })['data-ai-domain'];
      expect(ALL).toContain(domain);
    }
  });
});
