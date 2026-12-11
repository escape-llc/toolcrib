import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

// Every .claude/skills/*-review skill must be named in RELEASING.md, so the
// pre-tag audit list and the skills directory cannot drift apart (#1169:
// treeshaking-review was missing from the list until #1164). Anchored on
// process.cwd() like buildGraph.test.js; `vitest run` runs from the repo root.
const root = process.cwd();
const skillsDir = path.resolve(root, '.claude', 'skills');
const releasing = fs.readFileSync(path.resolve(root, 'contributing', 'RELEASING.md'), 'utf-8');

const reviewSkills = fs
  .readdirSync(skillsDir, { withFileTypes: true })
  .filter((e) => e.isDirectory() && e.name.endsWith('-review'))
  .map((e) => e.name);

describe('RELEASING.md names every review skill', () => {
  it('finds at least one review skill (guards against a wrong path)', () => {
    expect(reviewSkills.length).toBeGreaterThan(0);
  });

  it.each(reviewSkills)('%s is named in RELEASING.md', (name) => {
    expect(
      releasing.includes(name),
      `.claude/skills/${name} exists but RELEASING.md never names it; add it to the pre-tag audit step`,
    ).toBe(true);
  });
});
