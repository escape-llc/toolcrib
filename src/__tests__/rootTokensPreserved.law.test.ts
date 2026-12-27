/**
 * #1262 (part 2a of #1252): "No existing root value changes."
 *
 * LAWS.md T57 (first sentence: every pre-#1262 root key keeps its exact value). The nine added tokens are
 * `contrastDomains.root.law.test.ts`.
 *
 * For every theme of the contract grid (testUtils/themeGrid.ts: 37 base colors x 8 harmony modes x light/dark x
 * sm/md/lg = 1776), the value of every key the root map had before #1262 is identical afterwards, in the palette root
 * map (`paletteToCSSVariables`) and in the server's root CSS (`computeServerThemeCSS().rootVariablesCSS`).
 *
 * Oracle: the frozen fixture `fixtures/rootTokensPre1262.json`, taken from `main` at 3dde2be before any #1262 change
 * (the procedure is in `fixtures/rootTokensPre1262.generate.test.ts`). It stores one hash per theme, plus the full map
 * of three samples so a failure is readable. A frozen-oracle (kit) check: the expected values come from the code as it
 * was BEFORE this change, not from the code under test. Adding keys is allowed (nine tokens are added); changing an
 * existing value is not (the contract: "No existing root value changes").
 *
 * This file does not import the new module, so it passes on the tree before the implementation (a sanity check on the
 * oracle itself) and must keep passing after it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { parseRootDeclarations } from './testUtils/themeEmission';
import { GRID_SIZE, gridThemes } from './testUtils/themeGrid';

interface Fixture {
  source: string;
  gridSize: number;
  oldKeys: string[];
  hashes: string[];
  samples: Record<string, Record<string, string>>;
}
const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'rootTokensPre1262.json'), 'utf8')) as Fixture;

const hashOf = (keys: string[], map: Record<string, string>) =>
  createHash('sha1').update(JSON.stringify(keys.map((k) => [k, map[k]]))).digest('hex').slice(0, 16);

const NEW_TOKENS = [
  '--ai-color-link', '--ai-color-link-visited', '--ai-color-placeholder', '--ai-color-input-border', '--ai-color-hover-bg',
  '--ai-color-selected', '--ai-color-secondary-selected', '--ai-color-accent-selected', '--ai-color-quaternary-selected',
];

describe('the frozen pre-#1262 fixture is real', () => {
  it('names main 3dde2be, covers the whole grid, and holds that commit\'s root keys', () => {
    expect(fixture.source).toBe('main 3dde2be');
    expect(fixture.gridSize).toBe(GRID_SIZE);
    expect(GRID_SIZE).toBe(1776);
    expect(fixture.hashes).toHaveLength(GRID_SIZE);
    expect(fixture.oldKeys.length).toBeGreaterThan(80);
    for (const k of ['--ai-color-primary-readable', '--ai-color-secondary-readable', '--ai-color-text', '--ai-color-text-muted', '--ai-color-focus-ring', '--ai-color-border']) {
      expect(fixture.oldKeys).toContain(k);
    }
    for (const k of NEW_TOKENS) expect(fixture.oldKeys, `${k} is new in #1262`).not.toContain(k);
    expect(Object.keys(fixture.samples)).toHaveLength(3);
  });
});

describe('no existing root value changes (frozen oracle, whole grid)', () => {
  it('every old key keeps its exact value, in the palette root map and in the server root CSS', () => {
    const failures: string[] = [];
    let i = 0;
    for (const theme of gridThemes()) {
      const expected = fixture.hashes[i++];
      if (hashOf(fixture.oldKeys, theme.root) !== expected) {
        const sample = fixture.samples[theme.id];
        const detail = sample
          ? ' changed: ' + fixture.oldKeys.filter((k) => theme.root[k] !== sample[k]).slice(0, 5).map((k) => `${k} = ${theme.root[k]} (was ${sample[k]})`).join('; ')
          : '';
        failures.push(`${theme.id}: palette root map's old keys differ from the frozen map${detail}`);
      }
      const server = parseRootDeclarations(computeServerThemeCSS(theme.params).rootVariablesCSS);
      const lost = fixture.oldKeys.find((k) => !(k in server));
      if (lost) failures.push(`${theme.id}: server root lost ${lost}`);
      else if (hashOf(fixture.oldKeys, server) !== expected) failures.push(`${theme.id}: server root's old keys differ from the frozen map`);
    }
    expect(i).toBe(GRID_SIZE);
    expect(failures.length, `${failures.length} failure(s); first:\n${failures.slice(0, 10).join('\n')}`).toBe(0);
  }, 300_000);
});
