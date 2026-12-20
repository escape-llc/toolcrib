// Generator for the frozen fixture `slicesPre1308s7c.json` (issue #1308, step 7, batch 3: Label, Button, Input, FileUpload,
// ToggleGroup (id `toggle`), Text; contract: every emitted name and value is unchanged, except that Label, Button, Input,
// FileUpload and ToggleGroup start moving under `densityShift` through their spacing sites, owner ruling D1).
//
// PROVENANCE: the committed JSON was produced from branch `feat/1308-theme-rewrite` at commit b371099, the parent of
// every batch 3 change, with the six slices still flat, by running from the repo root:
//
//   $env:GENERATE_SLICES_PRE_1308S7C = '1'
//   npx vitest run src/__tests__/fixtures/slicesPre1308s7c.generate.test.ts
//
// It stores, for every value of every field of each slice (the other fields at their defaults), the slice's whole
// emission (names and raw values) and each value evaluated to token numbers at scale 1 and at scale 1.5 (`null` where
// the evaluator cannot read the value: a font weight keyword, a var of the font ladder), and which of the six
// `densityShift(1)` names. DO NOT re-run this against step 7 code: that would overwrite the oracle with the code's own
// output. Without the env var the test below is skipped.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { densityShift } from '../../theme/densityShift';
import { evalTokens } from '../testUtils/spacingFields';
import { ROWS, SLICES3, emittedFor, isGrouped } from '../testUtils/slicesBatch3';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_SLICES_PRE_1308S7C === '1';

const SCALES = [1, 1.5];

function capture() {
  const slices: Record<string, unknown> = {};
  for (const slice of SLICES3) {
    const fields: Record<string, unknown> = {};
    for (const row of ROWS.filter((r) => r.slice.id === slice.id)) {
      const states: Record<string, unknown> = {};
      for (const value of row.values) {
        const vars = emittedFor(row, value);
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
      fields[row.group] = { field: row.flatField, states };
    }
    slices[slice.id] = { fields };
  }
  const moved = Object.keys(densityShift(1)).filter((id) => SLICES3.some((s) => s.id === id)).sort();
  return { scales: SCALES, densityShiftNames: moved, slices };
}

it.skipIf(!enabled)('writes slicesPre1308s7c.json', () => {
  for (const row of ROWS) expect(isGrouped(row), `${row.title} must still be flat when the oracle is frozen`).toBe(false);
  const first = capture();
  expect(capture(), 'the capture must be deterministic before it is frozen').toEqual(first);
  const out = { source: 'feat/1308-theme-rewrite b371099', ...first };
  writeFileSync(join(import.meta.dirname, 'slicesPre1308s7c.json'), `${JSON.stringify(out, null, 1)}\n`);
});
