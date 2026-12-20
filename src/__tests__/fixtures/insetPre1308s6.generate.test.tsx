// Generator for the frozen fixture `insetPre1308s6.json` (issue #1308, step 6, law T83: a part with no nested
// container, and all of border mode, are identical to today).
//
// PROVENANCE: the committed JSON was produced from branch `feat/1308-theme-rewrite` at commit 40235f6, before any
// step 6 change, by running, from the repo root:
//
//   $env:GENERATE_INSET_PRE_1308S6 = '1'
//   npx vitest run src/__tests__/fixtures/insetPre1308s6.generate.test.tsx
//
// It stores, per case of `captureSurface` and `captureBorder`, the resolved inline padding, margin, display and
// width and every `data-ai-*` attribute of each rendered element. DO NOT re-run this against step 6 code: that
// would overwrite the oracle with the code's own output. Without the env var the test below is skipped.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { captureBorder, captureSurface } from '../testUtils/insetBaseline';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_INSET_PRE_1308S6 === '1';

it.skipIf(!enabled)('writes insetPre1308s6.json', async () => {
  const first = { surface: captureSurface(), border: await captureBorder() };
  const second = { surface: captureSurface(), border: await captureBorder() };
  expect(second, 'the capture must be deterministic before it is frozen').toEqual(first);
  const out = { source: 'feat/1308-theme-rewrite 40235f6', ...first };
  writeFileSync(join(import.meta.dirname, 'insetPre1308s6.json'), `${JSON.stringify(out, null, 1)}\n`);
});
