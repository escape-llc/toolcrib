// Generator for the frozen fixture `slicesPre1308s7a.json` (issue #1308, step 7, batch 1: Separator, Breadcrumb,
// Toolbar, UIGroup, Gallery, Kbd; contract: every emitted name and value is unchanged, except that the two spacing
// slices start moving under `densityShift`, owner ruling D1).
//
// PROVENANCE: the committed JSON was produced from branch `feat/1308-theme-rewrite` at commit cd645b8, the parent of
// every step 7 change, with the six slices still flat, by running from the repo root:
//
//   $env:GENERATE_SLICES_PRE_1308S7A = '1'
//   npx vitest run src/__tests__/fixtures/slicesPre1308s7a.generate.test.ts
//
// It stores, for every value of every field of each slice, the emitted variables (names and raw values) and each
// value evaluated to token numbers at scale 1 and at scale 1.5 (`null` where the value is a keyword, not a length), and
// which of the six `densityShift(1)` names. DO NOT re-run this against step 7 code: that would overwrite the oracle with
// the code's own output. Without the env var the test below is skipped.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { densityShift } from '../../theme/densityShift';
import { evalTokens } from '../testUtils/spacingFields';
import { BATCH, emittedFor, isGrouped } from '../testUtils/slicesBatch1';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_SLICES_PRE_1308S7A === '1';

const SCALES = [1, 1.5];

function capture() {
  const slices: Record<string, unknown> = {};
  for (const s of BATCH) {
    const states: Record<string, unknown> = {};
    for (const value of s.values) {
      const vars = emittedFor(s, value);
      const evaluated: Record<string, Record<string, number[] | null>> = {};
      for (const scale of SCALES) {
        evaluated[String(scale)] = Object.fromEntries(
          Object.entries(vars).map(([name, raw]) => {
            try {
              return [name, evalTokens(raw, scale)];
            } catch {
              return [name, null];
            }
          }),
        );
      }
      states[value] = { vars, evaluated };
    }
    slices[s.id] = { field: s.flatField, states };
  }
  const moved = Object.keys(densityShift(1)).filter((id) => BATCH.some((s) => s.id === id)).sort();
  return { scales: SCALES, densityShiftNames: moved, slices };
}

it.skipIf(!enabled)('writes slicesPre1308s7a.json', () => {
  for (const s of BATCH) expect(isGrouped(s), `${s.id} must still be flat when the oracle is frozen`).toBe(false);
  const first = capture();
  expect(capture(), 'the capture must be deterministic before it is frozen').toEqual(first);
  const out = { source: 'feat/1308-theme-rewrite cd645b8', ...first };
  writeFileSync(join(import.meta.dirname, 'slicesPre1308s7a.json'), `${JSON.stringify(out, null, 1)}\n`);
});
