import path from 'node:path';
import { makeTree, readStagedPatches, removeTree } from './tree.js';
import { fakeRelease, baseReleaseFiles } from './fakeRelease.js';

/**
 * The flat-layout parity scenarios (#1344, "flat layout output is identical to
 * today's"). The golden file next to the tests was captured by running these
 * same scenarios against `main`'s CLI before any #1344 change, so the expected
 * patches come from outside the new code.
 */

export const FLAT_INIT_TREE = {
  'package.json': { name: 'flat', dependencies: { react: '^19.0.0' } },
  'src/main.ts': 'export {};\n',
};

export const FLAT_MERGE_TREE = {
  'package.json': { name: 'flat', dependencies: { react: '^19.0.0' }, imports: { '#toolcrib': './toolcrib/index.ts' } },
  'src/main.ts': 'export {};\n',
  'toolcrib/index.ts': 'export {};\n',
  'toolcrib/.toolcrib-lock.json': { version: '1.0.0' },
};

const MERGE_V1 = baseReleaseFiles();
const MERGE_V2 = baseReleaseFiles({ 'index.ts': 'export {};\nexport const x = 1;\n' });

/** Run `init` in a fresh flat project from `cwdRel`, return the staged patches. */
export async function flatInitPatches({ initCommand, fetchRelease, resolveVersion }, cwdRel = '') {
  resolveVersion.mockImplementation((v) => Promise.resolve(v === 'latest' ? '1.0.0' : v));
  fetchRelease.mockImplementation((v) => Promise.resolve(fakeRelease(v === 'latest' ? '1.0.0' : v, baseReleaseFiles())));
  const root = makeTree(FLAT_INIT_TREE, { git: true, prefix: 'toolcrib-flat-init-' });
  const original = process.cwd();
  try {
    process.chdir(path.join(root, ...cwdRel.split('/').filter(Boolean)));
    await initCommand({ version: 'latest', situation: 'new' });
    return readStagedPatches(root);
  } finally {
    process.chdir(original);
    removeTree(root);
  }
}

/** Run `merge` to 2.0.0 in a fresh flat installed project from `cwdRel`, return the staged patches. */
export async function flatMergePatches({ mergeCommand, fetchRelease }, cwdRel = '') {
  fetchRelease.mockImplementation((v) => Promise.resolve(v === '1.0.0' ? fakeRelease('1.0.0', MERGE_V1) : fakeRelease('2.0.0', MERGE_V2)));
  const root = makeTree(FLAT_MERGE_TREE, { git: true, prefix: 'toolcrib-flat-merge-' });
  const original = process.cwd();
  try {
    process.chdir(path.join(root, ...cwdRel.split('/').filter(Boolean)));
    await mergeCommand({ version: '2.0.0' });
    return readStagedPatches(root);
  } finally {
    process.chdir(original);
    removeTree(root);
  }
}
