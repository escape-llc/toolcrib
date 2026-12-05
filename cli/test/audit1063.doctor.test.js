import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

vi.mock('../src/lib/release.js', () => ({
  fetchRelease: vi.fn(),
  fetchTestsRelease: vi.fn(),
}));
vi.mock('../src/lib/github.js', () => ({
  fetchLatestVersion: vi.fn(),
  fetchSecurityAdvisories: vi.fn(),
}));

import { checkImportsCompatibility } from '../src/commands/doctor.js';

// Law 6: tsconfig.json is JSONC (comments, trailing commas).
describe('checkImportsCompatibility with a JSONC tsconfig (audit #1063)', () => {
  let tmpDir;
  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-audit-doctor-'));
  });
  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const jsonc = (moduleResolution) =>
    `// top comment\n{\n  /* block comment */\n  "compilerOptions": {\n    "target": "es2022", // trailing comment\n    "moduleResolution": "${moduleResolution}",\n  },\n}\n`;

  it('does not crash and judges an incompatible value on its real content', () => {
    fs.writeFileSync(path.join(tmpDir, 'tsconfig.json'), jsonc('node'));
    expect(checkImportsCompatibility(tmpDir)).toBe('node');
  });

  it('returns null for a compatible value', () => {
    fs.writeFileSync(path.join(tmpDir, 'tsconfig.json'), jsonc('bundler'));
    expect(checkImportsCompatibility(tmpDir)).toBeNull();
  });
});
