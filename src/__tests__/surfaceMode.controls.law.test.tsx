/**
 * #1289 (2c, surface mode), law N5: control outlines are 3:1 on their surface, plus Q1 (border mode unchanged).
 * N5 and Q1 are LAWS.md T66.
 *
 * Contract: issue #1289, A7 and the owner ruling Q1 ("3:1 control outlines apply in surface mode only; border
 * mode is byte-identical (law N4)"), then amendment 1: "controls call the separation hook and read
 * `--ai-color-input-border` when it is `surface`, else `--ai-color-border`. Level 0 (a control outside any
 * container, on the page) uses the `page` domain's `input-border`, already 3:1 (T51), so N5 covers levels 0
 * to 3."
 *
 *  - Wiring (this file): every border color a control paints in border mode (the frozen fixture records them:
 *    `fixtures/borderModePre1289.json`, captured at 4c8120d) is the domain's `--ai-color-input-border` in
 *    surface mode, and `--ai-color-border` is gone from the control. The count of references is the same in
 *    both modes: a control that painted its outline from `--ai-color-border` n times now does so from
 *    `--ai-color-input-border` n times.
 *  - Contrast (N5): for a control painted on level N (0 to 3) the domain that governs it, read from the DOM, has
 *    `--ai-color-input-border` >= 3:1 on its background and on its highlight (WCAG 2.2 SC 1.4.11), over the
 *    theme grid (thinned). The ratio oracle is T51's (`testUtils/domainCss.ts`); this law adds only that the
 *    rendered control sits in that domain.
 *
 * Misreadings caught (frozen at step 0b of #1289):
 *  - M4 (every control moved to `--ai-color-input-border` in both modes): the border-mode half.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { Input } from '../components/Form/FormComponents';
import { CONTROLS } from './testUtils/surfaceCases';
import { levelCarriers, nestCards, region } from './testUtils/surfaceMode';
import { HOVER, gridThemes, report, viewTheme, wcagRatio8 } from './testUtils/contrastDomains';

afterEach(() => cleanup());

interface Fixture { cases: Record<string, string[]> }
const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'borderModePre1289.json'), 'utf8')) as Fixture;

const count = (text: string, re: RegExp) => (text.match(re) ?? []).length;
const BORDER = /var\(\s*--ai-color-border\b/g;
const INPUT_BORDER = /var\(\s*--ai-color-input-border\b/g;
const styleText = (root: Element) => [root, ...Array.from(root.querySelectorAll('*'))].map((e) => e.getAttribute('style') ?? '').join('\n');

describe('N5 wiring: controls read --ai-color-input-border in surface mode and --ai-color-border in border mode', () => {
  it.each(CONTROLS.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const frozen = fixture.cases[`control:${c.name}`].join('\n');
    const before = count(frozen, BORDER);
    expect(before, `${c.name}: the fixture records at least one border color`).toBeGreaterThan(0);

    const surface = render(region(c.ui()));
    const css = styleText(surface.container);
    expect(count(css, INPUT_BORDER), `${c.name}: surface mode reads --ai-color-input-border as often as border mode read --ai-color-border`).toBe(before);
    expect(count(css, BORDER), `${c.name}: surface mode no longer reads --ai-color-border`).toBe(0);
    surface.unmount();

    const bordered = render(c.ui());
    const borderCss = styleText(bordered.container);
    expect(count(borderCss, BORDER), `${c.name}: border mode is unchanged`).toBe(before);
    expect(count(borderCss, INPUT_BORDER), `${c.name}: border mode never reads --ai-color-input-border (M4)`).toBe(0);
  });

  it('a control inside a Card in surface mode reads input-border too (the level is not what turns it on, the mode is)', () => {
    const { container } = render(region(nestCards(2, <Input aria-label="deep" />)));
    const css = styleText(screen.getByRole('textbox'));
    expect(count(css, INPUT_BORDER)).toBeGreaterThan(0);
    expect(count(css, BORDER)).toBe(0);
    expect(levelCarriers(container)).toHaveLength(2);
  });
});

describe('N5: the domain that governs a control has an outline at least 3:1 on its surface, for levels 0 to 3', () => {
  const GOVERNING = [0, 1, 2, 3] as const;

  it.each(GOVERNING)('level %i: the control sits in the expected domain, and that domain\'s input-border clears 3:1 on its background and highlight over the grid', (level) => {
    // `level` Cards around the control: the innermost is level `level`, so the control sits on that level's tone.
    const { container } = render(region(nestCards(level, <Input aria-label="the control" />)));
    const input = screen.getByRole('textbox');
    const domainEl = input.closest('[data-ai-domain]');
    const governing = level === 0 ? 'page' : `surface-${level}`;
    if (level === 0) expect(domainEl, 'a control on the page has no container domain').toBeNull();
    else expect(domainEl?.getAttribute('data-ai-domain')).toBe(governing);
    expect(container.querySelectorAll('[data-ai-domain]')).toHaveLength(level === 0 ? 0 : level);

    const failures: string[] = [];
    let themes = 0;
    for (const theme of gridThemes(13)) {
      themes++;
      const d = viewTheme(theme).domains.get(governing);
      if (!d) throw new Error(`no ${governing} domain`);
      const outline = d.paint('--ai-color-input-border');
      for (const [what, bg] of [['background', d.bg], ['highlight', d.paint(HOVER)]] as const) {
        const r = wcagRatio8(outline, bg);
        if (r < 3) failures.push(`${theme.id} ${governing}: input-border on ${what} is ${r.toFixed(3)}:1`);
      }
    }
    expect(themes).toBeGreaterThan(100);
    expect(failures, report(failures)).toEqual([]);
  });
});
