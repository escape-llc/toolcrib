/**
 * LAWS.md T57 (the nine added tokens). #1262 (part 2a of #1252): the root map gains nine tokens. (That no existing root value changes is
 * `rootTokensPreserved.law.test.ts`, against a frozen fixture.)
 *
 * `ThemeProvider`'s root map gains `--ai-color-link`, `-link-visited`, `-placeholder`, `-input-border`, `-hover-bg`,
 * `-selected`, `-secondary-selected`, `-accent-selected`, `-quaternary-selected`, with the `page` domain's values,
 * except `link` and `link-visited`, which equal `--ai-color-primary-readable` and `--ai-color-secondary-readable` (so
 * existing links do not change). Source: the #1262 contract (and its step-0b ruling 11, "root values are the `page`
 * rule's, from the same function"). Compared as painted 8-bit colors over the contract grid.
 *
 * Misreading caught here (frozen at step 0b of #1262):
 *  5. root `--ai-color-link` / `-link-visited` set to newly solved values instead of equal to
 *     `primary-readable` / `secondary-readable`.
 */
import { describe, it, expect } from 'vitest';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { parseRootDeclarations } from './testUtils/themeEmission';
import {
  GRID_SIZE,
  gridThemes,
  viewTheme,
  paintValue,
  NEW_ROOT_TOKENS,
  report,
} from './testUtils/contrastDomains';

describe('the root map gains the nine tokens, with the page domain\'s values (link tokens equal the readable ones)', () => {
  it('every grid theme: the server root declares all nine; painted values per the contract', () => {
    const failures: string[] = [];
    let checks = 0;
    for (const theme of gridThemes()) {
      const root = parseRootDeclarations(computeServerThemeCSS(theme.params).rootVariablesCSS);
      const missing = NEW_ROOT_TOKENS.filter((k) => !(k in root));
      if (missing.length) { failures.push(`${theme.id}: server root is missing ${missing.join(', ')}`); continue; }
      const page = viewTheme(theme).domains.get('page')!;
      const paintRoot = (k: string) => paintValue(root[k], root);
      for (const k of NEW_ROOT_TOKENS) {
        checks++;
        let want: number[];
        let from: string;
        if (k === '--ai-color-link') { want = paintRoot('--ai-color-primary-readable'); from = '--ai-color-primary-readable'; }
        else if (k === '--ai-color-link-visited') { want = paintRoot('--ai-color-secondary-readable'); from = '--ai-color-secondary-readable'; }
        else { want = page.paint(k); from = 'the page domain rule'; }
        const got = paintRoot(k);
        if (got.join() !== want.join()) failures.push(`${theme.id}: ${k} paints ${got}, expected ${want} (${from})`);
      }
    }
    expect(checks + failures.length).toBeGreaterThan(0); // not vacuous
    expect(failures, report(failures)).toEqual([]);
    expect(checks).toBe(GRID_SIZE * NEW_ROOT_TOKENS.length);
  }, 300_000);
});
