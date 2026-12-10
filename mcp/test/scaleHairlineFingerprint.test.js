/**
 * Issue #1228, scope item 4: the MCP fingerprint must not change.
 *
 * Oracle: the issue's step-0b amendment, "Regenerate; the fingerprint must not change (no
 * new heading)". computeSchemaFingerprint hashes the sorted set of CORE.md's ##/### heading
 * texts (and the other structural facts named in AGENTS.md), so adding the hairline bullet
 * under the existing `### Sizing scale` must leave it exactly where it was. The value is the
 * one already committed in PARSER_MAP (the Sizing scale entry; see scaleDocsCompat.test.js),
 * copied here as the pre-change oracle. PARSER_MAP must not grow.
 */
import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeSchemaFingerprint } from '../src/lib/schemaFingerprint.js';
import { PARSER_MAP } from '../src/lib/compatibility.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const COMMITTED_FINGERPRINT = '10e71aa8e47c2c86cdd059f3cca19329c4d81aaf39c2e07fa76ee0178221ad7c';

describe('the schema fingerprint is unchanged by the hairline docs bullet', () => {
  it("equals the value committed before this change", () => {
    expect(computeSchemaFingerprint(REPO_ROOT)).toBe(COMMITTED_FINGERPRINT);
  });

  it('is the last PARSER_MAP key, and no new entry was added for this change (six keys)', () => {
    const keys = [...PARSER_MAP.keys()];
    expect(keys.at(-1)).toBe(COMMITTED_FINGERPRINT);
    expect(keys).toHaveLength(6);
  });
});
