// Generator for the frozen fixture `editorPre1308s8a.json` (issue #1308, step 8, batch 8a: the Theme Editor's DOM and the
// patch each interaction emits, per slice section and conditional state, while the controls are still hand-written).
//
// PROVENANCE: the committed JSON was produced from branch `feat/1308-theme-rewrite` at commit e79e680, the parent of every
// step 8 change, by running from the repo root:
//
//   $env:GENERATE_EDITOR_PRE_1308S8A = '1'
//   npx vitest run src/__tests__/fixtures/editorPre1308s8a.generate.test.tsx
//
// DO NOT re-run this against step 8 code: that would overwrite the oracle with the code's own output. Without the env var
// the test below is skipped.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect, vi } from 'vitest';
import { captureCase, captureOutline, casesOf, sectionIds, type Harness } from '../testUtils/slicesBatch8a';

const harness = vi.hoisted(() => ({ state: {}, log: [] }) as Harness);
vi.mock('../../theme/themeContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../theme/themeContext')>();
  return {
    ...actual,
    useTheme: () => {
      const theme = actual.useTheme();
      return { ...theme, sliceStates: { ...theme.sliceStates, ...harness.state }, setSliceState: (id: string, patch: unknown) => void harness.log.push({ id, patch }) };
    },
  };
});

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_EDITOR_PRE_1308S8A === '1';

it.skipIf(!enabled)('writes editorPre1308s8a.json', { timeout: 600_000 }, async () => {
  const outline = captureOutline();
  const sections: Record<string, Record<string, unknown>> = {};
  for (const id of sectionIds(outline)) {
    sections[id] = {};
    for (const [name, overrides] of casesOf(id)) {
      const first = await captureCase(harness, id, overrides);
      expect(await captureCase(harness, id, overrides), `${id}/${name}: the capture must be deterministic`).toEqual(first);
      expect(first.controls.length, `${id}/${name}`).toBeGreaterThan(0);
      sections[id][name] = first;
    }
  }
  writeFileSync(join(import.meta.dirname, 'editorPre1308s8a.json'), `${JSON.stringify({ source: 'feat/1308-theme-rewrite e79e680', outline, sections }, null, 1)}\n`);
});
