/**
 * #1246 contract point 1 and 3: no read of a derived scale token carries a fallback.
 *
 * Oracle: the issue's "Revised contract after 0b" (owner ruling) and the arbiter rulings on
 * items 11 and 12: the scan covers nested and multi-line forms, and the allowlist is the
 * constant empty list. Nothing here is derived from the current source: the scanner is proven
 * by seeded in-memory counter-examples, then pointed at the real non-test `src/**`.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { stripComments } from './testUtils/cssCalc';

const SRC = path.resolve(__dirname, '..');

/** The four families. Any `var(--ai-<family>-<name>, ...)` is a fallbacked read. */
const FALLBACKED_READ = /var\(\s*--ai-(?:radius|padding|margin|shadow)-[A-Za-z0-9-]+\s*,/g;

/** Every fallbacked read in a piece of source (comments excluded), as the matched text. */
function scanSource(code: string): string[] {
  return stripComments(code).match(FALLBACKED_READ) ?? [];
}

function nonTestFiles(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === '__tests__' || e.name === 'node_modules') continue;
      nonTestFiles(p, out);
    } else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name)) {
      out.push(p);
    }
  }
  return out;
}

/** The allowlist is the constant empty list: adding an entry needs an owner ruling. */
const ALLOWLIST: readonly string[] = [];

describe('scanner self-tests (seeded counter-examples built in memory)', () => {
  it('catches a plain fallbacked read', () => {
    expect(scanSource(`const a = 'var(--ai-radius-md, 0.375rem)';`)).toHaveLength(1);
  });
  it('catches a nested read inside calc()', () => {
    expect(scanSource(`const a = 'calc(var(--ai-radius-md, 1rem) * 2)';`)).toHaveLength(1);
  });
  it('catches a multi-line form', () => {
    const code = `const a = \`var(\n    --ai-padding-lg\n    ,\n    1rem)\`;`;
    expect(scanSource(code)).toHaveLength(1);
  });
  it('catches a token in a template string, including one with a ${} hole elsewhere', () => {
    expect(scanSource('const a = `${x} var(--ai-shadow-sm, none) ${y}`;')).toHaveLength(1);
  });
  it('catches a default-parameter string', () => {
    expect(scanSource(`function f(radius: string = 'var(--ai-radius-lg, 0.5rem)') { return radius; }`)).toHaveLength(1);
  });
  it('catches every family, and counts occurrences', () => {
    const code = `['var(--ai-radius-sm, 1px)', 'var(--ai-padding-xs, 1px)', 'var(--ai-margin-gap, 1px)', 'var(--ai-shadow-lg, none)']`;
    expect(scanSource(code)).toHaveLength(4);
  });
  it('does NOT flag a bare read', () => {
    expect(scanSource(`const a = 'var(--ai-radius-md)'; const b = 'calc(var(--ai-padding-md) * 2)';`)).toEqual([]);
  });
  it('does NOT flag a non-family token with a fallback', () => {
    expect(scanSource(`const a = 'var(--ai-color-border, #ccc)'; const b = 'var(--ai-color-surface-container, #f3f4f6)';`)).toEqual([]);
  });
  it('does NOT flag a slice variable that merely shares a word', () => {
    expect(scanSource(`const a = 'var(--ai-drawer-width, 20rem)'; const b = 'var(--ai-tab-border-radius, 0.25rem)';`)).toEqual([]);
  });
  it('does NOT flag a comment-only occurrence', () => {
    expect(scanSource(`// var(--ai-radius-md, 0.375rem)\n/* var(--ai-radius-md, 1px) */\nconst a = 1;`)).toEqual([]);
  });
});

describe('the scan over the real non-test src/**', () => {
  const files = nonTestFiles(SRC);

  it('covers src/components and src/theme, and no test file', () => {
    const rels = files.map((f) => path.relative(SRC, f).replace(/\\/g, '/'));
    expect(rels.length).toBeGreaterThan(200);
    expect(rels).toContain('theme/connectedPopoverStyles.ts');
    expect(rels).toContain('theme/interactionStyles.ts');
    expect(rels).toContain('components/Badge/Badge.tsx');
    expect(rels.some((f) => /__tests__|\.test\./.test(f))).toBe(false);
  });

  it('the allowlist is the constant empty list', () => {
    expect(ALLOWLIST).toEqual([]);
  });

  it('holds: zero fallbacked reads of --ai-radius/padding/margin/shadow-*', () => {
    const found: string[] = [];
    for (const f of files) {
      const hits = scanSource(fs.readFileSync(f, 'utf8'));
      if (hits.length) found.push(`${path.relative(SRC, f).replace(/\\/g, '/')}: ${hits.length}`);
    }
    expect(found).toEqual([]);
  });
});
