import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import semver from 'semver';
import { loadTestSource } from '../src/lib/testSource.js';
import { buildFakeProject, cleanupFakeProject } from './fixtures.js';

describe('loadTestSource', () => {
  let projectRoot;

  afterEach(() => cleanupFakeProject(projectRoot));

  it('reports not installed when the vendored install never opted into --with-tests', () => {
    const built = buildFakeProject();
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);
    expect(testSource.isInstalled).toBe(false);
    expect(testSource.listTestSource()).toEqual([]);
  });

  it('lists every vendored test file, including nested ones, with an inferred component name where applicable', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);
    expect(testSource.isInstalled).toBe(true);
    expect(testSource.listTestSource()).toEqual(
      expect.arrayContaining([
        { path: 'Button.test.tsx', componentName: 'Button' },
        { path: 'testUtils/axe.ts', componentName: null },
      ])
    );
  });

  it('returns one test file\'s full content by its relative path, or null if unknown', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);
    expect(testSource.getTestSource('Button.test.tsx')).toContain("import { Button } from '#toolcrib'");
    expect(testSource.getTestSource('nonexistent.test.tsx')).toBe(null);
  });

  it('returns the declared peerDependencies from .toolcrib-tests-config.json', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);
    expect(testSource.getPeerDependencies()).toEqual({ vitest: '^4.0.0', '@testing-library/react': '^16.0.0' });
  });

  it('returns null peerDependencies when the config file is missing (not installed)', () => {
    const built = buildFakeProject();
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);
    expect(testSource.getPeerDependencies()).toBe(null);
  });
});

describe('loadTestSource — computeDevDependenciesPatch', () => {
  let projectRoot;

  afterEach(() => cleanupFakeProject(projectRoot));

  it('computes a real patch proposing the missing peer deps under devDependencies', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);

    const packageJsonContent = JSON.stringify({ name: 'my-app', dependencies: { react: '^19.0.0' } }, null, 2) + '\n';
    const patch = testSource.computeDevDependenciesPatch(packageJsonContent);

    expect(patch).toContain('+  "devDependencies"');
    expect(patch).toContain('+    "vitest": "^4.0.0"');
    expect(patch).toContain('+    "@testing-library/react": "^16.0.0"');
    // Never applied by this function itself -- just the diff text.
    expect(JSON.parse(packageJsonContent).devDependencies).toBeUndefined();
  });

  it('leaves an already-declared dependency alone rather than overwriting its version', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);

    const packageJsonContent =
      JSON.stringify({ name: 'my-app', devDependencies: { vitest: '^3.0.0' } }, null, 2) + '\n';
    const patch = testSource.computeDevDependenciesPatch(packageJsonContent);

    // vitest is already declared (even at a different version) -- only the
    // genuinely missing dependency is proposed.
    expect(patch).not.toContain('"vitest": "^4.0.0"');
    expect(patch).toContain('+    "@testing-library/react": "^16.0.0"');
  });

  it('returns null when every declared peer dependency is already present', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);

    const packageJsonContent =
      JSON.stringify(
        { name: 'my-app', devDependencies: { vitest: '^3.0.0', '@testing-library/react': '^15.0.0' } },
        null,
        2
      ) + '\n';
    expect(testSource.computeDevDependenciesPatch(packageJsonContent)).toBe(null);
  });

  it('returns null when there is no test suite installed at all', () => {
    const built = buildFakeProject();
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);
    expect(testSource.computeDevDependenciesPatch('{}')).toBe(null);
  });

  it('throws (issue #1200 ruling 3) rather than returning null on malformed package.json content', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);
    expect(() => testSource.computeDevDependenciesPatch('not json')).toThrow(/^package\.json is not valid JSON:/);
  });
});

