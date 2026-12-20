// Generator for the frozen fixture `slicesPre1308s7f.json` (issue #1308, step 7, batch 6: Avatar, Progress, VuMeter; contract:
// every emitted name and value is unchanged; none of the three uses the spacing scale, so none moves under `densityShift`;
// Avatar and Progress become a `round | rounded` sum, VuMeter a clamped number).
//
// PROVENANCE: the committed JSON was produced from branch `feat/1308-theme-rewrite` at commit 66b2c11, the parent of
// every batch 6 change, with the three slices still flat, by running from the repo root:
//
//   $env:GENERATE_SLICES_PRE_1308S7F = '1'
//   npx vitest run src/__tests__/fixtures/slicesPre1308s7f.generate.test.ts
//
// It stores, for Avatar and Progress, the slice's emission (names and raw values) of the round state and of the rounded state
// at every radius (`none`, `xs`..`xl`; the flat state `{ round: true }` and `{ round: false, <radius key>: step }`), and for
// VuMeter the emission of each thickness input (the in-range quarter steps, and the inputs a flat state clamps or ignores). Each
// is also evaluated to token numbers at scale 1 and at scale 1.5, and the generator records which of the three
// `densityShift(1)` names. DO NOT re-run this against step 7 code: that would overwrite the oracle with the code's own output.
// Without the env var the test below is skipped.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { densityShift } from '../../theme/densityShift';
import { evalTokens } from '../testUtils/spacingFields';
import { CORNERS, CORNER_STATES, VU_INPUTS, VUMETER_SPEC, SLICES6, cornerEmitted, vuEmitted, isGrouped } from '../testUtils/slicesBatch6';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_SLICES_PRE_1308S7F === '1';

const SCALES = [1, 1.5];

function entry(vars: Record<string, string>) {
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
  return { vars, evaluated };
}

function capture() {
  const slices: Record<string, unknown> = {};
  for (const spec of CORNERS) {
    slices[spec.id] = { states: Object.fromEntries(CORNER_STATES.map((key) => [key, entry(cornerEmitted(spec, key))])) };
  }
  slices[VUMETER_SPEC.id] = { states: Object.fromEntries(VU_INPUTS.map(({ key, value }) => [key, entry(vuEmitted(VUMETER_SPEC, value))])) };
  const moved = Object.keys(densityShift(1)).filter((id) => SLICES6.some((s) => s.id === id)).sort();
  return { scales: SCALES, densityShiftNames: moved, slices };
}

it.skipIf(!enabled)('writes slicesPre1308s7f.json', () => {
  for (const spec of SLICES6) expect(isGrouped(spec), `${spec.id} must still be flat when the oracle is frozen`).toBe(false);
  const first = capture();
  expect(capture(), 'the capture must be deterministic before it is frozen').toEqual(first);
  const out = { source: 'feat/1308-theme-rewrite 66b2c11', ...first };
  writeFileSync(join(import.meta.dirname, 'slicesPre1308s7f.json'), `${JSON.stringify(out, null, 1)}\n`);
});
