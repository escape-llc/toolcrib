/**
 * LAWS.md T116 (groups, patches and slices take zod as an argument and do not import it).
 * #1308 step 7, batch 3 (arbiter ruling): zod is injected, never imported, on the runtime slice path.
 *
 * A component that reads a grouped slice must not pull zod into its bundle: the schema builders take the zod namespace
 * as a parameter (`PatchOps.schema(z)`, each group's `schema(z)`, `GroupedSlice.patchSchema(z)`), and the callers that
 * validate (the slice registry, theme persistence, the editor) import zod themselves. So no module of the runtime slice
 * path (`theme/patchAlgebra.ts`, `theme/groupedSlice.ts`, `theme/groups/*.ts`) may import 'zod' at runtime; a
 * type-only import (`import type { z } from 'zod'`) is erased and allowed.
 *
 * The behavioural proof is the bundle-size budget (`npm run test-bundle-size`, "Button only"); this is the structural
 * guard that names the file that regressed.
 *
 * MUTATION PROOF: a runtime `import { z } from 'zod'` in any scanned file -> "no scanned file imports zod at runtime";
 * a scanner that ignores `import { type X, z }`, `export ... from` or `require` -> the scanner self-test.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const THEME = path.join(__dirname, '..', 'theme');

/** The files of the runtime slice path. */
const scanned = (): string[] => [
  path.join(THEME, 'patchAlgebra.ts'),
  path.join(THEME, 'groupedSlice.ts'),
  ...fs.readdirSync(path.join(THEME, 'groups')).filter((f) => /\.tsx?$/.test(f)).map((f) => path.join(THEME, 'groups', f)),
];

/** The source with comments removed (a scan sees only executable text). */
const code = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');

/** The runtime (non-type-only) references to 'zod' in a source text. */
export function runtimeZodImports(src: string): string[] {
  const text = code(src);
  const hits: string[] = [];
  // `import x from 'zod'`, `import { z } from 'zod'`, `import { type A, z } from 'zod'`, `import 'zod'`, `export * from 'zod'`
  for (const m of text.matchAll(/\b(import|export)\b([^;]*?)\bfrom\s*['"]zod(?:\/[^'"]*)?['"]|\bimport\s*['"]zod(?:\/[^'"]*)?['"]/g)) {
    const clause = (m[2] ?? '').trim();
    if (m[1] === 'import' && /^type\b/.test(clause)) continue; // `import type { z } from 'zod'` is erased
    if (m[1] === 'export' && /^type\b/.test(clause)) continue;
    hits.push(m[0].replace(/\s+/g, ' '));
  }
  for (const m of text.matchAll(/\b(?:require|import)\s*\(\s*['"]zod(?:\/[^'"]*)?['"]\s*\)/g)) hits.push(m[0]);
  return hits;
}

describe('zod is injected on the runtime slice path', () => {
  it('scans a non-empty set of files (the scan cannot pass vacuously)', () => {
    const files = scanned();
    expect(files.length).toBeGreaterThan(8);
    for (const f of files) expect(fs.existsSync(f), f).toBe(true);
  });

  it('no scanned file imports zod at runtime (only `import type` is allowed)', () => {
    const bad = scanned().flatMap((f) => runtimeZodImports(fs.readFileSync(f, 'utf8')).map((h) => `${path.relative(THEME, f)}: ${h}`));
    expect(bad).toEqual([]);
  });

  it('the scanner self-test: it sees every runtime form and passes the type-only forms', () => {
    expect(runtimeZodImports("import { z } from 'zod';")).toHaveLength(1);
    expect(runtimeZodImports("import { type ZodType, z } from 'zod';")).toHaveLength(1);
    expect(runtimeZodImports("import * as z from 'zod'")).toHaveLength(1);
    expect(runtimeZodImports("import 'zod';")).toHaveLength(1);
    expect(runtimeZodImports("export { z } from 'zod';")).toHaveLength(1);
    expect(runtimeZodImports("const z = require('zod');")).toHaveLength(1);
    expect(runtimeZodImports("import type { z } from 'zod';")).toEqual([]);
    expect(runtimeZodImports("import type { ZodType } from 'zod'\nimport { x } from './y';")).toEqual([]);
    expect(runtimeZodImports("// import { z } from 'zod'\n/* import { z } from 'zod' */")).toEqual([]);
  });
});
