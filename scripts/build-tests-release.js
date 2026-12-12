#!/usr/bin/env node
/**
 * Builds the OPTIONAL test-suite release artifact from src/__tests__/,
 * which in this repo is a single flat directory (not colocated per
 * component) covering the whole vendored toolkit surface (components,
 * theme, eventBus, observer). Not literally every file, though: a handful
 * of meta-tests in that same directory exercise this repo's own
 * `scripts/*.js` build tooling, which is never vendored -- see
 * isVendorableTestFile below for why those are excluded and how.
 *
 * No runner-insulation shim exists yet in this repo — the tests import
 * `vitest` and `@testing-library/react` directly. That's fine as-is;
 * this script doesn't require or fabricate a shim, it just packages what
 * actually exists. (A shim was discussed as a future option to insulate
 * against Jest/Vitest API differences — add src/test-utils.ts later and
 * this script can be extended to include it.)
 *
 * peerDependencies here are pulled from devDependencies via an explicit
 * list, since devDependencies also contains build tooling (typescript,
 * vite, @vitejs/plugin-react) that has nothing to do with running tests
 * and must not leak into what a consumer installs for the test artifact.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// True only when this file is run directly (`node scripts/build-tests-release.js`),
// not when imported as a module (build-tests-release.test.js imports
// listFilesRecursive directly to test it in isolation) -- comparing two
// native filesystem paths via fileURLToPath(), not a naive
// `file://${process.argv[1]}` string concatenation, which can mismatch on
// Windows (backslash paths, URL-encoding of special characters) even when
// both sides genuinely refer to the same file.
const isMainModule = process.argv[1] === fileURLToPath(import.meta.url);

// Hand-maintained, not scanned from source -- confirmed for real to
// under-enumerate the same way AGENTS.md's own "a hand-authored file
// checklist... under-enumerates, reliably" entry describes: found via a
// real `toolcrib init --with-tests` provisioning run against a fresh
// v0.15.0 release (not caught by anything in this repo's own CI, which
// checks that peer deps *land in devDependencies* but never actually runs
// `npm test` against the vendored output). setup.ts's own `vitest-axe`
// import broke every one of the 106 vendored test files at once (it's the
// shared setupFiles entry point); fast-check's, just the 2 property-test
// files that import it directly. scripts/build-tests-release.test.js's
// own "every real import in src/__tests__/ is covered" test now catches a
// future instance of this mechanically, the same way that test's sibling
// already does for the forward-slash path bug (issue #435).
export const TEST_PEER_DEP_NAMES = [
  'vitest',
  '@testing-library/react',
  '@testing-library/jest-dom',
  '@testing-library/user-event',
  '@testing-library/dom',
  'jsdom',
  'vitest-axe',
  'fast-check',
  // safeProps.viteSsr.test.ts loads the toolkit through Vite's module runner.
  'vite',
];

function loadRootPackageJson(root) {
  return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8'));
}

function buildPeerDependencies(rootPkg) {
  const peerDependencies = {};
  const missing = [];
  for (const name of TEST_PEER_DEP_NAMES) {
    const range = rootPkg.dependencies?.[name] ?? rootPkg.devDependencies?.[name];
    if (!range) {
      missing.push(name);
      continue;
    }
    peerDependencies[name] = range;
  }
  if (missing.length > 0) {
    throw new Error(
      `TEST_PEER_DEP_NAMES lists packages not found in package.json: ${missing.join(', ')}`
    );
  }
  return peerDependencies;
}

// Exported (not just used internally by main() below) so a regression test
// can exercise it directly against a real, if small, on-disk fixture tree --
// see build-tests-release.test.js's own forward-slash assertion for the
// bug this fixes (issue #435).
export function listFilesRecursive(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  let results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(listFilesRecursive(full, base));
    } else {
      // Forward-slash unconditionally, regardless of platform -- confirmed
      // real, not hypothetical, by a Gemini codebase audit (issue #435):
      // path.relative() returns backslash-separated paths on Windows, and
      // main()'s own `testFiles.map((f) => \`__tests__/${f}\`)` below
      // writes these relative paths straight into toolcrib-tests.config.json's
      // `files.tests` array with no normalization step of its own. A
      // consumer resolving that array on Linux/Mac would treat a stray
      // backslash as a literal filename character, not a path separator --
      // the exact same class of bug AGENTS.md's "Distribution & path
      // handling" section already documents at length for the CLI's own
      // patch-header paths (see joinPatchPath in cli/src/lib/patches.js).
      results.push(path.relative(base, full).split(path.sep).join('/'));
    }
  }
  return results.sort();
}

// src/__tests__/ is a single flat directory covering the whole vendored
// toolkit surface (components, theme, eventBus, observer) *and*, mixed in
// alongside it, a handful of meta-tests that exercise this repo's own
// `scripts/*.js` build tooling (buildEngine.test.ts, docsInSync.test.ts,
// securityAdvisories.test.ts) -- `scripts/` is never vendored to a
// consumer (not in SHIPPED_PATH_PREFIXES/VENDOR_DIRS), so these three
// fail outright the moment anyone actually runs a fresh `--with-tests`
// install: `Cannot find module '...\scripts\build-engine.js'`,
// `Failed to resolve import '../../scripts/lib/securityAdvisories.js'`.
// Found for real running a v0.14.0->v0.15.0 provisioning test before the
// v0.15.0 release -- this script's own header comment already says
// "shipped wholesale rather than pattern-matched by filename" as a
// deliberate simplification; this is the concrete case that simplification
// got wrong. Vendored tests must be confined to the vendored toolkit
// surface only, never this repo's own internal tooling.
//
// Matched against the two real shapes the 3 known offenders actually use
// (a relative import escaping src/__tests__/ into scripts/, or a
// `node scripts/x.js` shell-out) rather than a bare `scripts/` substring --
// caught in review (Gemini, PR #492): a bare substring would also exclude
// a legitimate future component test that merely *mentions* "scripts/" in
// a comment or string literal, and wouldn't match a Windows-backslash
// shell-out (`node scripts\\x.js`), which the trailing `/[\\/]` in both
// patterns below now does. Verified against every real file under
// src/__tests__/, not assumed: matches exactly the 3 known offenders and
// nothing else.
const REPO_INTERNAL_TOOLING_PATTERNS = [
  /\.\.\/\.\.\/scripts[\\/]/, // a relative import out of src/__tests__/ into scripts/
  /\bnode\s+scripts[\\/]/, // a `node scripts/x.js` (or `node scripts\x.js`) shell-out
  // The demo isn't vendored either: formControlContract.test.tsx renders the
  // Catalog's state examples from demo/stateExamples.tsx.
  /\.\.\/\.\.\/demo[\\/]/,
];

export function isVendorableTestFile(content) {
  // Stripped of `//` line comments first -- caught in the same review: the
  // unstripped source would treat a *commented-out* reference (left in for
  // reference, never executed) the same as a real one. A crude strip (not
  // comment-parser-accurate -- doesn't special-case `//` inside a string
  // literal) is good enough here: this only ever needs to answer "does a
  // REAL, live reference exist," and a false "yes" is the safe failure
  // direction (wrongly excludes a file that didn't need it), never a
  // silent under-exclusion.
  const withoutLineComments = content.replace(/\/\/.*$/gm, '');
  return !REPO_INTERNAL_TOOLING_PATTERNS.some((pattern) => pattern.test(withoutLineComments));
}

function copyPreservingStructure(relPaths, srcBase, destBase) {
  for (const relPath of relPaths) {
    const destPath = path.join(destBase, relPath);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.copyFileSync(path.join(srcBase, relPath), destPath);
  }
}

function main() {
  // Computed here, not at module top-level -- a plain `import` of this
  // file (build-tests-release.test.js imports listFilesRecursive directly)
  // must never evaluate `new URL('..', import.meta.url)` eagerly: under
  // Vitest's Vite-based transform this throws "The URL must be of scheme
  // file" outright, the same documented cross-tool quirk extract.test.js/
  // buildGraph.test.js/toon.test.js already work around for their own
  // ROOT constants. Deferring into main() (only reached on a real
  // `node scripts/build-tests-release.js` invocation, guarded by
  // isMainModule below) sidesteps it structurally instead of adding a
  // workaround to the test file.
  const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const src = path.join(root, 'src');
  const dist = path.join(root, 'dist-tests');
  const testsDir = path.join(src, '__tests__');

  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(dist, { recursive: true });

  const rootPkg = loadRootPackageJson(root);
  const peerDependencies = buildPeerDependencies(rootPkg);

  const testFiles = listFilesRecursive(testsDir).filter((relPath) =>
    isVendorableTestFile(fs.readFileSync(path.join(testsDir, relPath), 'utf-8'))
  );
  if (testFiles.length === 0) {
    throw new Error('No files found under src/__tests__ — nothing to package.');
  }

  copyPreservingStructure(testFiles, testsDir, path.join(dist, '__tests__'));

  const config = {
    version: rootPkg.version,
    requiresToolkitVersion: rootPkg.version, // built from the same package.json read, so always in lockstep
    generatedAt: new Date().toISOString(),
    peerDependencies,
    files: {
      tests: testFiles.map((f) => `__tests__/${f}`),
    },
  };

  fs.writeFileSync(path.join(dist, 'toolcrib-tests.config.json'), JSON.stringify(config, null, 2) + '\n');

  console.log(`Built test-suite release v${rootPkg.version}: ${testFiles.length} test file(s)`);
  console.log(`  requiresToolkitVersion: ${config.requiresToolkitVersion}`);
  console.log(`  peerDependencies: ${Object.keys(peerDependencies).join(', ')}`);
}

if (isMainModule) main();
