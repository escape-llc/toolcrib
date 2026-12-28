import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import semver from 'semver';
import { resolveDependencyDecisions, buildProposedPackageJson } from '../src/lib/deps.js';
import { OXLINT_RANGE } from '../src/lib/lintConfig.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// ---------------------------------------------------------------------------
// Generated range grid (#1412): exact, caret, tilde, x-range, `>=`, and a few
// `||` pairs, over majors 0-3 and minors 0-3.
// ---------------------------------------------------------------------------
function buildRangeGrid() {
  const ranges = [];
  for (let major = 0; major <= 3; major++) {
    for (let minor = 0; minor <= 3; minor++) {
      ranges.push(`${major}.${minor}.0`);
      ranges.push(`^${major}.${minor}.0`);
      ranges.push(`~${major}.${minor}.0`);
      ranges.push(`${major}.${minor}.x`);
      ranges.push(`>=${major}.${minor}.0`);
    }
  }
  ranges.push('^0.1.0 || ^2.0.0', '^1.0.0 || ^3.0.0', '^1.2.0 || ^2.1.0', '~0.2.0 || >=3.1.0', '^0.0.0 || ^1.1.0', '^2.0.0 || ^3.0.0');
  return ranges;
}
const GRID = buildRangeGrid();

// ---------------------------------------------------------------------------
// Brute-force oracle, from the definition: enumerate concrete versions on a
// grid wide enough to separate every grid range (all range boundaries are at
// x.y.0 with x <= 4, so majors 0-5 / minors 0-5 / patches 0-2 reach past every
// boundary and include a point beyond each unbounded `>=`), then compare the
// sets each range admits. Uses `semver.satisfies` only, never `subset` or
// `intersects` (the functions under law).
// ---------------------------------------------------------------------------
const VERSIONS = [];
for (let major = 0; major <= 5; major++) {
  for (let minor = 0; minor <= 5; minor++) {
    for (let patch = 0; patch <= 2; patch++) VERSIONS.push(`${major}.${minor}.${patch}`);
  }
}

function admitted(range) {
  return VERSIONS.filter((v) => semver.satisfies(v, range));
}

/** @returns {'compatible'|'toRaise'|'conflicts'} */
function oracleBucket(userRange, requiredRange) {
  const userSet = admitted(userRange);
  const required = new Set(admitted(requiredRange));
  const inRequired = userSet.filter((v) => required.has(v));
  if (inRequired.length === 0) return 'conflicts';
  return inRequired.length === userSet.length ? 'compatible' : 'toRaise';
}

const names = (list) => list.map((e) => e.name).sort();

/** One resolve call per required range: every grid range as a user range, plus an undeclared and an unrecognized name. */
function resolveForRequired(requiredRange) {
  const dependencies = { bad: 'workspace:*' };
  const requiredDeps = { missing: requiredRange, bad: requiredRange };
  GRID.forEach((userRange, i) => {
    dependencies[`u${i}`] = userRange;
    requiredDeps[`u${i}`] = requiredRange;
  });
  return { userPkg: { dependencies }, requiredDeps, result: resolveDependencyDecisions({ dependencies }, requiredDeps) };
}

