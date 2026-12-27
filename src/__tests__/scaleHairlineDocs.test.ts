/**
 * Issue #1228, scope item 4: docs. One added bullet under the existing `### Sizing scale`
 * (no new heading): a hairline is the implementation-defined width, not a step, and is not
 * on the scale; it must not be called "the smallest step".
 *
 * Oracle: the issue's step-0b amendments, "Docs: one added bullet under the existing
 * `### Sizing scale` (no new heading): a hairline is the implementation-defined width, not a
 * step, and is not on the scale ... the docs must not call a hairline 'the smallest step'",
 * and the owner ruling "A hairline is an implementation-defined width, not a size". The
 * heading counts are the counts of the committed files before this change (25 in the
 * generated CORE.md, 21 in its template): a new `##`/`###` heading would change the MCP
 * schema fingerprint (see mcp/test/scaleHairlineFingerprint.test.js).
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './testUtils/ladderScan';

const ROOT = REPO_ROOT;
const read = (...p: string[]) => fs.readFileSync(path.join(ROOT, ...p), 'utf8').replace(/\r\n/g, '\n');

function subsection(md: string, title: string): string | null {
  const lines = md.split('\n');
  const start = lines.findIndex((l) => l === `### ${title}`);
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^#{2,3}\s/.test(lines[i])) { end = i; break; }
  }
  return lines.slice(start + 1, end).join('\n');
}

describe.each([
  ['the generated ai-docs/CORE.md', () => read('ai-docs', 'CORE.md'), 25],
  ['the template ai-docs/templates/CORE.md.hbs', () => read('ai-docs', 'templates', 'CORE.md.hbs'), 21],
])('%s', (_name, load, headingCount) => {
  const md = load();
  const body = subsection(md, 'Sizing scale');

  it('still has exactly one `### Sizing scale` heading and no new `##`/`###` heading anywhere', () => {
    expect(md.split('\n').filter((l) => l === '### Sizing scale')).toHaveLength(1);
    expect(md.split('\n').filter((l) => /^#{2,3} /.test(l))).toHaveLength(headingCount);
  });

  it('the Sizing scale section says what a hairline is: the implementation-defined width', () => {
    expect(body).not.toBeNull();
    expect(body).toMatch(/hairline/i);
    expect(body).toMatch(/implementation-defined/i);
  });

  it('says a hairline is not a step and is not on the scale', () => {
    expect(body).toMatch(/not a step/i);
    expect(body).toMatch(/not on the scale/i);
  });

  it('does NOT call a hairline the smallest (or any) step', () => {
    expect(body).not.toMatch(/smallest step/i);
    expect(body).not.toMatch(/smallest size|thinnest step|first step|step zero/i);
    // every sentence that names the hairline must not also call it a step in the affirmative
    for (const line of body!.split('\n').filter((l) => /hairline/i.test(l))) {
      expect(line, line).not.toMatch(/\b(?:is|as) (?:a|the) (?:\w+ )?step\b(?!.*\bnot\b)/i);
    }
  });

  it('keeps the ladders and `none` text it already had (the bullet is an addition)', () => {
    expect(body).toContain('`Size5` is the five-step ladder: `xs`, `sm`, `md`, `lg`, `xl`.');
    expect(body).toContain('`Size3` is the three-step ladder: `sm`, `md`, `lg`.');
    expect(body).toContain('`none` is a real zero, not a step.');
    expect(body).toContain('`md` is the identity step');
    expect(body).toContain('`--ai-scale` is the single global multiplier.');
  });

  it('the section is not cut short by a heading inside the new bullet', () => {
    expect(body!.split('\n').some((l) => /^#{1,6}\s/.test(l))).toBe(false);
    expect(body).toContain('toolcrib/theme/scale.ts');
  });
});
