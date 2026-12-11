/**
 * #1262 (part 2a of #1252), laws T51 and T52: non-text roles and the theme-wide `selected` tokens in the
 * eleven neutral domains. Evaluated as painted (8-bit sRGB, WCAG 2.2 ratios), over the contract grid
 * (37 base colors x 8 harmony modes x light/dark x sm/md/lg = 1776 themes).
 *
 * Sources outside the code:
 *  - T51: WCAG 2.2 SC 1.4.11 (3:1 for UI components and focus indicators); contract: `input-border` and
 *    `focus-ring` reach 3:1 on the domain background and on its highlight, in neutral domains.
 *  - T52: WCAG 2.2 SC 1.4.11; owner ruling (#1262 contract): `--ai-color-selected` and
 *    `--ai-color-<role>-selected` (secondary, accent, quaternary) are ONE value each, theme-wide, the same
 *    in every neutral domain, and each reaches 3:1 against every neutral background and every neutral
 *    highlight.
 *
 * Misreading caught here (frozen at step 0b of #1262):
 *  4. `--ai-color-selected` solved per neutral domain instead of once theme-wide -> T52 "same value in
 *     every neutral domain" (a per-domain solve against each domain's own reference luminance paints
 *     different values in light and dark neutral backgrounds).
 *  1. (also) neutral roles solved against the background only -> T51 "on highlight".
 */
import { describe, it, expect } from 'vitest';
import {
  GRID_SIZE,
  gridThemes,
  viewTheme,
  BORDER_ROLES,
  SELECTED_ROLES,
  NEUTRAL_DOMAINS,
  wcagRatio8,
  report,
  type RGB8,
} from './testUtils/contrastDomains';

const SLOW = 300_000;
const NEUTRAL = Object.keys(NEUTRAL_DOMAINS);

describe('T51: input-border and focus-ring clear 3:1 on the background and the highlight of every neutral domain', () => {
  it('whole grid', () => {
    const failures: string[] = [];
    let checks = 0;
    for (const theme of gridThemes()) {
      const view = viewTheme(theme);
      for (const name of NEUTRAL) {
        const d = view.domains.get(name)!;
        for (const role of BORDER_ROLES) {
          const c = d.paint(role);
          for (const [what, against] of [['background', d.bg], ['highlight', d.hover]] as const) {
            checks++;
            const r = wcagRatio8(c, against);
            if (r < 3) failures.push(`${theme.id} [${name}] ${role} on ${what}: ${r.toFixed(3)}:1`);
          }
        }
      }
    }
    expect(checks).toBe(GRID_SIZE * 11 * BORDER_ROLES.length * 2);
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);
});

describe('T52: each selected token is one theme-wide value and clears 3:1 on every neutral background and highlight', () => {
  it('same painted value in all 11 neutral domains, and >= 3:1 on all 22 neutral backgrounds and highlights, whole grid', () => {
    const failures: string[] = [];
    let checks = 0;
    for (const theme of gridThemes()) {
      const view = viewTheme(theme);
      const surfaces: Array<[string, RGB8]> = [];
      for (const name of NEUTRAL) {
        const d = view.domains.get(name)!;
        surfaces.push([`${name} background`, d.bg], [`${name} highlight`, d.hover]);
      }
      expect(surfaces).toHaveLength(22);
      for (const role of SELECTED_ROLES) {
        const first = view.domains.get(NEUTRAL[0])!.paint(role);
        for (const name of NEUTRAL) {
          const c = view.domains.get(name)!.paint(role);
          checks++;
          if (c.join() !== first.join()) failures.push(`${theme.id} ${role}: [${name}] paints ${c}, [${NEUTRAL[0]}] paints ${first} (must be one theme-wide value)`);
        }
        for (const [what, against] of surfaces) {
          checks++;
          const r = wcagRatio8(first, against);
          if (r < 3) failures.push(`${theme.id} ${role} ${first} on ${what}: ${r.toFixed(3)}:1`);
        }
      }
    }
    expect(checks).toBe(GRID_SIZE * SELECTED_ROLES.length * (11 + 22));
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);
});
