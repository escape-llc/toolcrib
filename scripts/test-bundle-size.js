/**
 * Bundle-size budget for the `#toolcrib` barrel (#1033).
 *
 * Builds two consumer entries through the public barrel with Vite's
 * programmatic API (production, minified, no `sideEffects` field anywhere,
 * i.e. the worst case a consumer can have) and fails when either exceeds its
 * budget:
 *
 *   - `import '#toolcrib'`           nothing used: should be near-empty
 *   - `import { Button } from ...`   one component: should be that component
 *
 * What it guards: a component whose module has a top-level side effect (a
 * `Card.Header = ...` assignment, an unannotated `Object.assign`, a singleton
 * constructed at import time) can't be dropped by a bundler even when unused,
 * so it silently inflates every consumer. tsc, the tests and the manifest
 * checks can't see that; a measured size can.
 *
 * Named `test-*`, not `check-*`: `check-*` npm scripts are generator drift
 * checks and scripts/lib/buildGraph.test.js requires each to have a
 * build-graph.json node (declared file inputs/outputs). This one has no
 * generated output, and its input is the whole of `src/**`, so a graph node
 * would only restate "everything affects it".
 *
 * Budgets are bytes of minified JavaScript (all emitted chunks). Like
 * llms.txt's size budget in generate-docs.js they are plain constants with
 * real headroom above the measured size, not derived from anything else. If a
 * real addition needs more room, measure (`npm run test-bundle-size` prints
 * the sizes), raise the constant deliberately with the reason in the commit,
 * and don't route around a failure here; first confirm the growth isn't a new
 * module-scope side effect (see the treeshaking-review skill).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

// Vite 8 / rolldown, this script. origin/main before #1033's slot rewrite:
// nothing used 376 857, Button only 376 873. After the slot rewrite: 184 306
// and 184 322. After lazy observerManager/theme slice registration and pure
// annotations on the honest singletons and module-scope calls: 144 851 and
// 144 867. After annotating the inner `React.forwardRef` of the eight
// `Object.assign(forwardRef(...))` components (#1058): 9 503 and 21 026
// (React itself is most of the former). Budgets sit ~10% above those sizes.
// Surface mode (#1289) adds the separation state, setter and edge stylesheet
// to ThemeProvider: 10 171 to 10 526 for 'nothing used', real growth with no
// module-scope side effect (the context is annotated /* @__PURE__ */).
// Grouped slices (#1308 step 7): Button reads its slice through the grouped
// runtime (groupedSlice, patchAlgebra, instanceScope; zod is injected, not
// imported), 21 026 to 25 203. Owner ruling 2026-12-17: raise to 26 000; every
// grouped component shares that cost once. Owner ruling 2026-12-18: raise to
// 27 000 once padding, margin, radius and shadow are built from groups too
// (26 555).
export const BUDGETS = {
  'nothing used': 10800,
  'Button only': 27000,
};

const ENTRIES = {
  'nothing used': `import '#toolcrib';\n`,
  'Button only': `import { Button } from '#toolcrib';\nconsole.log(Button);\n`,
};

async function measure(entrySource) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-size-'));
  try {
    const entry = path.join(dir, 'entry.js');
    fs.writeFileSync(entry, entrySource);
    const result = await build({
      root: dir,
      configFile: false,
      logLevel: 'silent',
      mode: 'production',
      plugins: [react()],
      resolve: { alias: { '#toolcrib': path.join(ROOT, 'src', 'index.ts') } },
      build: { write: false, minify: true, rollupOptions: { input: entry } },
    });
    const outputs = (Array.isArray(result) ? result : [result]).flatMap((r) => r.output);
    return outputs.filter((o) => o.type === 'chunk').reduce((sum, c) => sum + Buffer.byteLength(c.code), 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  let failed = false;
  for (const [name, source] of Object.entries(ENTRIES)) {
    const bytes = await measure(source);
    const budget = BUDGETS[name];
    const ok = bytes <= budget;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${bytes} bytes (budget ${budget})`);
    if (!ok) failed = true;
  }
  if (failed) {
    console.error(
      '\nA bundle exceeded its budget. First look for a new module-scope side effect that stops something tree-shaking ' +
        '(a `Component.X = ...` statement, an `Object.assign` without /* @__PURE__ */, a singleton built at import). ' +
        'Only if the growth is real, raise BUDGETS in scripts/test-bundle-size.js deliberately.'
    );
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
