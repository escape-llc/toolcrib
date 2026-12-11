/**
 * #1289 (2c, surface mode), laws N3 and N7 (stylesheet half), and T55 as narrowed.
 *
 * Contract: issue #1289, "Contract (step 0)" A6, then "Contract amendment 1":
 *  - N3, forced colors: for every theme, the emitted domain stylesheet applies no rule when forced colors are
 *    active; the rules sit inside `@media not (forced-colors: active)` (A6 allows "or equivalent", so the
 *    equivalent `@media (forced-colors: none)` is accepted). `color` and `color-scheme` go with the rules, since
 *    they are declarations of the same rule.
 *  - N7: the theme stylesheet gains one rule, `[data-ai-edge="drop"] { --ai-edge-width: 0 }`, inside the same
 *    media condition, so under forced colors the variable is unset and a dropped edge's width returns. The text
 *    is a constant, the same on server and client (T55), and depends on no parameter.
 *  - T55 (narrowed): the text stays identical on server and client; it is wrapped, so the wrapper is allowed.
 *
 * Sources outside the code: CSS Media Queries 5 section "forced-colors" (the `forced-colors` feature, values
 * `none` and `active`; `not` negates a media condition); owner ruling 2026-12-11 #3 (forced colors turn
 * domains off); the amendment text above for the edge rule. Whether an engine honours the media condition is
 * measured in `e2e/surface-mode.spec.ts`, not assumed here.
 *
 * API designed by these tests: `src/theme/serverThemeCSS.ts` exports `TOOLCRIB_EDGE_CSS` (the constant) and
 * `computeServerThemeCSS()` returns it as `edgeCSS`; `src/theme/themeContext.tsx` exports
 * `TOOLCRIB_EDGE_STYLE_ID`, the id of the `<style>` the provider injects with that text (as for the link rule).
 *
 * Misreadings caught (frozen at step 0b of #1289):
 *  - M3 (only the paint wrapped, `color-scheme` and `color` left outside; the dropped edge an unconditional
 *    inline `0`): the "every declaration of every rule is inside the condition" and "no `border` rule outside"
 *    checks, and the edge rule's shape.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { buildContrastDomainsCSS } from '../theme/contrastDomains';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import * as serverThemeCSS from '../theme/serverThemeCSS';
import * as themeContext from '../theme/themeContext';
import { ThemeProvider } from '../theme/themeContext';
import { ALL_DOMAINS, gridThemes, parseDomainRules, report } from './testUtils/contrastDomains';

const NOT_FORCED = /^@media\s+(?:not\s*\(\s*forced-colors\s*:\s*active\s*\)|\(\s*forced-colors\s*:\s*none\s*\))$/i;

interface Block { prelude: string; body: string }

/** Splits CSS text into its top-level blocks (comments removed). Throws on unbalanced braces or an empty parse. */
function topLevelBlocks(css: string): Block[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks: Block[] = [];
  let depth = 0;
  let start = 0;
  let open = -1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') {
      if (depth === 0) open = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth < 0) throw new Error('unbalanced }');
      if (depth === 0) {
        blocks.push({ prelude: text.slice(start, open).trim(), body: text.slice(open + 1, i) });
        start = i + 1;
      }
    }
  }
  if (depth !== 0) throw new Error('unclosed {');
  if (text.slice(start).trim() !== '') throw new Error(`text after the last block: ${text.slice(start).trim().slice(0, 60)}`);
  if (blocks.length === 0) throw new Error('no block in the stylesheet text');
  return blocks;
}

