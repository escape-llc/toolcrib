/** Matches the real shape returned by lib/release.js's fetchRelease. */
export function fakeRelease(version, files, peerDependencies = {}) {
  return {
    version,
    config: { peerDependencies },
    readFile: (relPath) => {
      if (files[relPath] === undefined) throw new Error(`no such file in fake release: ${relPath}`);
      return files[relPath];
    },
    allFiles: () => Object.keys(files).filter((f) => f !== 'toolcrib.config.json'),
    cleanup: async () => {},
  };
}

export const CORE_BLOCK = 'Core block for using toolcrib.\n';

/** The smallest release file set `init` accepts: an index.ts plus the three managed blocks. */
export function baseReleaseFiles(overrides = {}) {
  return {
    'index.ts': 'export {};\n',
    'ai-docs/CORE.md': 'Core rules for using toolcrib.',
    'ai-docs/NEW_APP.md': 'New app guide.',
    'ai-docs/REFACTOR_APP.md': 'Refactor guide.',
    'ai-docs/blocks/core.md': CORE_BLOCK,
    'ai-docs/blocks/new-app.md': 'New app block.\n',
    'ai-docs/blocks/refactor-app.md': 'Refactor block.\n',
    ...overrides,
  };
}
