// Generator for the frozen fixture `kindsPre1308s8a.json` (issue #1308, step 8, batch 8a: the kind of every variable a
// built-in group owns).
//
// The oracle is the `css.<kind>(...)` call that built each value: `css` is replaced by a copy that appends the kind to
// the string, and every group is emitted over its valid values. A value that did not end in a `css` call carries no mark.
//
// PROVENANCE: produced from branch `feat/1308-theme-rewrite` at commit e79e680, by running from the repo root:
//
//   $env:GENERATE_KINDS_PRE_1308S8A = '1'
//   npx vitest run src/__tests__/fixtures/kindsPre1308s8a.generate.test.ts
//
// Do not re-run it against step 8 code. Without the env var the test below is skipped.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it, expect, vi } from 'vitest';
import { builtInGroups, DOMAINS } from '../testUtils/slicesBatch8a';

const enabled = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.GENERATE_KINDS_PRE_1308S8A === '1';

vi.mock('../../theme/cssKinds', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../theme/cssKinds')>();
  if ((globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env.GENERATE_KINDS_PRE_1308S8A === '1') {
    const css = actual.css as unknown as Record<string, (s: string) => string>;
    for (const kind of Object.keys(css)) css[kind] = (s: string) => `${s}\u0001${kind}`;
  }
  return actual;
});

it.skipIf(!enabled)('writes kindsPre1308s8a.json', () => {
  const kinds: Record<string, Set<string>> = {};
  for (const { id, group, def } of builtInGroups()) {
    const values = [def.defaultValue, ...(DOMAINS[id]?.[group] ?? [])];
    for (const v of values) {
      for (const [name, emitted] of Object.entries(def.emit(v))) {
        kinds[name] ??= new Set();
        const mark = typeof emitted === 'string' ? /\u0001(\w+)$/.exec(emitted) : null;
        if (mark) kinds[name].add(mark[1]);
      }
    }
  }
  const out = Object.fromEntries(Object.keys(kinds).sort().map((n) => [n, [...kinds[n]].sort().join('|')]));
  expect(Object.keys(out).length).toBeGreaterThan(0);
  writeFileSync(join(import.meta.dirname, 'kindsPre1308s8a.json'), `${JSON.stringify(out, null, 1)}\n`);
});
