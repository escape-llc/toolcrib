// Generator for the frozen fixture `slicesPre1308s7g.json` (issue #1308, step 7, batch 7: RadioGroup, Slider; contract: every
// emitted name and value is unchanged; RadioGroup's `gap` becomes a spacing group, so it starts moving under `densityShift`
// (D1) and nothing else does; the literal `var(--ai-color-x, #hex)` fallbacks of Slider go, names and values stay).
//
// PROVENANCE: the committed JSON was produced from branch `feat/1308-theme-rewrite` at commit 6660b33, the parent of
// every batch 7 change, with the two slices still flat, by running from the repo root:
//
//   $env:GENERATE_SLICES_PRE_1308S7G = '1'
//   npx vitest run src/__tests__/fixtures/slicesPre1308s7g.generate.test.ts
//
// It stores, for RadioGroup, the slice's whole emission (names and raw values) of every gap against every dot size and of a
// corrupted gap and a corrupted dot size, and for Slider the emission of every track height x thumb shape x thumb size x
// detents setting and of a corrupted track height, a corrupted size under the cap, and a corrupted shape. Each state is also
// evaluated to token numbers at scale 1 and at scale 1.5 (the `var()` fallbacks stripped first; a value that is not a plain
// token expression, such as a gradient, stores null), and the generator records which of the two `densityShift(1)` names.
// DO NOT re-run this against step 7 code: that would overwrite the oracle with the code's own output. Without the env var the
// test below is skipped.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { densityShift } from '../../theme/densityShift';
import { evalTokens } from '../testUtils/spacingFields';
import { RADIOGROUP_SPEC, RADIO_BAD, RADIO_STATES, SLICES7, SLIDER_BAD, SLIDER_SPEC, SLIDER_STATES, emitKey, isGrouped } from '../testUtils/slicesBatch7';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_SLICES_PRE_1308S7G === '1';

const SCALES = [1, 1.5];
const noFallback = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');

function entry(vars: Record<string, string>) {
  const evaluated: Record<string, Record<string, number[] | null>> = {};
  for (const scale of SCALES) {
    evaluated[String(scale)] = Object.fromEntries(
      Object.entries(vars).map(([name, raw]) => {
        try {
          return [name, evalTokens(noFallback(raw), scale)];
        } catch {
          return [name, null];
        }
      }),
    );
  }
  return { vars, evaluated };
}

function capture() {
  const radio = Object.fromEntries([...RADIO_STATES.map((s) => s.key), ...RADIO_BAD].map((key) => [key, entry(emitKey(RADIOGROUP_SPEC, key))]));
  const slider = Object.fromEntries([...SLIDER_STATES.map((s) => s.key), ...SLIDER_BAD].map((key) => [key, entry(emitKey(SLIDER_SPEC, key))]));
  const moved = Object.keys(densityShift(1)).filter((id) => SLICES7.some((s) => s.id === id)).sort();
  return { scales: SCALES, densityShiftNames: moved, slices: { radiogroup: { states: radio }, slider: { states: slider } } };
}

it.skipIf(!enabled)('writes slicesPre1308s7g.json', () => {
  for (const spec of SLICES7) expect(isGrouped(spec), `${spec.id} must still be flat when the oracle is frozen`).toBe(false);
  const first = capture();
  expect(capture(), 'the capture must be deterministic before it is frozen').toEqual(first);
  const out = { source: 'feat/1308-theme-rewrite 6660b33', ...first };
  writeFileSync(join(import.meta.dirname, 'slicesPre1308s7g.json'), `${JSON.stringify(out, null, 1)}\n`);
});
