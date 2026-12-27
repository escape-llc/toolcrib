import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './testUtils/ladderScan';

/**
 * Issue #1001: the managed block written into a consumer's AGENTS.md is a
 * small generated index (ai-docs/blocks/core.md), and the full CORE.md is
 * split into one topic file per `##` section (ai-docs/core/<slug>.md).
 *
 * Expected values come from the arbiter's ruling on the issue (budget under
 * 6KB; the slug list; the 11 section headings, hard-coded below as the oracle
 * because CORE.md itself is declared unchanged), never from generator output.
 * Reads files only; never shells out and never touches the working tree.
 */

const ROOT = REPO_ROOT;
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf-8').replace(/\r\n/g, '\n');

const BLOCK_BUDGET_BYTES = 6144;

// Oracle: the headings CORE.md has today; the ruling says they do not change.
const CORE_HEADINGS = [
  '## 1. Root Setup',
  '## 2. Recommended Complementary Packages',
  '## 3. Core Principles',
  '## 4. ⛔ Anti-Patterns — DO NOT Generate These',
  '## 5. Component Reference',
  '## 6. `layout="auto"` — Fill & Corner-Squaring',
  '## 7. Z-Index Scale',
  '## 8. CSS Variable Theme System (HSV-Derived)',
  '## 9. Theme Slices',
  '## 10. Per-Instance Overrides & Style Domains',
  '## 11. Event Bus — Complete Payload Reference',
];

// Oracle: slug list from the ruling, in section order.
const SLUGS = [
  'root-setup',
  'packages',
  'principles',
  'anti-patterns',
  'components',
  'layout-auto',
  'z-index',
  'theme-vars',
  'theme-slices',
  'overrides',
  'event-bus',
];

/** Split CORE.md into its `## ` sections (heading line through the line before the next). */
function coreSections(): string[] {
  const lines = read('ai-docs/CORE.md').split('\n');
  const sections: string[][] = [];
  for (const line of lines) {
    if (line.startsWith('## ')) sections.push([line]);
    else if (sections.length > 0) sections[sections.length - 1].push(line);
  }
  return sections.map((s) => s.join('\n'));
}

/** Drop a trailing horizontal-rule separator and surrounding whitespace so only real content is compared. */
const normalizeSection = (s: string) => s.replace(/\s*\n---\s*$/, '').trim();

const norm = (s: string) =>
  s
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** Anti-pattern rows from CORE.md section 4: the "Don't" (Avoid) cell of each table row. */
function antiPatternAvoids(): string[] {
  const section4 = coreSections()[3];
  return section4
    .split('\n')
    .filter((l) => l.startsWith('|'))
    .slice(2) // header + separator
    .map((l) => l.replace(/^\|\s*/, '').split(/\s\|\s/)[0].trim())
    .filter(Boolean);
}

describe('CORE.md heading set is unchanged (#1001 ruling 5)', () => {
  it('has exactly the 11 known ## headings, in order', () => {
    const headings = read('ai-docs/CORE.md')
      .split('\n')
      .filter((l) => l.startsWith('## '));
    expect(headings).toEqual(CORE_HEADINGS);
  });
});

describe('ai-docs/blocks (the managed-block sources)', () => {
  it('has core.md, new-app.md and refactor-app.md', () => {
    for (const f of ['core.md', 'new-app.md', 'refactor-app.md']) {
      expect(fs.existsSync(path.join(ROOT, 'ai-docs', 'blocks', f)), `ai-docs/blocks/${f}`).toBe(true);
    }
  });

  it('core.md is under the 6KB budget', () => {
    const bytes = Buffer.byteLength(read('ai-docs/blocks/core.md'), 'utf-8');
    expect(bytes).toBeLessThan(BLOCK_BUDGET_BYTES);
  });

  it.each([
    ['new-app.md', 'ai-docs/NEW_APP.md'],
    ['refactor-app.md', 'ai-docs/REFACTOR_APP.md'],
  ])('%s is a single short pointer line naming %s', (file, doc) => {
    const lines = read(`ai-docs/blocks/${file}`)
      .split('\n')
      .filter((l) => l.trim() !== '');
    expect(lines).toHaveLength(1);
    expect(lines[0].length).toBeLessThan(400);
    expect(lines[0]).toContain(doc);
  });
});

describe('ai-docs/blocks/core.md content', () => {
  it('states the #toolcrib import convention', () => {
    expect(read('ai-docs/blocks/core.md')).toContain('#toolcrib');
  });

  it('points at the topic files, the per-category manifest and toolcrib-mcp', () => {
    const core = read('ai-docs/blocks/core.md');
    expect(core).toContain('ai-docs/core/');
    expect(core).toContain('ai-docs/manifest/');
    expect(core).toContain('toolcrib-mcp');
  });

  it('links every topic file from its index', () => {
    const core = read('ai-docs/blocks/core.md');
    for (const slug of SLUGS) {
      expect(core, `index entry for core/${slug}.md`).toContain(`core/${slug}.md`);
    }
  });

  it('represents every CORE.md section 4 anti-pattern row', () => {
    const core = norm(read('ai-docs/blocks/core.md'));
    const avoids = antiPatternAvoids();
    expect(avoids.length).toBeGreaterThan(30); // 39 rows today; guards the row parser itself
    const missing = avoids.filter((avoid) => {
      // The first clause of the row's Avoid text...
      const firstClause = norm(avoid.split(/,| or |: /)[0]);
      if (core.includes(firstClause)) return false;
      // ...or, failing that, its first five words as a distinctive fragment.
      const fragment = norm(avoid).split(' ').slice(0, 5).join(' ');
      return !core.includes(fragment);
    });
    expect(missing).toEqual([]);
  });
});

describe('ai-docs/core topic files', () => {
  it('CORE.md has one section per slug (guards the oracle itself)', () => {
    expect(coreSections()).toHaveLength(SLUGS.length);
  });

  it.each(SLUGS.map((slug, i) => [slug, i] as const))('core/%s.md exists and equals CORE.md section %i', (slug, i) => {
    const file = path.join(ROOT, 'ai-docs', 'core', `${slug}.md`);
    expect(fs.existsSync(file), `ai-docs/core/${slug}.md`).toBe(true);
    const content = read(`ai-docs/core/${slug}.md`);
    expect(normalizeSection(content)).toBe(normalizeSection(coreSections()[i]));
  });
});
