// Generator for the frozen fixture `slicesPre1308s7e.json` (issue #1308, step 7, batch 5: Carousel, Chart, ScrollArea,
// DatePicker, ToggleControl; contract: every emitted name and value is unchanged; none of the five uses the spacing scale, so
// none moves under `densityShift`; the literal `var(--ai-color-x, #hex)` fallbacks of Carousel go, names and values stay).
//
// PROVENANCE: the committed JSON was produced from branch `feat/1308-theme-rewrite` at commit 23b3b7d, the parent of
// every batch 5 change, with the five slices still flat, by running from the repo root:
//
//   $env:GENERATE_SLICES_PRE_1308S7E = '1'
//   npx vitest run src/__tests__/fixtures/slicesPre1308s7e.generate.test.ts
//
// It stores, for every value of every field of each slice (the other fields at their defaults), the slice's whole
// emission (names and raw values) and each value evaluated to token numbers at scale 1 and at scale 1.5, and which of the
// five `densityShift(1)` names. DO NOT re-run this against step 7 code: that would overwrite the oracle with the code's
// own output. Without the env var the test below is skipped.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { densityShift } from '../../theme/densityShift';
import { evalTokens } from '../testUtils/spacingFields';
import { ROWS, SLICES5, emittedFor, isGrouped } from '../testUtils/slicesBatch5';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_SLICES_PRE_1308S7E === '1';

const SCALES = [1, 1.5];

function capture() {
  const slices: Record<string, unknown> = {};
  for (const slice of SLICES5) {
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
  const moved = Object.keys(densityShift(1)).filter((id) => SLICES5.some((s) => s.id === id)).sort();
  return { scales: SCALES, densityShiftNames: moved, slices };
}

it.skipIf(!enabled)('writes slicesPre1308s7e.json', () => {
  for (const row of ROWS) expect(isGrouped(row), `${row.title} must still be flat when the oracle is frozen`).toBe(false);
  const first = capture();
  expect(capture(), 'the capture must be deterministic before it is frozen').toEqual(first);
  const out = { source: 'feat/1308-theme-rewrite 23b3b7d', ...first };
  writeFileSync(join(import.meta.dirname, 'slicesPre1308s7e.json'), `${JSON.stringify(out, null, 1)}\n`);
});