describe('deps.js buckets (LAWS.md X12)', () => {
  it('X12: each required name lands in the bucket the brute-force oracle says, and the four buckets partition the names', () => {
    const seen = { toAdd: 0, compatible: 0, toRaise: 0, conflicts: 0 };
    let conservative = 0;

    for (const requiredRange of GRID) {
      const { requiredDeps, result } = resolveForRequired(requiredRange);

      expect(names(result.toAdd)).toEqual(['missing']);
      expect(names(result.conflicts).filter((n) => n === 'bad')).toEqual(['bad']);
      const cliBucket = {};
      for (const bucket of Object.keys(seen)) for (const e of result[bucket]) cliBucket[e.name] = bucket;

      GRID.forEach((userRange, i) => {
        const oracle = oracleBucket(userRange, requiredRange);
        const cli = cliBucket[`u${i}`];
        const label = `${userRange} vs ${requiredRange}`;
        // (a) soundness: CLI compatible implies oracle compatible.
        if (cli === 'compatible') expect(oracle, `unsound: ${label}`).toBe('compatible');
        // (b) oracle toRaise implies CLI toRaise; conflicts agree exactly.
        if (oracle === 'toRaise') expect(cli, label).toBe('toRaise');
        expect(cli === 'conflicts', `conflicts disagree: ${label}`).toBe(oracle === 'conflicts');
        // (c) no loosening: oracle compatible but CLI toRaise only when both ranges admit the same versions.
        if (oracle === 'compatible' && cli === 'toRaise') {
          // Owner ruling (#1412): node-semver's subset() misjudges user ranges whose lower bound is
          // 0.0.0 (e.g. ^0.0.0 vs >=0.0.0 is raised to the looser range). That gap is accepted and
          // documented, so (c) is not asserted for them.
          if (semver.minVersion(userRange).version !== '0.0.0') {
            expect(admitted(userRange), `loosening: ${label}`).toEqual(admitted(requiredRange));
          }
          conservative++;
        }
        seen[cli]++;
      });
      seen.toAdd++; // the undeclared name
      seen.conflicts++; // the unrecognized name

      // Partition: every required name in exactly one bucket.
      const all = [...result.toAdd, ...result.compatible, ...result.toRaise, ...result.conflicts].map((e) => e.name).sort();
      expect(all).toEqual(Object.keys(requiredDeps).sort());
    }

    // Reported, not a pass condition: cases where subset() is conservative (same admitted set, still toRaise).
    console.info(`X12: ${conservative} conservative toRaise case(s) where the oracle says compatible (same admitted versions)`);
    // Guard against a vacuous pass: the grid reaches every bucket.
    for (const bucket of Object.keys(seen)) expect(seen[bucket], `no ${bucket} cases generated`).toBeGreaterThan(0);
  }, 60_000);

  it('X12: not symmetric - a narrow user range inside the required range is compatible, the reverse is toRaise', () => {
    const narrow = resolveDependencyDecisions({ dependencies: { pkg: '^1.24.0' } }, { pkg: '^1.23.0' });
    expect(narrow.compatible.map((e) => e.name)).toEqual(['pkg']);
    expect(narrow.toRaise).toEqual([]);

    const wide = resolveDependencyDecisions({ dependencies: { pkg: '^1.23.0' } }, { pkg: '^1.24.0' });
    expect(wide.compatible).toEqual([]);
    expect(wide.toRaise.map((e) => e.name)).toEqual(['pkg']);
  });
});

// ---------------------------------------------------------------------------
// X12b: buildProposedPackageJson is idempotent once applied. The required
// ranges are the ones actually published (built the way a release builds them)
// plus OXLINT_RANGE and the generated grid.
// ---------------------------------------------------------------------------
describe('buildProposedPackageJson idempotence (LAWS.md X12b)', () => {
  let publishedRanges = [];

  // Tracked sources only (the built dist-release/ and dist-tests/ are git-ignored and CI's cli job
  // never builds them). scripts/build-release.js publishes each scanned package's range from the root
  // package.json `dependencies` (react and react-dom overridden to ^19.0.0), so every root
  // `dependencies` range is a superset of the core peer ranges; scripts/build-tests-release.js
  // publishes the root range of each name in its exported TEST_PEER_DEP_NAMES.
  beforeAll(async () => {
    const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf-8'));
    const { TEST_PEER_DEP_NAMES } = await import(pathToFileURL(path.join(REPO_ROOT, 'scripts', 'build-tests-release.js')).href);
    const testRanges = TEST_PEER_DEP_NAMES.map((n) => rootPkg.dependencies?.[n] ?? rootPkg.devDependencies?.[n]);
    publishedRanges = [
      ...new Set([...Object.values(rootPkg.dependencies ?? {}), '^19.0.0', ...testRanges, OXLINT_RANGE].filter(Boolean)),
    ].filter((r) => semver.validRange(r) !== null);
  });

  /** The user ranges re-checked against each required range. */
  const USER_RANGES = [...GRID, '^1.0.0', '>=1.0.0', '^1.20.0', '^4.0.0', '^19.0.0', '>=18', '^0.9.0', '*'];

  function applyAndResolve(pkg, requiredDeps, depsField = 'dependencies') {
    const decisions = resolveDependencyDecisions(pkg, requiredDeps);
    const proposed = buildProposedPackageJson(pkg, decisions.toAdd, depsField, decisions.toRaise);
    return resolveDependencyDecisions(proposed, requiredDeps);
  }

  it('X12b: published peer ranges and OXLINT_RANGE are non-empty and valid', () => {
    expect(publishedRanges.length).toBeGreaterThan(1);
    for (const range of publishedRanges) expect(semver.validRange(range), range).not.toBeNull();
  });

  it('X12b: after applying toAdd and toRaise, re-resolving yields empty toAdd and toRaise (published + grid required ranges, one field)', () => {
    let raised = 0;
    for (const requiredRange of [...publishedRanges, ...GRID]) {
      const requiredDeps = { missing: requiredRange };
      const dependencies = {};
      USER_RANGES.forEach((userRange, i) => {
        dependencies[`u${i}`] = userRange;
        requiredDeps[`u${i}`] = requiredRange;
      });
      const pkg = { dependencies };
      raised += resolveDependencyDecisions(pkg, requiredDeps).toRaise.length;
      const again = applyAndResolve(pkg, requiredDeps);
      expect(again.toAdd, `toAdd for ${requiredRange}`).toEqual([]);
      expect(again.toRaise, `toRaise for ${requiredRange}`).toEqual([]);
    }
    expect(raised, 'vacuous: nothing was ever raised').toBeGreaterThan(0);
  }, 60_000);

  it('X12b: also holds when the name is declared in both fields and toAdd targets devDependencies', () => {
    let raised = 0;
    for (const requiredRange of [...publishedRanges, ...GRID]) {
      const requiredDeps = { missing: requiredRange };
      const dependencies = {};
      const devDependencies = {};
      USER_RANGES.forEach((userRange, i) => {
        // Pair each range with a differently shaped one in the other field.
        dependencies[`u${i}`] = userRange;
        devDependencies[`u${i}`] = USER_RANGES[(i * 7 + 3) % USER_RANGES.length];
        requiredDeps[`u${i}`] = requiredRange;
      });
      const pkg = { dependencies, devDependencies };
      raised += resolveDependencyDecisions(pkg, requiredDeps).toRaise.length;
      const again = applyAndResolve(pkg, requiredDeps, 'devDependencies');
      expect(again.toAdd, `toAdd for ${requiredRange}`).toEqual([]);
      expect(again.toRaise, `toRaise for ${requiredRange}`).toEqual([]);
    }
    expect(raised, 'vacuous: nothing was ever raised').toBeGreaterThan(0);
  }, 60_000);
});