describe('N3: the domain stylesheet applies no rule under forced colors', () => {
  it('every domain rule of every grid theme sits inside the not-forced-colors condition, none at the top level', () => {
    const failures: string[] = [];
    let themes = 0;
    for (const theme of gridThemes(11)) {
      themes++;
      const css = buildContrastDomainsCSS(theme.palette, theme.isDarkMode, theme.surfaceContrast);
      let blocks: Block[];
      try {
        blocks = topLevelBlocks(css);
      } catch (e) {
        failures.push(`${theme.id}: ${(e as Error).message}`);
        continue;
      }
      const topLevel = blocks.filter((b) => !b.prelude.startsWith('@'));
      if (topLevel.length) failures.push(`${theme.id}: ${topLevel.length} rule(s) outside any media condition (first: ${topLevel[0].prelude})`);
      for (const b of blocks.filter((x) => x.prelude.startsWith('@'))) {
        if (!NOT_FORCED.test(b.prelude)) failures.push(`${theme.id}: at-rule "${b.prelude}" is not the not-forced-colors condition`);
      }
      const inside = blocks.filter((b) => NOT_FORCED.test(b.prelude)).map((b) => b.body).join('\n');
      const names = [...parseDomainRules(inside).keys()].sort(); // throws on an empty parse or a duplicate
      if (names.join() !== [...ALL_DOMAINS].sort().join()) failures.push(`${theme.id}: inside the condition, domains ${names.join(',')}`);
    }
    expect(themes).toBeGreaterThan(100);
    expect(failures, report(failures)).toEqual([]);
  });

  it('color and color-scheme are declared only inside the condition (they are the other two things a domain rule sets)', () => {
    const failures: string[] = [];
    for (const theme of gridThemes(97)) {
      const css = buildContrastDomainsCSS(theme.palette, theme.isDarkMode, theme.surfaceContrast);
      const outside = topLevelBlocks(css).filter((b) => !NOT_FORCED.test(b.prelude)).map((b) => b.body).join('\n');
      if (/\bcolor-scheme\s*:/.test(outside) || /(?:^|[;\s])color\s*:/.test(outside)) failures.push(`${theme.id}: color or color-scheme declared outside the condition`);
    }
    expect(failures, report(failures)).toEqual([]);
  });

  it('the server text carries the same wrapped text as the builder (T55: identical on server and client)', () => {
    for (const theme of gridThemes(307)) {
      const server = computeServerThemeCSS({ ...theme.params }).contrastDomainsCSS;
      expect(server).toBe(buildContrastDomainsCSS(theme.palette, theme.isDarkMode, theme.surfaceContrast));
      expect(topLevelBlocks(server).some((b) => NOT_FORCED.test(b.prelude)), theme.id).toBe(true);
    }
  });
});

describe('N7: the edge rule is one constant, inside the same condition, and carries no parameter', () => {
  const edge = () => {
    const css = (serverThemeCSS as unknown as { TOOLCRIB_EDGE_CSS?: string }).TOOLCRIB_EDGE_CSS;
    if (typeof css !== 'string' || css === '') throw new Error('serverThemeCSS.ts does not export a non-empty TOOLCRIB_EDGE_CSS');
    return css;
  };

  it('is exactly one media block whose only rule is [data-ai-edge="drop"] { --ai-edge-width: 0 }', () => {
    const blocks = topLevelBlocks(edge());
    expect(blocks).toHaveLength(1);
    expect(blocks[0].prelude).toMatch(NOT_FORCED);
    const rules = topLevelBlocks(blocks[0].body);
    expect(rules).toHaveLength(1);
    expect(rules[0].prelude.replace(/\s+/g, '')).toMatch(/^\[data-ai-edge=["']?drop["']?\]$/);
    const decls = rules[0].body.split(';').map((d) => d.trim()).filter(Boolean);
    expect(decls).toHaveLength(1);
    const [name, value] = decls[0].split(/:\s*/);
    expect(name).toBe('--ai-edge-width');
    expect(value).toMatch(/^0(px|rem)?$/);
  });

  it('is plain CSS text (no <, balanced braces) and the server returns it as edgeCSS for every parameter set', () => {
    expect(edge()).not.toContain('<');
    for (const theme of gridThemes(307)) {
      expect((computeServerThemeCSS({ ...theme.params }) as unknown as { edgeCSS: string }).edgeCSS, theme.id).toBe(edge());
    }
    expect((computeServerThemeCSS() as unknown as { edgeCSS: string }).edgeCSS).toBe(edge());
  });

  describe('delivery', () => {
    afterEach(() => {
      document.getElementById((themeContext as unknown as { TOOLCRIB_EDGE_STYLE_ID?: string }).TOOLCRIB_EDGE_STYLE_ID ?? 'x')?.remove();
    });

    it('the provider injects the same constant under TOOLCRIB_EDGE_STYLE_ID', () => {
      const id = (themeContext as unknown as { TOOLCRIB_EDGE_STYLE_ID?: string }).TOOLCRIB_EDGE_STYLE_ID;
      expect(typeof id, 'themeContext.tsx exports TOOLCRIB_EDGE_STYLE_ID').toBe('string');
      document.getElementById(id!)?.remove();
      render(<ThemeProvider><div>content</div></ThemeProvider>);
      expect(document.getElementById(id!)?.textContent).toBe(edge());
    });

    it('the same text is injected whatever the separation (the stylesheet carries no separation, A1)', () => {
      const id = (themeContext as unknown as { TOOLCRIB_EDGE_STYLE_ID: string }).TOOLCRIB_EDGE_STYLE_ID;
      const textFor = (separation: string) => {
        document.getElementById(id)?.remove();
        const { unmount } = render(<ThemeProvider initialParameters={{ separation } as never}><div>content</div></ThemeProvider>);
        const text = document.getElementById(id)?.textContent;
        unmount();
        return text;
      };
      expect(textFor('border')).toBe(edge());
      expect(textFor('surface')).toBe(edge());
    });
  });
});
