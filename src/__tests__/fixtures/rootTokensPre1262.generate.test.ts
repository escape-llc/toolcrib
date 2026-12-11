// Generator for the frozen fixture `rootTokensPre1262.json` (issue #1262: "no existing root value changes").
//
// PROVENANCE: the committed JSON was produced from `main` at commit 3dde2be (before any #1262
// implementation change) by running, from the repo root:
//
//   $env:GENERATE_ROOT_TOKENS_PRE_1262 = '1'
//   npx vitest run src/__tests__/fixtures/rootTokensPre1262.generate.test.ts
//
// It stores, for every theme of the contract's grid (testUtils/themeGrid.ts), a hash of the
// root map `paletteToCSSVariables` returned, plus the full map for three sample themes so a
// mismatch is readable. DO NOT re-run this against #1262 code: that would overwrite the
// oracle with the code's own output. Without the env var the test below is skipped.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { it, expect } from 'vitest';
import { gridThemes, gridBaseColors, makeTheme, GRID_SIZE } from '../testUtils/themeGrid';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_ROOT_TOKENS_PRE_1262 === '1';

const hashOf = (keys: string[], map: Record<string, string>) =>
  createHash('sha1').update(JSON.stringify(keys.map((k) => [k, map[k]]))).digest('hex').slice(0, 16);

it.skipIf(!enabled)('writes rootTokensPre1262.json', () => {
  const hashes: string[] = []; // in `gridThemes()` order
  let oldKeys: string[] | undefined;
  for (const t of gridThemes()) {
    const keys = Object.keys(t.root).sort();
    if (!oldKeys) oldKeys = keys;
    expect(keys).toEqual(oldKeys); // one key set across the grid
    hashes.push(hashOf(oldKeys, t.root));
  }
  expect(hashes).toHaveLength(GRID_SIZE);
  const base = gridBaseColors();
  const samples: Record<string, Record<string, string>> = {};
  for (const t of [
    makeTheme(base[base.length - 1], 'analogous', false, 'md'),
    makeTheme(base[base.length - 1], 'analogous', true, 'md'),
    makeTheme(base[4], 'tetradic', true, 'lg'),
  ]) {
    samples[t.id] = t.root;
  }
  const out = { source: 'main 3dde2be', gridSize: GRID_SIZE, oldKeys, hashes, samples };
  writeFileSync(join(import.meta.dirname, 'rootTokensPre1262.json'), JSON.stringify(out), 'utf8');
});
