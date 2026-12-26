import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

// Issue #1357, contract 3: the repo runs one TypeScript. scripts/ no longer
// pins its own copy and no longer carries typescript-eslint (the only other
// reason for the pin). Reads the package files directly; `vitest run` always
// runs from the repo root.
function readPackage(rel) {
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8'));
}

const declared = (pkg, name) => pkg.dependencies?.[name] ?? pkg.devDependencies?.[name];
const bare = (range) => String(range).replace(/^[\^~=v]+/, '');

describe('one TypeScript version across root and scripts/', () => {
  const root = readPackage('package.json');
  const scripts = readPackage('scripts/package.json');

  it('declares typescript in both package files', () => {
    expect(declared(root, 'typescript')).toBeDefined();
    expect(declared(scripts, 'typescript')).toBeDefined();
  });

  it('scripts/ uses the same typescript version as the root', () => {
    expect(bare(declared(scripts, 'typescript'))).toBe(bare(declared(root, 'typescript')));
  });

  it('scripts/ is on TypeScript 7', () => {
    expect(bare(declared(scripts, 'typescript')).split('.')[0]).toBe('7');
  });

  it('scripts/ has no typescript-eslint dependency', () => {
    for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
      expect(Object.keys(scripts[field] ?? {}), field).not.toContain('typescript-eslint');
    }
  });
});
