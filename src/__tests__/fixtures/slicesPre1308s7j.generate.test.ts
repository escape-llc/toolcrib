// Generator for the frozen fixture `slicesPre1308s7j.json` (issue #1308, step 7, batch 9b: padding, margin, radius, shadow;
// contract: every emitted name and value is unchanged when the group becomes the source and the getter is derived from it; the
// four stay parameter-driven, so nothing about them moves under `densityShift`).
//
// PROVENANCE: the committed JSON was produced from branch `feat/1308-theme-rewrite` at commit ce5ab0f, the parent of every
// batch 9b change, with the four slices still hand-written, `tierGroup` built FROM the getter, by running from the repo root:
//
//   $env:GENERATE_SLICES_PRE_1308S7J = '1'
//   npx vitest run src/__tests__/fixtures/slicesPre1308s7j.generate.test.ts
//
// It stores, for each family: the getter's output for every mode and for every bad mode (and with no argument); the registered
// slice's output for the same modes (the state in whichever shape the slice has); the variables the whole theme writes on `:root`
// (`themeVariables`) when the parameter holds each mode and each bad mode; for the three spacing families the same for every tier
// configuration of `testUtils/slicesBatch9b.ts` together with the `@media` blocks (`themeMediaBlocks`) that carry the family's
// variables; for shadow the theme with `shadowMode` left undefined. It also records which of the four `densityShift(1)` names.
// DO NOT re-run this against step 7 code: that would overwrite the oracle with the code's own output. Without the env var the
// test below is skipped.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { densityShift } from '../../theme/densityShift';
import { BAD_MODES, FAMILIES, TIER_CASES, badKey, defaultEmitted, getterOf, isGrouped, sliceEmit, themeFamilyBlocks, themeFamilyVars, type FamilySpec } from '../testUtils/slicesBatch9b';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_SLICES_PRE_1308S7J === '1';

function captureFamily(spec: FamilySpec) {
  const getter = getterOf(spec);
  const modes = [...spec.modes, ...BAD_MODES[spec.id]];
  const key = (m: unknown) => (typeof m === 'string' && spec.modes.includes(m) ? m : badKey(m));
  const out: Record<string, unknown> = {
    getter: { default: getter(), ...Object.fromEntries(modes.map((m) => [key(m), getter(m)])) },
    slice: { default: defaultEmitted(spec), ...Object.fromEntries(modes.map((m) => [key(m), sliceEmit(spec, m)])) },
    theme: Object.fromEntries(modes.map((m) => [key(m), themeFamilyVars(spec, m)])),
  };
  if (spec.tiered) {
    out.tiers = Object.fromEntries(TIER_CASES.map((t) => [t.key, { vars: themeFamilyVars(spec, t.value), blocks: themeFamilyBlocks(spec, t.value) }]));
  } else {
    out.themeUndefined = themeFamilyVars(spec, undefined);
  }
  return out;
}

function capture() {
  const moved = Object.keys(densityShift(1)).filter((id) => FAMILIES.some((f) => f.id === id)).sort();
  return { densityShiftNames: moved, families: Object.fromEntries(FAMILIES.map((spec) => [spec.id, captureFamily(spec)])) };
}

it.skipIf(!enabled)('writes slicesPre1308s7j.json', () => {
  for (const spec of FAMILIES) expect(isGrouped(spec), `${spec.id} must still be hand-written when the oracle is frozen`).toBe(false);
  const first = capture();
  expect(capture(), 'the capture must be deterministic before it is frozen').toEqual(first);
  const out = { source: 'feat/1308-theme-rewrite ce5ab0f', ...first };
  writeFileSync(join(import.meta.dirname, 'slicesPre1308s7j.json'), `${JSON.stringify(out, null, 1)}\n`);
});
