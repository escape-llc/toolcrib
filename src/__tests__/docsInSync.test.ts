import { describe, it } from 'vitest';
import { execSync } from 'node:child_process';

/**
 * Catches manifest/CORE.md/index.ts drift locally, in the same `npm test`
 * run every other check goes through — not just at release time via
 * .github/workflows/release.yml. Each check is spawned as a real `node`
 * subprocess (not imported into Vitest's own module graph): the
 * generator scripts resolve their project root via
 * `import.meta.url`-based `URL` construction, which throws under
 * Vitest's Vite-based transform ("The URL must be of scheme file") but
 * works correctly under plain `node scripts/x.js` execution — the only
 * way these scripts are actually meant to run.
 */
/**
 * `expect(() => execSync(...)).not.toThrow()` reports only
 * `Error: Command failed: node scripts/x.js --check` — execSync's own
 * thrown error carries the actually useful part (the generator script's
 * real stdout/stderr: either a drift diff, or a crash) on `.stdout`/
 * `.stderr`, which that bare assertion never surfaces. In CI that means the
 * failure the person is staring at literally cannot tell them what
 * happened. Run the command outside the assertion, catch it, and rethrow
 * with that real output inlined plus the two concrete causes worth
 * checking first.
 */
const DRIFT_HINT =
  `  - Real drift: source changed but the generated file wasn't regenerated. Fix: rerun the same command ` +
  `with --write instead of --check, then commit the result.`;
const MISSING_SCRIPTS_DEPS_HINT =
  `  - scripts/node_modules isn't installed: the generators need the dependencies in scripts/package.json ` +
  `(see contributing/typescript-lint.md, "TypeScript"). ` +
  `Run \`npm install\` inside scripts/ before this test suite, not after.`;

function runDriftCheck(command: string): void {
  try {
    execSync(command, { stdio: 'pipe' });
  } catch (err: any) {
    const stdout = err.stdout ? err.stdout.toString().trim() : '';
    const stderr = err.stderr ? err.stderr.toString().trim() : '';
    const combined = `${stdout}\n${stderr}`;
    // Only show the hint that actually matches the captured output, not
    // both unconditionally every time -- the two failure modes have
    // distinct, reliable textual signatures (generate-manifest.js/
    // generate-docs.js's own "... drift detected in N file(s)" message;
    // ScriptTarget/createSourceFile/"Cannot read properties of undefined"
    // for the missing-scripts-deps break -- see contributing/typescript-lint.md's
    // TypeScript section), so there's no need to make a human read past an
    // irrelevant explanation to find the one that applies. Previously
    // always printed both regardless of which one the output actually
    // showed -- confirmed confusing in practice, not just in theory.
    const isMissingScriptsDeps = /ScriptTarget|createSourceFile|Cannot read propert(y|ies) of undefined/.test(combined);
    const isDrift = /drift detected/i.test(combined);
    const hint = isMissingScriptsDeps ? MISSING_SCRIPTS_DEPS_HINT : isDrift ? DRIFT_HINT : `${DRIFT_HINT}\n${MISSING_SCRIPTS_DEPS_HINT}`;
    throw new Error(
      `\`${command}\` exited with code ${err.status ?? 'unknown'}.\n` +
      (stdout ? `\n--- stdout ---\n${stdout}\n` : '') +
      (stderr ? `\n--- stderr ---\n${stderr}\n` : '') +
      `\n${hint}`
    );
  }
}

// Each test spawns a generator, which parses the whole toolkit through TypeScript 7's native parser process;
// under the full suite's parallel load that can pass the default 5 s.
describe('generated docs stay in sync with source', { timeout: 30_000 }, () => {
  it('component-manifest.json (and its ai-docs/manifest/ category split) has no drift', () => {
    runDriftCheck('node scripts/generate-manifest.js --check');
  });

  it('ai-docs/CORE.md and ai-docs/examples/ have no drift', () => {
    runDriftCheck('node scripts/generate-docs.js --check');
  });

  it('src/index.ts (the #toolcrib barrel) has no drift', () => {
    runDriftCheck('node scripts/generate-index.js --check');
  });

  it('demo/demoSources.generated.json (the Catalog\'s source snippets) has no drift from demo/App.tsx', () => {
    runDriftCheck('node scripts/generate-demo-sources.js --check');
  });

  it('the demo source snippets drop code comments but keep JSX text (#678)', () => {
    runDriftCheck('node scripts/demo-sources.check.mjs');
  });
});