// ---------------------------------------------------------------------------
// Examples (#1412 contract table, amendments R2 and R3)
// ---------------------------------------------------------------------------
describe('resolveDependencyDecisions - toRaise (#1412)', () => {
  it('founders-desk case: ^1.20.0 against a required ^1.23.0 is toRaise, not compatible', () => {
    const result = resolveDependencyDecisions(
      { dependencies: { 'react-aria-components': '^1.20.0' } },
      { 'react-aria-components': '^1.23.0' }
    );
    expect(result.toRaise).toEqual([{ name: 'react-aria-components', userRange: '^1.20.0', requiredRange: '^1.23.0' }]);
    expect(result.compatible).toEqual([]);
    expect(result.conflicts).toEqual([]);
    expect(result.toAdd).toEqual([]);
  });

  it('a subset range stays compatible and carries both ranges', () => {
    const result = resolveDependencyDecisions({ dependencies: { pkg: '^1.24.0' } }, { pkg: '^1.23.0' });
    expect(result.compatible).toEqual([{ name: 'pkg', userRange: '^1.24.0', requiredRange: '^1.23.0' }]);
    expect(result.toRaise).toEqual([]);
  });

  it('a non-intersecting range is still a conflict with a reason, not a toRaise', () => {
    const result = resolveDependencyDecisions({ dependencies: { pkg: '^3.0.0' } }, { pkg: '^4.0.0' });
    expect(result.toRaise).toEqual([]);
    expect(result.conflicts).toHaveLength(1);
    expect(typeof result.conflicts[0].reason).toBe('string');
  });

  it('devDependencies wins over dependencies for the bucket choice', () => {
    const result = resolveDependencyDecisions(
      { dependencies: { pkg: '^1.24.0' }, devDependencies: { pkg: '^1.20.0' } },
      { pkg: '^1.23.0' }
    );
    expect(result.toRaise.map((e) => e.name)).toEqual(['pkg']);
    expect(result.toRaise[0].userRange).toBe('^1.20.0');
  });
});

