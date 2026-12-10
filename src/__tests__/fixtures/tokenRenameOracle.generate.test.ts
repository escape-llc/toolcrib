// Generator for the frozen oracle `tokenRenameOracle.json` (issue #1255, law R1).
//
// PROVENANCE: the committed JSON was produced from `main` at commit 3357709
// (before any #1255 implementation change) by running, from the repo root:
//
//   $env:GENERATE_TOKEN_RENAME_ORACLE = '1'
//   npx vitest run src/__tests__/fixtures/tokenRenameOracle.generate.test.ts
//
// The dump is whatever `emitAll()` in `../testUtils/themeEmission.ts` returns
// (paletteToCSSVariables via generateHarmonyPalette, computeServerThemeCSS with
// all its string outputs, scaleInitialValuesCSS, and the animation/typography
// slices' getCSSVariables at default and non-default states), over the cross
// product base color x light/dark x harmony mode x surfaceContrast.
//
// DO NOT re-run this against renamed code: that would overwrite the oracle with
// the code's own output and make law R1 self-affirming. Without the env var the
// test below is skipped, so it is inert in the normal suite.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { emitAll, compressDump, expandOracle } from '../testUtils/themeEmission';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_TOKEN_RENAME_ORACLE === '1';

it.skipIf(!enabled)('writes tokenRenameOracle.json', () => {
  const dump = emitAll('main 3357709');
  const path = join(import.meta.dirname, 'tokenRenameOracle.json');
  const text = JSON.stringify(compressDump(dump));
  writeFileSync(path, text, 'utf8');
  expect(expandOracle(JSON.parse(text))).toEqual(dump); // the compression is lossless
  expect(dump.meta.inputCount).toBeGreaterThan(0);
});
