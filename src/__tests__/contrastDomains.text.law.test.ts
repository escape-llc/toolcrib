/**
 * #1262 (part 2a of #1252), laws T50 and T53, plus the contract's highlight and filled-domain rules.
 *
 * Everything is evaluated as painted: every declared value is evaluated to 8-bit sRGB by the
 * test's own CSS evaluator (testUtils/cssEval.ts + contrastDomains.ts), and contrast is the WCAG 2.2
 * ratio of those 8-bit channels. Grid: hues 0-330 step 30 at (s,v) (76,96) (90,60) (30,90) plus
 * defaultParameters.baseColor, x all 8 harmony modes x light/dark x surfaceContrast sm/md/lg = 1776
 * themes, x 19 domains (11 neutral, 8 filled).
 *
 * Sources outside the code:
 *  - T50: WCAG 2.2 SC 1.4.3 (4.5:1 for text); owner ruling #1252 / contract: each text role clears it
 *    on the domain background AND on the domain's highlight (hover-bg), neutral and filled domains.
 *  - T53: contract: in a filled domain the highlight is mixed AWAY from the text (owner ruling), so the
 *    text contrasts at least as much on the highlight as on the fill.
 *  - Highlight: contract: the background's painted 8-bit channels mixed 12% in gamma sRGB (CSS Color 5
 *    color-mix(in srgb)), emitted as an rgb() literal; neutral: toward black when the text darkens and
 *    toward white when it lightens; filled: away from the text.
 *  - Direction: contract: by the background's painted luminance against Y* = sqrt(1.05*0.05)-0.05
 *    (WCAG: black and white tie there); strictly below lightens, at or above darkens.
 *  - Filled: contract: every foreground role (selected included) is pure black or pure white, whichever
 *    contrasts more with the fill (worst case 4.58:1 at Y*).
 *
 * Misreadings caught here (frozen at step 0b of #1262):
 *  1. neutral text solved against the background only          -> T50 "on highlight"
 *  2. filled highlight mixed toward the text                     -> T53 and the exact highlight test
 *  7. highlight luminance from an HSV mix, not painted channels  -> T50 "on highlight" (an HSV-derived
 *     luminance misses 4.5:1 on the painted highlight in ~2% of solves) and the exact highlight test
 */
import { describe, it, expect } from 'vitest';
import {
  GRID_SIZE,
  gridThemes,
  viewTheme,
  TEXT_ROLES,
  BORDER_ROLES,
  SELECTED_ROLES,
  BG,
  ALL_DOMAINS,
  NEUTRAL_DOMAINS,
  FILLED_DOMAINS,
  BACKGROUND_TOKEN,
  paintValue,
  wcagRatio8,
  wcagLuminance8,
  mixToward,
  isGray,
  Y_STAR,
  nearYStar,
  report,
} from './testUtils/contrastDomains';

const SLOW = 300_000;

describe('the grid and the domain table are the contract\'s', () => {
  it('19 domains: 11 neutral, 8 filled; 1776 themes', () => {
    expect(Object.keys(NEUTRAL_DOMAINS)).toHaveLength(11);
    expect(Object.keys(FILLED_DOMAINS)).toHaveLength(8);
    expect(ALL_DOMAINS).toHaveLength(19);
    expect(GRID_SIZE).toBe(1776);
    expect(new Set(ALL_DOMAINS).size).toBe(19);
  });
});

