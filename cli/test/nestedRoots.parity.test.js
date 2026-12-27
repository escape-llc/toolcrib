import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';

// #1344: the flat layout (package.json, docs and git root all in one folder)
// must stage exactly the patches `main` staged before the nested-root work.
// The golden file was captured by running helpers/flatScenario.js against
// main's unmodified CLI (a source outside the new code), then committed.
vi.mock('../src/lib/release.js', () => ({
  fetchRelease: vi.fn(),
  fetchTestsRelease: vi.fn(),
}));
vi.mock('../src/lib/github.js', () => ({
  resolveVersion: vi.fn(),
  fetchLatestVersion: vi.fn(),
  fetchSecurityAdvisories: vi.fn(),
}));

import { fetchRelease } from '../src/lib/release.js';
import { resolveVersion } from '../src/lib/github.js';
import { initCommand } from '../src/commands/init.js';
import { mergeCommand } from '../src/commands/merge.js';
import { flatInitPatches, flatMergePatches } from './helpers/flatScenario.js';

const loadGolden = () => JSON.parse(fs.readFileSync(new URL('./fixtures/flat-parity.golden.json', import.meta.url), 'utf-8'));
const deps = { initCommand, mergeCommand, fetchRelease, resolveVersion };

describe('flat layout parity with main (#1344 pinned)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('init stages byte-identical patches to main (clause 3: empty prefix in the flat layout)', async () => {
    const golden = loadGolden().init;
    expect(Object.keys(golden).length, 'golden is not empty').toBeGreaterThan(5);
    expect(await flatInitPatches(deps)).toEqual(golden);
  });

  it('merge stages byte-identical patches to main', async () => {
    const golden = loadGolden().merge;
    expect(Object.keys(golden).length, 'golden is not empty').toBeGreaterThan(2);
    expect(await flatMergePatches(deps)).toEqual(golden);
  });

  it('init from a subfolder of the flat project stages the same patches as from its root (new law: same root from any cwd)', async () => {
    expect(await flatInitPatches(deps, 'src')).toEqual(loadGolden().init);
  });

  it('merge from a subfolder of the flat project stages the same patches as from its root (new law: same root from any cwd)', async () => {
    expect(await flatMergePatches(deps, 'src')).toEqual(loadGolden().merge);
  });
});
