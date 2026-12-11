// Generator for the frozen fixture `borderModePre1289.json` (issue #1289, law N4: border mode is byte-identical).
//
// PROVENANCE: the committed JSON was produced from `main` at commit 4c8120d (before any #1289 change) by
// running, from the repo root:
//
//   $env:GENERATE_BORDER_MODE_PRE_1289 = '1'
//   npx vitest run src/__tests__/fixtures/borderModePre1289.generate.test.tsx
//
// It stores, per case of `captureBorderMode` (containers, Block and Card variants, controls and the opened
// overlays), the relevant inline declarations and the `data-ai-domain` / `data-ai-edge` attributes of every
// rendered element. DO NOT re-run this against #1289 code: that would overwrite the oracle with the code's
// own output. Without the env var the test below is skipped.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { captureBorderMode } from '../testUtils/borderModeCapture';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_BORDER_MODE_PRE_1289 === '1';

it.skipIf(!enabled)('writes borderModePre1289.json', async () => {
  const first = await captureBorderMode();
  const second = await captureBorderMode();
  expect(second, 'the capture must be deterministic before it is frozen').toEqual(first);
  const out = { source: 'main 4c8120d', cases: first };
  writeFileSync(join(import.meta.dirname, 'borderModePre1289.json'), `${JSON.stringify(out, null, 1)}\n`);
});