describe('buildProposedPackageJson - toRaise (#1412)', () => {
  const RAISE = (name, userRange, requiredRange) => ({ name, userRange, requiredRange });

  it('rewrites a raised dependency to the required range verbatim and leaves other entries alone', () => {
    const pkg = { name: 'app', dependencies: { 'react-aria-components': '^1.20.0', react: '^19.0.0' } };
    const proposed = buildProposedPackageJson(pkg, [], 'dependencies', [RAISE('react-aria-components', '^1.20.0', '^1.23.0')]);
    expect(proposed.dependencies).toEqual({ 'react-aria-components': '^1.23.0', react: '^19.0.0' });
    expect(proposed.name).toBe('app');
  });

  it('writes into devDependencies when that is where the name is declared, without creating dependencies', () => {
    const pkg = { name: 'app', devDependencies: { typescript: '>=4.0.0' } };
    const proposed = buildProposedPackageJson(pkg, [], 'dependencies', [RAISE('typescript', '>=4.0.0', '^5.0.0')]);
    expect(proposed.devDependencies).toEqual({ typescript: '^5.0.0' });
    expect(proposed.dependencies).toBeUndefined();
  });

  it('a raise in dependencies only, with empty toAdd, creates no devDependencies key', () => {
    const pkg = { name: 'app', dependencies: { pkg: '^1.20.0' } };
    const proposed = buildProposedPackageJson(pkg, [], 'devDependencies', [RAISE('pkg', '^1.20.0', '^1.23.0')]);
    expect(proposed.dependencies).toEqual({ pkg: '^1.23.0' });
    expect('devDependencies' in proposed).toBe(false);
  });

  it('R9: a field whose own range does not intersect the required range is left untouched', () => {
    const pkg = { dependencies: { pkg: '^3.0.0' }, devDependencies: { pkg: '^1.20.0' } };
    const decisions = resolveDependencyDecisions(pkg, { pkg: '^1.23.0' });
    expect(decisions.toRaise.map((e) => e.name)).toEqual(['pkg']); // devDependencies wins the lookup
    const proposed = buildProposedPackageJson(pkg, decisions.toAdd, 'dependencies', decisions.toRaise);
    expect(proposed.devDependencies).toEqual({ pkg: '^1.23.0' });
    expect(proposed.dependencies).toEqual({ pkg: '^3.0.0' });
  });

  it('R2: with both fields declaring the name, only the field whose own range is not a subset is rewritten', () => {
    // devDependencies (^1.20.0) wins the lookup and is not a subset; dependencies (^1.24.0) already is.
    const pkg = { dependencies: { pkg: '^1.24.0' }, devDependencies: { pkg: '^1.20.0' } };
    const decisions = resolveDependencyDecisions(pkg, { pkg: '^1.23.0' });
    expect(decisions.toRaise).toHaveLength(1);
    const proposed = buildProposedPackageJson(pkg, decisions.toAdd, 'dependencies', decisions.toRaise);
    expect(proposed.dependencies).toEqual({ pkg: '^1.24.0' }); // a stricter range is never loosened
    expect(proposed.devDependencies).toEqual({ pkg: '^1.23.0' });
  });

  it('R2: the mirror case rewrites dependencies and leaves a subset devDependencies entry alone', () => {
    const pkg = { dependencies: { pkg: '^1.20.0' }, devDependencies: { pkg: '^1.24.0' } };
    const proposed = buildProposedPackageJson(pkg, [], 'dependencies', [RAISE('pkg', '^1.24.0', '^1.23.0')]);
    expect(proposed.dependencies).toEqual({ pkg: '^1.23.0' });
    expect(proposed.devDependencies).toEqual({ pkg: '^1.24.0' });
  });

  it('R2: both fields non-subset are both rewritten', () => {
    const pkg = { dependencies: { pkg: '^1.20.0' }, devDependencies: { pkg: '>=1.21.0' } };
    const proposed = buildProposedPackageJson(pkg, [], 'dependencies', [RAISE('pkg', '>=1.21.0', '^1.23.0')]);
    expect(proposed.dependencies).toEqual({ pkg: '^1.23.0' });
    expect(proposed.devDependencies).toEqual({ pkg: '^1.23.0' });
  });

  it('R3: depsField places toAdd entries only; a toRaise entry goes to the field that declares it', () => {
    const pkg = { dependencies: { 'react-aria-components': '^1.20.0' } };
    const proposed = buildProposedPackageJson(
      pkg,
      [{ name: 'vitest', range: '^4.0.0' }],
      'devDependencies',
      [RAISE('react-aria-components', '^1.20.0', '^1.23.0')]
    );
    expect(proposed.devDependencies).toEqual({ vitest: '^4.0.0' });
    expect(proposed.dependencies).toEqual({ 'react-aria-components': '^1.23.0' });
  });

  it('does not mutate its input when raising', () => {
    const pkg = { dependencies: { pkg: '^1.20.0' }, devDependencies: { pkg: '>=1.0.0' } };
    const before = structuredClone(pkg);
    buildProposedPackageJson(pkg, [{ name: 'zod', range: '^4.0.0' }], 'dependencies', [RAISE('pkg', '^1.20.0', '^1.23.0')]);
    expect(pkg).toEqual(before);
  });

  it('toRaise defaults to empty: existing two- and three-argument calls behave as before', () => {
    const pkg = { dependencies: { react: '^19.0.0' } };
    expect(buildProposedPackageJson(pkg, [{ name: 'zod', range: '^4.0.0' }]).dependencies).toEqual({ react: '^19.0.0', zod: '^4.0.0' });
  });
});
