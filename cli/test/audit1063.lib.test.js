import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createTwoFilesPatch } from 'diff';
import { FENCE_STYLES, extractFence, upsertFence, buildFence } from '../src/lib/fences.js';
import { applyPatchFallback } from '../src/lib/patchFallback.js';

// Law 3: replacement-pattern specials in block content are written literally.
const NASTY = 'a $& b $1 c $$ d $` e $\' f';

describe.each([
  ['markdown', FENCE_STYLES.markdown],
  ['hash', FENCE_STYLES.hash],
  ['js', FENCE_STYLES.js],
])('upsertFence (%s) writes content literally (audit #1063)', (_n, style) => {
  it('replacing an existing fence keeps $-sequences byte for byte', () => {
    const original = `before\n${buildFence(style, 'demo', '1.0.0', 'old')}\nafter`;
    const updated = upsertFence(style, original, 'demo', '2.0.0', NASTY);
    expect(extractFence(style, updated, 'demo').content).toBe(NASTY);
    expect(updated).toContain(NASTY);
  });

  it('appending a new fence keeps $-sequences byte for byte', () => {
    const updated = upsertFence(style, 'just text\n', 'demo', '2.0.0', NASTY);
    expect(extractFence(style, updated, 'demo').content).toBe(NASTY);
  });
});

// Law 4
describe('applyPatchFallback — missing target (audit #1063)', () => {
  let tmpDir;
  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-audit-fallback-'));
  });
  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns {success:false, error naming the file} instead of throwing when a modification patch targets a missing file', () => {
    const patch = createTwoFilesPatch('a/missing.txt', 'b/missing.txt', 'one\n', 'two\n', '(current)', '(proposed)');
    const patchPath = path.join(tmpDir, 'the.patch');
    fs.writeFileSync(patchPath, patch);

    let result;
    expect(() => {
      result = applyPatchFallback(patchPath, tmpDir);
    }).not.toThrow();
    expect(result.success).toBe(false);
    expect(typeof result.error).toBe('string');
    expect(result.error).toContain('missing.txt');
  });
});
