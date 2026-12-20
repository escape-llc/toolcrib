// Generator for the frozen fixture `slicesPre1308s7d.json` (issue #1308, step 7, batch 4: Select, Combobox, Tree, Rating,
// CommandPalette; contract: every emitted name and value is unchanged, except that all five start moving under
// `densityShift` through their spacing sites, owner ruling D1, and CommandPalette's free `maxListHeight` string becomes a
// size ladder, owner ruling D4: only its default, `21.875rem`, is pinned).
//
// PROVENANCE: the committed JSON was produced from branch `feat/1308-theme-rewrite` at commit 3bc527b, the parent of
// every batch 4 change, with the five slices still flat, by running from the repo root:
//
//   $env:GENERATE_SLICES_PRE_1308S7D = '1'
//   npx vitest run src/__tests__/fixtures/slicesPre1308s7d.generate.test.ts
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
import { ROWS, SLICES4, emittedFor, isGrouped } from '../testUtils/slicesBatch4';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_SLICES_PRE_1308S7D === '1';

const SCALES = [1, 1.5];

function capture() {
  const slices: Record<string, unknown> = {};
  for (const slice of SLICES4) {
    const fields: Record<string, unknown> = {};
    for (const row of ROWS.filter((r) => r.slice.id === slice.id)) {
      const states: Record<string, unknown> = {};
      for (const value of row.baselined) {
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
  const moved = Object.keys(densityShift(1)).filter((id) => SLICES4.some((s) => s.id === id)).sort();
  return { scales: SCALES, densityShiftNames: moved, slices };
}

it.skipIf(!enabled)('writes slicesPre1308s7d.json', () => {
  for (const row of ROWS) expect(isGrouped(row), `${row.title} must still be flat when the oracle is frozen`).toBe(false);
  const first = capture();
  expect(capture(), 'the capture must be deterministic before it is frozen').toEqual(first);
  const out = { source: 'feat/1308-theme-rewrite 3bc527b', ...first };
  writeFileSync(join(import.meta.dirname, 'slicesPre1308s7d.json'), `${JSON.stringify(out, null, 1)}\n`);
});