describe('T50: every text role clears 4.5:1 on its domain background and on its highlight, as painted', () => {
  it('neutral and filled domains, whole grid', () => {
    const failures: string[] = [];
    let checks = 0;
    let themes = 0;
    for (const theme of gridThemes()) {
      themes++;
      const view = viewTheme(theme);
      for (const [name, d] of view.domains) {
        for (const role of TEXT_ROLES) {
          const c = d.paint(role);
          for (const [what, against] of [['background', d.bg], ['highlight', d.hover]] as const) {
            checks++;
            const r = wcagRatio8(c, against);
            if (r < 4.5) failures.push(`${theme.id} [${name}] ${role} on ${what}: ${r.toFixed(3)}:1`);
          }
        }
      }
    }
    expect(themes).toBe(GRID_SIZE);
    expect(checks).toBe(GRID_SIZE * 19 * TEXT_ROLES.length * 2); // not vacuous
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);
});

describe('highlight (hover-bg): the background\'s painted channels mixed 12% in gamma sRGB, an exact rgb() literal', () => {
  it('equals the reference mix, in the contract\'s direction, in every domain of the grid', () => {
    const failures: string[] = [];
    let checked = 0;
    for (const theme of gridThemes()) {
      const view = viewTheme(theme);
      for (const [name, d] of view.domains) {
        const literal = d.byName.get('--ai-color-hover-bg')!;
        if (!/^rgb\(\s*\d+[\s,]+\d+[\s,]+\d+\s*\)$/.test(literal)) {
          failures.push(`${theme.id} [${name}] hover-bg is not an rgb() literal: ${literal}`);
          continue;
        }
        let allowed: Array<0 | 255>;
        if (d.neutral) {
          // Neutral: toward black when the text darkens (bg at or above Y*), toward white when it lightens.
          allowed = nearYStar(d.bgLum) ? [0, 255] : [d.bgLum < Y_STAR ? 255 : 0];
        } else {
          // Filled: away from the text (owner ruling): black text -> toward white, white text -> toward black.
          const text = d.paint('--ai-color-text');
          if (isGray(text, 255)) allowed = [0];
          else if (isGray(text, 0)) allowed = [255];
          else { failures.push(`${theme.id} [${name}] filled text is neither black nor white: ${text}`); continue; }
        }
        checked++;
        const ok = allowed.some((t) => {
          const want = mixToward(d.bg, t);
          return want[0] === d.hover[0] && want[1] === d.hover[1] && want[2] === d.hover[2];
        });
        if (!ok) {
          failures.push(`${theme.id} [${name}] hover-bg ${d.hover} is not ${allowed.map((t) => `${mixToward(d.bg, t)} (toward ${t ? 'white' : 'black'})`).join(' or ')} of bg ${d.bg}`);
        }
      }
    }
    expect(checked).toBeGreaterThan(GRID_SIZE * 15);
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);
});

describe('T53: in a filled domain, text contrast on the highlight is at least its contrast on the fill', () => {
  it('every text role, every filled domain, whole grid', () => {
    const failures: string[] = [];
    let checks = 0;
    for (const theme of gridThemes()) {
      const view = viewTheme(theme);
      for (const name of Object.keys(FILLED_DOMAINS)) {
        const d = view.domains.get(name)!;
        for (const role of TEXT_ROLES) {
          checks++;
          const c = d.paint(role);
          const onFill = wcagRatio8(c, d.bg);
          const onHl = wcagRatio8(c, d.hover);
          if (onHl < onFill) failures.push(`${theme.id} [${name}] ${role}: ${onHl.toFixed(3)} on highlight < ${onFill.toFixed(3)} on fill`);
        }
      }
    }
    expect(checks).toBe(GRID_SIZE * 8 * TEXT_ROLES.length);
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);
});

describe('contract: filled domains use pure black or white, the better of the two, for every foreground role', () => {
  it('text roles, borders and selected tokens are 0,0,0 or 255,255,255 and contrast at least as much as the other', () => {
    const failures: string[] = [];
    let checks = 0;
    for (const theme of gridThemes()) {
      const view = viewTheme(theme);
      for (const name of Object.keys(FILLED_DOMAINS)) {
        const d = view.domains.get(name)!;
        const toWhite = wcagRatio8([255, 255, 255], d.bg);
        const toBlack = wcagRatio8([0, 0, 0], d.bg);
        for (const role of [...TEXT_ROLES, ...BORDER_ROLES, ...SELECTED_ROLES]) {
          checks++;
          const c = d.paint(role);
          const white = isGray(c, 255);
          const black = isGray(c, 0);
          if (!white && !black) { failures.push(`${theme.id} [${name}] ${role} = ${c}, not black or white`); continue; }
          const got = white ? toWhite : toBlack;
          const other = white ? toBlack : toWhite;
          if (got < other - 1e-6) failures.push(`${theme.id} [${name}] ${role} is ${white ? 'white' : 'black'} (${got.toFixed(3)}) but ${white ? 'black' : 'white'} gives ${other.toFixed(3)}`);
        }
      }
    }
    expect(checks).toBe(GRID_SIZE * 8 * (TEXT_ROLES.length + BORDER_ROLES.length + SELECTED_ROLES.length));
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);
});

describe('contract: direction follows the background\'s luminance, in every real domain of the grid', () => {
  it('neutral text is lighter than its background iff the background is strictly below Y*, darker otherwise', () => {
    const failures: string[] = [];
    let checked = 0;
    for (const theme of gridThemes()) {
      const view = viewTheme(theme);
      for (const [name, d] of view.domains) {
        if (!d.neutral || nearYStar(d.bgLum)) continue;
        checked++;
        const text = d.paint('--ai-color-text');
        const lighter = wcagLuminance8(text) > d.bgLum;
        const expectLighter = d.bgLum < Y_STAR;
        if (lighter !== expectLighter) failures.push(`${theme.id} [${name}] bg lum ${d.bgLum.toFixed(4)} text ${text} (${lighter ? 'lighter' : 'darker'} than bg ${d.bg})`);
      }
    }
    expect(checked).toBeGreaterThan(GRID_SIZE * 10);
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);

  // An inference from the contract's list ("Custom properties: --ai-color-bg, ...") and its domain table;
  // flagged for the arbiter in the report. Remove this test if the arbiter rules --ai-color-bg is not the domain background.
  it('each rule declares --ai-color-bg as the domain\'s own background', () => {
    const failures: string[] = [];
    for (const theme of gridThemes(3)) {
      const view = viewTheme(theme);
      for (const [name, d] of view.domains) {
        const rootBg = paintValue(theme.root[BACKGROUND_TOKEN[name]], theme.root);
        const declared = d.paint(BG);
        if (declared.join() !== rootBg.join()) failures.push(`${theme.id} [${name}] --ai-color-bg paints ${declared}, domain background is ${rootBg}`);
      }
    }
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);
});
