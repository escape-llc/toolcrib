import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCompatibility, PARSER_MAP } from '../src/lib/compatibility.js';

// Issue #1178 ruling 4: adding ai-docs/AUDIT_APP.md and a pointer line in
// CORE.md must not change the schema fingerprint, so the real repo's
// ai-docs is still a recognized shape (no compatibilityWarning) and
// PARSER_MAP needs no new entry.
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('repo ai-docs fingerprint (#1178)', () => {
  it('is already in PARSER_MAP, so no compatibility warning', () => {
    const result = checkCompatibility(REPO_ROOT, PARSER_MAP);
    expect(result.warning).toBe(null);
    expect(PARSER_MAP.has(result.fingerprint)).toBe(true);
  });
});
