// Generator for the frozen fixture `slicesPre1308s7i.json` (issue #1308, step 7, batch 9a: typography, viewport, livingColor;
// contract: every emitted name and value is unchanged by the conversion to grouped slices; none of the three uses the spacing
// scale, so nothing moves under `densityShift`).
//
// PROVENANCE: the committed JSON was produced from branch `feat/1308-theme-rewrite` at commit 83b2e19, the parent of every
// batch 9a change, with the three slices still hand-written and flat, by running from the repo root:
//
//   $env:GENERATE_SLICES_PRE_1308S7I = '1'
//   npx vitest run src/__tests__/fixtures/slicesPre1308s7i.generate.test.ts
//
// It stores, for each slice, the slice's whole emission (names and raw values) of every state of `testUtils/slicesBatch9a.ts`:
// typography over every font family against every mono family, over a grid of master font sizes (each drives the eight ladder
// variables) and of line heights, two combined states, and a corrupted font, a corrupted mono family and a state that predates
// `monoFamily`; viewport over every mode against eleven inset tuples, a state of junk insets (negative, NaN, Infinity, missing) in
// auto and in manual, a state without a mode and a mode of no kind; livingColor over seven durations on, two off, and a
// corrupted switch. It also records which of the three `densityShift(1)` names. DO NOT re-run this against step 7 code: that
// would overwrite the oracle with the code's own output. Without the env var the test below is skipped.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { densityShift } from '../../theme/densityShift';
import { LIVING_SPEC, SLICES9A, STATES, TYPOGRAPHY_SPEC, VIEWPORT_SPEC, emitKey, isGrouped } from '../testUtils/slicesBatch9a';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_SLICES_PRE_1308S7I === '1';

function capture() {
  const slices = Object.fromEntries(
    SLICES9A.map((spec) => [spec.id, { states: Object.fromEntries(STATES[spec.id].map(({ key }) => [key, { vars: emitKey(spec, key) }])) }]),
  );
  const moved = Object.keys(densityShift(1)).filter((id) => SLICES9A.some((s) => s.id === id)).sort();
  return { densityShiftNames: moved, slices };
}

it.skipIf(!enabled)('writes slicesPre1308s7i.json', () => {
  for (const spec of [TYPOGRAPHY_SPEC, VIEWPORT_SPEC, LIVING_SPEC]) expect(isGrouped(spec), `${spec.id} must still be flat when the oracle is frozen`).toBe(false);
  const first = capture();
  expect(capture(), 'the capture must be deterministic before it is frozen').toEqual(first);
  const out = { source: 'feat/1308-theme-rewrite 83b2e19', ...first };
  writeFileSync(join(import.meta.dirname, 'slicesPre1308s7i.json'), `${JSON.stringify(out, null, 1)}\n`);
});