describe('loadTestSource — computeDevDependenciesPatch raises overlapping ranges (#1412 A1)', () => {
  let projectRoot;

  afterEach(() => cleanupFakeProject(projectRoot));

  const pkgText = (pkg) => JSON.stringify(pkg, null, 2) + '\n';

  it('raises a declared devDependency whose range intersects but is not a subset of the peer range', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);

    const input = pkgText({ name: 'my-app', devDependencies: { vitest: '>=3.0.0', '@testing-library/react': '^16.2.0' } });
    const patch = testSource.computeDevDependenciesPatch(input);

    expect(patch).toContain('+    "vitest": "^4.0.0"');
    expect(patch).toContain('-    "vitest": ">=3.0.0"');
    // Already a subset: not touched.
    expect(patch).not.toContain('"@testing-library/react": "^16.0.0"');
    expect(JSON.parse(input).devDependencies.vitest).toBe('>=3.0.0'); // input text never applied
  });

  it('a raise alone is enough for a non-null patch (nothing missing to add)', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);

    const input = pkgText({ devDependencies: { vitest: '>=3.0.0', '@testing-library/react': '^16.2.0' } });
    expect(testSource.computeDevDependenciesPatch(input)).not.toBe(null);
  });

  it('returns null when every peer is declared as a subset of its peer range (nothing to add or raise)', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);

    const input = pkgText({ devDependencies: { vitest: '^4.1.0', '@testing-library/react': '^16.2.0' } });
    expect(testSource.computeDevDependenciesPatch(input)).toBe(null);
  });

  it('leaves a non-intersecting range untouched even while adding a missing peer', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);

    const input = pkgText({ devDependencies: { vitest: '^3.0.0' } });
    const patch = testSource.computeDevDependenciesPatch(input);
    expect(patch).toContain('+    "@testing-library/react": "^16.0.0"');
    expect(patch).not.toContain('"vitest": "^4.0.0"');
  });

  it('raises a peer declared only in dependencies without creating a devDependencies key', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);

    // No missing peers, no devDependencies key at all.
    const input = pkgText({ name: 'my-app', dependencies: { vitest: '>=3.0.0', '@testing-library/react': '^16.2.0' } });
    const patch = testSource.computeDevDependenciesPatch(input);
    expect(patch).not.toBe(null);
    expect(patch).toContain('+    "vitest": "^4.0.0"');
    expect(patch).not.toContain('devDependencies');
  });

  it('R2: a stricter subset range in dependencies is never rewritten, only the devDependencies entry is', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);

    const input = pkgText({
      dependencies: { vitest: '^4.1.0' },
      devDependencies: { vitest: '>=3.0.0', '@testing-library/react': '^16.2.0' },
    });
    const patch = testSource.computeDevDependenciesPatch(input);
    const lines = patch.split('\n');
    expect(lines.filter((l) => l.startsWith('+    "vitest": "^4.0.0"'))).toHaveLength(1); // devDependencies only
    expect(lines.filter((l) => l.startsWith('-    "vitest": ">=3.0.0"'))).toHaveLength(1);
    expect(lines.some((l) => l.startsWith('-') && l.includes('"^4.1.0"'))).toBe(false); // dependencies line untouched
  });

  it('R9: a dependencies entry that does not intersect the peer range is left untouched while devDependencies is raised', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);

    const input = pkgText({
      dependencies: { vitest: '^3.0.0' },
      devDependencies: { vitest: '>=3.0.0', '@testing-library/react': '^16.2.0' },
    });
    const patch = testSource.computeDevDependenciesPatch(input);
    const lines = patch.split('\n');
    expect(lines.filter((l) => l.startsWith('+    "vitest": "^4.0.0"'))).toHaveLength(1);
    expect(lines.some((l) => l.startsWith('-') && l.includes('"^3.0.0"'))).toBe(false);
  });

  it('R2: the devDependencies entry is rewritten and a stricter dependencies entry is kept', () => {
    const built = buildFakeProject({ withTests: true });
    projectRoot = built.projectRoot;
    const testSource = loadTestSource(built.vendoredRoot);

    const input = pkgText({
      dependencies: { vitest: '^4.1.0' },
      devDependencies: { vitest: '>=3.0.0', '@testing-library/react': '^16.2.0' },
    });
    const patch = testSource.computeDevDependenciesPatch(input);
    expect(patch).toContain('+    "vitest": "^4.0.0"');
    expect(patch).not.toContain('+    "vitest": "^4.1.0"');
  });

  // LAWS.md X12 covers mcp too: bucket from a brute-force oracle over concrete versions.
  describe('X12: patch is non-null exactly when the oracle says toRaise (peer already declared)', () => {
    const RANGES = [];
    for (let major = 0; major <= 3; major++) {
      for (let minor = 0; minor <= 3; minor++) {
        RANGES.push(`${major}.${minor}.0`, `^${major}.${minor}.0`, `~${major}.${minor}.0`, `${major}.${minor}.x`, `>=${major}.${minor}.0`);
      }
    }
    RANGES.push('^0.1.0 || ^2.0.0', '^1.0.0 || ^3.0.0', '~0.2.0 || >=3.1.0');
    const REQUIRED = ['^1.2.0', '~2.1.0', '>=1.1.0', '^0.1.0 || ^2.0.0', '^3.0.0', '0.0.x'];

    const VERSIONS = [];
    for (let major = 0; major <= 5; major++)
      for (let minor = 0; minor <= 5; minor++) for (let patch = 0; patch <= 2; patch++) VERSIONS.push(`${major}.${minor}.${patch}`);
    const admitted = (range) => VERSIONS.filter((v) => semver.satisfies(v, range));
    const bucket = (user, required) => {
      const set = admitted(user);
      const both = set.filter((v) => semver.satisfies(v, required));
      if (both.length === 0) return 'conflicts';
      return both.length === set.length ? 'compatible' : 'toRaise';
    };

    it('raises exactly the toRaise cases, writes the required range, and returns null otherwise', () => {
      const seen = { compatible: 0, toRaise: 0, conflicts: 0 };
      const built = buildFakeProject({ withTests: true });
      projectRoot = built.projectRoot;
      const configPath = path.join(built.vendoredRoot, '.toolcrib-tests-config.json');

      for (const required of REQUIRED) {
        fs.writeFileSync(configPath, JSON.stringify({ version: '0.12.0', requiresToolkitVersion: '0.12.0', peerDependencies: { dep: required } }));
        const testSource = loadTestSource(built.vendoredRoot);
        for (const user of RANGES) {
          const expected = bucket(user, required);
          seen[expected]++;
          const patch = testSource.computeDevDependenciesPatch(pkgText({ devDependencies: { dep: user } }));
          const label = `${user} vs ${required}`;
          if (expected === 'toRaise') {
            expect(patch, label).toContain(`+    "dep": "${required}"`);
          } else if (expected === 'conflicts') {
            expect(patch, label).toBe(null);
          } else if (patch !== null) {
            // Oracle says compatible but a raise was proposed: allowed only when no loosening
            // (subset() is conservative), i.e. both ranges admit the same versions.
            expect(admitted(user), `loosening: ${label}`).toEqual(admitted(required));
            expect(patch, label).toContain(`+    "dep": "${required}"`);
          }
        }
      }
      for (const key of Object.keys(seen)) expect(seen[key], `no ${key} cases generated`).toBeGreaterThan(0);
    }, 60_000);
  });
});
