/**
 * #1289 (2c, surface mode), law N4: border mode is byte-identical.
 *
 * Contract: issue #1289, "Contract (step 0)" C/N4 as amended by "Contract amendment 1": with `separation:
 * 'border'` (the default, and what a tree with no provider at all has), every shipped component emits the same
 * style it did before 2c. Owner rulings: the default is `'border'`; Q1 (3:1 control outlines only in surface
 * mode, border mode byte-identical).
 *
 * Oracle: the frozen fixture `fixtures/borderModePre1289.json`, captured from `main` at 4c8120d before any
 * #1289 change (procedure and warning in `fixtures/borderModePre1289.generate.test.tsx`; kit `narrow-oracle`).
 * The expected values come from the code as it was BEFORE the change, not from the code under test.
 * One narrowing (#1303 amendment 4, law T81; owner ruling 2026-12-12): the closed date fields'
 * `border-bottom-left-radius` was hand edited from `var(--ai-radius-lg)` to `var(--ai-radius-md)`, because a
 * closed popup changes no corner. A second narrowing (law T65; #1308 step 4, owner ruling O1, #1291): ChartTooltip
 * has its box in border mode too, so the tooltip element's line of `overlay:ChartTooltip` was hand edited to carry
 * the contract's background, border, corner radius and shadow. Every other line is as captured.
 * Over-specification guard: only the declarations 2c could touch (border, background, color, shadow, outline)
 * and the two attributes are compared, so an unrelated style change does not fail this file.
 *
 * Also here, N7's first half: `data-ai-edge="drop"` never appears in border mode, in any component, in any of
 * the three ways of being in border mode (no provider, a ThemeProvider at the default, an explicit
 * `separation="border"`).
 *
 * Misreadings caught (frozen at step 0b of #1289):
 *  - M4 (every control moved to `--ai-color-input-border` in both modes): the control cases change, so the
 *    fixture comparison fails.
 *  - M5 (a rule that is too broad drops a border in border mode too).
 */
import type { ReactElement } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { ThemeProvider } from '../theme/themeContext';
import { captureBorderMode, styleSnapshot, normaliseLines, resetElements } from './testUtils/borderModeCapture';
import { CONTAINERS, CONTROLS, OVERLAYS, identity } from './testUtils/surfaceCases';

interface Fixture { source: string; cases: Record<string, string[]> }
const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'borderModePre1289.json'), 'utf8')) as Fixture;

/**
 * Owner ruling (2026-12-13, #1308 step 4b): N4 compares modulo literal fallbacks. Every
 * `var(--ai-color-<name>, <fallback>)` on both sides is rewritten to `var(--ai-color-<name>)`, where the fallback
 * runs to its matching close paren (nested `rgba(...)` included). The root palette (`harmonies.ts`) always defines
 * every `--ai-color-*` token, so a fallback never takes effect; two outputs equal modulo fallbacks paint the same.
 * The fixture stays frozen. The positive controls below keep this from hiding a real regression.
 */
const COLOR_VAR_START = /var\(--ai-(?:color|slider)-[a-z0-9-]+(?=[,)])/g; // #1308 step 7 batch 7: Slider's own `var(--ai-slider-*, fallback)` literals go too
function stripColorFallbacks(line: string): string {
  COLOR_VAR_START.lastIndex = 0;
  let out = '';
  let pos = 0;
  let m: RegExpExecArray | null;
  while ((m = COLOR_VAR_START.exec(line)) !== null) {
    out += line.slice(pos, m.index) + m[0];
    let end = COLOR_VAR_START.lastIndex;
    if (line[end] === ',') {
      let depth = 0;
      let k = end + 1;
      for (; k < line.length; k++) {
        const ch = line[k];
        if (ch === '(') depth++;
        else if (ch === ')') {
          if (depth === 0) break;
          depth--;
        }
      }
      out += ')';
      end = k + 1;
    }
    pos = end;
    COLOR_VAR_START.lastIndex = pos;
  }
  return out + line.slice(pos);
}
const sameModuloFallbacks = (got: string[], want: string[]): boolean =>
  JSON.stringify(got.map(stripColorFallbacks)) === JSON.stringify(want.map(stripColorFallbacks));

afterEach(() => cleanup());

