// Generator for the frozen fixture `slicesPre1308s7h.json` (issue #1308, step 7, batch 8: Tooltip, Viewer; contract: every
// emitted name and value is unchanged; the owner ruling of 2026-12-18 keeps the colour literals and groups the choice; the
// `var(--ai-color-x, #hex)` fallbacks go, names and values stay; neither slice uses spacing, so nothing moves under
// `densityShift`).
//
// PROVENANCE: the committed JSON was produced from branch `feat/1308-theme-rewrite` at commit f6a9ff7, the parent of every
// batch 8 change, with the two slices still flat, by running from the repo root:
//
//   $env:GENERATE_SLICES_PRE_1308S7H = '1'
//   npx vitest run src/__tests__/fixtures/slicesPre1308s7h.generate.test.ts
//
// It stores, for Tooltip, the slice's whole emission (names and raw values) of every theme against every size and of a
// corrupted theme and a corrupted size, and for Viewer the emission of every nav button size against every caption style and of
// a corrupted nav size and a corrupted caption style. Each state is also evaluated to token numbers at scale 1 and at scale 1.5
// (the `var()` fallbacks stripped first; a value that is not a plain token expression, such as a colour, stores null), and the
// generator records which of the two `densityShift(1)` names. DO NOT re-run this against step 7 code: that would overwrite the
// oracle with the code's own output. Without the env var the test below is skipped.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { densityShift } from '../../theme/densityShift';
import { evalTokens } from '../testUtils/spacingFields';
import { SLICES8, TOOLTIP_BAD, TOOLTIP_SPEC, TOOLTIP_STATES, VIEWER_BAD, VIEWER_SPEC, VIEWER_STATES, emitKey, isGrouped } from '../testUtils/slicesBatch8';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_SLICES_PRE_1308S7H === '1';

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
  const tooltip = Object.fromEntries([...TOOLTIP_STATES.map((s) => s.key), ...TOOLTIP_BAD].map((key) => [key, entry(emitKey(TOOLTIP_SPEC, key))]));
  const viewer = Object.fromEntries([...VIEWER_STATES.map((s) => s.key), ...VIEWER_BAD].map((key) => [key, entry(emitKey(VIEWER_SPEC, key))]));
  const moved = Object.keys(densityShift(1)).filter((id) => SLICES8.some((s) => s.id === id)).sort();
  return { scales: SCALES, densityShiftNames: moved, slices: { tooltip: { states: tooltip }, viewer: { states: viewer } } };
}

it.skipIf(!enabled)('writes slicesPre1308s7h.json', () => {
  for (const spec of SLICES8) expect(isGrouped(spec), `${spec.id} must still be flat when the oracle is frozen`).toBe(false);
  const first = capture();
  expect(capture(), 'the capture must be deterministic before it is frozen').toEqual(first);
  const out = { source: 'feat/1308-theme-rewrite f6a9ff7', ...first };
  writeFileSync(join(import.meta.dirname, 'slicesPre1308s7h.json'), `${JSON.stringify(out, null, 1)}\n`);
});
