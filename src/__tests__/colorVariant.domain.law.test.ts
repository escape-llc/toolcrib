/**
 * #1271 (2b, "domains in use"), contract C1, law T60 (the pure half): which contrast domain a
 * resolved color variant starts.
 *
 * Contract (issue #1271, "2b contract, narrowed"): `resolveColorVariant` returns a domain only for
 * soft + subtheme `s`, and that domain is `<s>-bg`. Solid, outline and soft + variant return none.
 *
 * API chosen here (the contract leaves it to the test author): the resolved result carries an
 * optional `domain` field, a contrast-domain name. It is `undefined` (or absent) when the result
 * starts no domain. The result is `null` only when neither `variant` nor `subtheme` is given, as before.
 *
 * Sources outside the code:
 *  - the C1 table (issue #1271, narrowed contract): appearance x variant x subtheme -> domain or none;
 *  - dd:1 P "Contrast domains": the 11 neutral domains include `error-bg`, `success-bg`, `warning-bg`,
 *    `info-bg`, and each domain's background is its token (testUtils/domainCss.ts NEUTRAL_DOMAINS);
 *  - issue #1252: a soft subtheme background is the `<s>-bg` domain's background, so the domain a
 *    soft result starts is the one whose background that result paints.
 *
 * Misreadings caught (frozen at step 0b of #1271):
 *  - M1 "soft starts the same domain as solid": soft + subtheme must be `<s>-bg`, never `<s>`;
 *    soft + variant and outline must start none.
 */
import { describe, it, expect } from 'vitest';
import { resolveColorVariant, type Appearance, type ColorVariant } from '../theme/colorVariant';
import type { SubthemeName } from '../theme/subtheme';
import { NEUTRAL_DOMAINS, ALL_DOMAINS, BACKGROUND_TOKEN } from './testUtils/domainCss';

const APPEARANCES: Array<Appearance | undefined> = [undefined, 'soft', 'solid', 'outline'];
const VARIANTS: Array<ColorVariant | undefined> = [undefined, 'primary', 'secondary'];
const SUBTHEMES: Array<SubthemeName | undefined> = [undefined, 'error', 'success', 'warning', 'info'];

type Resolved = ReturnType<typeof resolveColorVariant>;
/** Reads the chosen API: an optional `domain` field. Cast so this file type-checks before the field exists. */
const domainOf = (r: Resolved): string | undefined => (r as unknown as { domain?: string } | null)?.domain;

/** The C1 table, written from the contract: a domain only for soft (the default) + subtheme. */
function expectedDomain(appearance: Appearance | undefined, subtheme: SubthemeName | undefined): string | undefined {
  const soft = appearance === undefined || appearance === 'soft';
  return soft && subtheme ? `${subtheme}-bg` : undefined;
}

describe('T60 (pure half): resolveColorVariant starts a domain only for soft + subtheme, and it is <s>-bg', () => {
  it('every appearance x variant x subtheme combination matches the C1 table', () => {
    const failures: string[] = [];
    let checked = 0;
    let withDomain = 0;
    for (const appearance of APPEARANCES) {
      for (const variant of VARIANTS) {
        for (const subtheme of SUBTHEMES) {
          const r = resolveColorVariant({ appearance, variant, subtheme });
          if (!variant && !subtheme) {
            expect(r, 'neither variant nor subtheme: no color chosen').toBeNull();
            continue;
          }
          checked++;
          const want = expectedDomain(appearance, subtheme);
          if (want) withDomain++;
          const got = domainOf(r);
          if (got !== want) failures.push(`appearance=${appearance} variant=${variant} subtheme=${subtheme}: domain ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
        }
      }
    }
    // 4 appearances x (3 x 5 - 1 colorless) = 56 colored combinations; soft/default x 4 subthemes x 3 variants = 2 x 4 x 3 = 24 start a domain.
    expect(checked).toBe(4 * (3 * 5 - 1));
    expect(withDomain).toBe(2 * 4 * 3);
    expect(failures, failures.slice(0, 12).join('\n')).toEqual([]);
  });

  it('a domain it starts is a registered neutral domain whose background is exactly the background it paints', () => {
    let seen = 0;
    for (const appearance of APPEARANCES) {
      for (const variant of VARIANTS) {
        for (const subtheme of SUBTHEMES) {
          const r = resolveColorVariant({ appearance, variant, subtheme });
          const d = domainOf(r);
          if (d === undefined) continue;
          seen++;
          expect(Object.keys(NEUTRAL_DOMAINS), `${d} must be a registered neutral domain`).toContain(d);
          expect(ALL_DOMAINS).toContain(d);
          // issue #1252: the soft subtheme background is the <s>-bg domain's own background.
          expect(r!.background).toBe(`var(${BACKGROUND_TOKEN[d]})`);
        }
      }
    }
    expect(seen).toBeGreaterThan(0); // not vacuous
  });

  it.each(['error', 'success', 'warning', 'info'] as const)('subtheme %s: soft starts its -bg domain; solid and outline start none', (s) => {
    expect(domainOf(resolveColorVariant({ subtheme: s }))).toBe(`${s}-bg`);
    expect(domainOf(resolveColorVariant({ subtheme: s, appearance: 'soft' }))).toBe(`${s}-bg`);
    expect(domainOf(resolveColorVariant({ subtheme: s, appearance: 'solid' }))).toBeUndefined();
    expect(domainOf(resolveColorVariant({ subtheme: s, appearance: 'outline' }))).toBeUndefined();
  });

  it.each(['primary', 'secondary'] as const)('variant %s: no appearance starts a domain (the enclosing domain is kept)', (v) => {
    for (const appearance of [undefined, 'soft', 'solid', 'outline'] as const) {
      expect(domainOf(resolveColorVariant({ variant: v, appearance }))).toBeUndefined();
    }
  });
});