describe('the frozen pre-#1289 fixture is real', () => {
  it('names main 4c8120d and holds every container, control and overlay of the tables', () => {
    expect(fixture.source).toBe('main 4c8120d');
    for (const c of CONTAINERS) expect(fixture.cases[`container:${c.name}`], c.name).toBeDefined();
    for (const c of CONTROLS) expect(fixture.cases[`control:${c.name}`], c.name).toBeDefined();
    for (const o of OVERLAYS) expect(fixture.cases[`overlay:${o.name}`], o.name).toBeDefined();
    expect(Object.keys(fixture.cases).length).toBeGreaterThan(60);
  });

  it('is not a vacuous oracle: it records borders and backgrounds, and no case is empty', () => {
    for (const [name, lines] of Object.entries(fixture.cases)) expect(lines.length, name).toBeGreaterThan(0);
    const all = Object.values(fixture.cases).flat().join('\n');
    expect(all).toMatch(/border/);
    expect(all).toMatch(/background: var\(--ai-color-surface/);
    expect(all).toMatch(/data-ai-domain|domain=surface/);
  });
});

describe('N4: with no provider, every shipped component emits what it emitted at 4c8120d', () => {
  it('matches the fixture case by case', async () => {
    const live = await captureBorderMode();
    expect(Object.keys(live).sort()).toEqual(Object.keys(fixture.cases).sort());
    const failures: string[] = [];
    for (const [name, fixtureLines] of Object.entries(fixture.cases)) {
      // #1308 step 2c: both sides read through the step's change of mechanism (see borderModeCapture.tsx).
      const reset = resetElements(fixtureLines);
      const want = normaliseLines(fixtureLines, reset);
      const raw = normaliseLines(live[name] ?? [], reset);
      expect(want.length, `${name}: the normalised fixture case is not empty`).toBeGreaterThan(0);
      if (!sameModuloFallbacks(raw, want)) {
        const gotN = raw.map(stripColorFallbacks);
        const wantN = want.map(stripColorFallbacks);
        let i = wantN.findIndex((l, k) => l !== gotN[k]);
        if (i < 0) i = wantN.length;
        failures.push(`${name}: line ${i} differs\n  want: ${want[i] ?? '(none)'}\n  got:  ${raw[i] ?? '(missing)'}`);
      }
    }
    expect(failures, failures.slice(0, 6).join('\n')).toEqual([]);
  });
});

describe('N4 comparison normalizer: fallbacks are ignored, real differences are not', () => {
  it('rewrites a literal fallback, including a nested rgba(), to the bare token', () => {
    expect(stripColorFallbacks('border: 1px solid var(--ai-color-border, #e5e7eb)')).toBe('border: 1px solid var(--ai-color-border)');
    expect(stripColorFallbacks('background: var(--ai-color-info-bg, rgba(59, 130, 246, 0.1)); color: var(--ai-color-text, #111827)'))
      .toBe('background: var(--ai-color-info-bg); color: var(--ai-color-text)');
  });

  it('leaves a bare token and a non-colour var untouched', () => {
    expect(stripColorFallbacks('border: 1px solid var(--ai-color-border)')).toBe('border: 1px solid var(--ai-color-border)');
    expect(stripColorFallbacks('border-radius: var(--ai-radius-sm, 4px)')).toBe('border-radius: var(--ai-radius-sm, 4px)');
  });

  it('two lines that differ only in a fallback compare equal', () => {
    expect(sameModuloFallbacks(['border: 1px solid var(--ai-color-border, #e5e7eb)'], ['border: 1px solid var(--ai-color-border, #000)'])).toBe(true);
  });

  it('positive control: a different token name still fails after normalizing', () => {
    expect(sameModuloFallbacks(['border: 1px solid var(--ai-color-input-border, #e5e7eb)'], ['border: 1px solid var(--ai-color-border, #e5e7eb)'])).toBe(false);
  });

  it('positive control: a different width still fails after normalizing', () => {
    expect(sameModuloFallbacks(['border: 2px solid var(--ai-color-border, #e5e7eb)'], ['border: 1px solid var(--ai-color-border, #e5e7eb)'])).toBe(false);
  });
});

describe('#1308 2c normaliser (F5, A1): the change of mechanism is read through, real differences are not', () => {
  const line = (decls: string, key = 'button|') => `${key}|${decls}|domain=|edge=`;
  const norm = (decls: string, reset = new Set<string>()) => normaliseLines([line(decls)], reset);

  it('reads corner and paint variables as their fallbacks, shorthand radius as four longhands', () => {
    expect(
      norm('border-top-left-radius: var(--ai-corner-tl, 4px); border-top-right-radius: var(--ai-corner-tr, 4px); border-bottom-right-radius: var(--ai-corner-br, 4px); border-bottom-left-radius: var(--ai-corner-bl, 4px); background: var(--ai-paint-bg, var(--ai-color-surface, #fff))')
    ).toEqual(norm('border-radius: 4px; background: var(--ai-color-surface, #fff)'));
  });

  it('splits a shorthand by parenthesis depth, and reads each two-corner name jsdom emits as its two longhands', () => {
    const four = (tl: string, tr: string, br: string, bl: string) =>
      norm(`border-top-left-radius: ${tl}; border-top-right-radius: ${tr}; border-bottom-right-radius: ${br}; border-bottom-left-radius: ${bl}`);
    const nested = 'var(--ai-a, var(--ai-b))';
    expect(norm(`border-radius: ${nested} 2px`)).toEqual(four(nested, '2px', nested, '2px'));
    // What jsdom writes for the four pairs of longhands set to two different values (bottom is left first).
    const pair = (a: string, b: string) => [`border-${a}-radius: 1px`, `border-${b}-radius: 2px`].sort();
    const two = (decls: string) => norm(decls)[0].split('|')[2].split('; ');
    expect(two('border-top-radius: 1px 2px')).toEqual(pair('top-left', 'top-right'));
    expect(two('border-right-radius: 1px 2px')).toEqual(pair('top-right', 'bottom-right'));
    expect(two('border-bottom-radius: 1px 2px')).toEqual(pair('bottom-left', 'bottom-right'));
    expect(two('border-left-radius: 1px 2px')).toEqual(pair('top-left', 'bottom-left'));
    expect(norm(`border-top-radius: ${nested}; border-bottom-radius: ${nested}`)).toEqual(norm(`border-radius: ${nested}`));
    expect(norm('border-top-radius: 4px; border-bottom-radius: 4px 6px')).not.toEqual(norm('border-radius: 4px'));
  });

  it('drops the all: unset expansion, and the explicit resets only on an element that carried it', () => {
    const fixtureLines = [line('border: unset; color: unset; outline: unset')];
    const reset = resetElements(fixtureLines);
    expect(reset.has('button|')).toBe(true);
    expect(normaliseLines(fixtureLines, reset)).toEqual([]);
    expect(norm('border: medium; background: transparent; color: inherit', reset)).toEqual([]);
    expect(norm('background: transparent')).not.toEqual([]);
  });

  it('drops outline: none, and nothing else about outlines', () => {
    expect(norm('outline: medium')).toEqual([]);
    expect(norm('outline: 2px solid red')).not.toEqual([]);
  });

  it('positive control: a different paint, radius or variable still differs', () => {
    expect(norm('background: var(--ai-paint-bg, red)')).not.toEqual(norm('background: blue'));
    expect(norm('border-top-left-radius: var(--ai-corner-tl, 0px)')).not.toEqual(norm('border-top-left-radius: 4px'));
    expect(norm('background: var(--ai-other, red)')).not.toEqual(norm('background: red'));
  });
});

describe('N4/N7: border mode never drops an edge and never starts a level', () => {
  const ways: Array<[string, (ui: ReactElement) => ReactElement]> = [
    ['no provider', identity],
    ['ThemeProvider at the default', (ui) => <ThemeProvider>{ui}</ThemeProvider>],
    ['ThemeProvider separation border', (ui) => <ThemeProvider initialParameters={{ separation: 'border' } as never}>{ui}</ThemeProvider>],
  ];

  it.each(ways.map(([n, w]) => [n, w] as const))('%s: no element of any container, control or overlay carries data-ai-edge or a surface-N domain', async (_n, wrap) => {
    const offenders: string[] = [];
    const scan = (label: string, lines: string[]) => {
      for (const l of lines) if (/edge=drop|domain=surface-\d/.test(l) || /--ai-edge-width/.test(l)) offenders.push(`${label}: ${l}`);
    };
    for (const c of CONTAINERS) {
      const { container } = render(wrap(c.ui()));
      scan(c.name, styleSnapshot(container));
      cleanup();
    }
    for (const c of CONTROLS) {
      const { container } = render(wrap(c.ui()));
      scan(c.name, styleSnapshot(container));
      cleanup();
    }
    for (const o of OVERLAYS) {
      const container = await o.open(wrap);
      scan(o.name, [...styleSnapshot(container), ...styleSnapshot(document.body)]);
      cleanup();
    }
    expect(offenders, offenders.slice(0, 8).join('\n')).toEqual([]);
  });

  it('a ThemeProvider at the default and one with separation border render the same containers as no provider', () => {
    const lines = (wrap: (ui: ReactElement) => ReactElement) =>
      CONTAINERS.map((c) => {
        const { container } = render(wrap(c.ui()));
        const s = styleSnapshot(container);
        cleanup();
        return s;
      });
    const bare = lines(identity);
    expect(lines(ways[1][1])).toEqual(bare);
    expect(lines(ways[2][1])).toEqual(bare);
  });
});
