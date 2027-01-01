import { describe, it, expect } from 'vitest';
import { renderSummary, parseIntents } from '../src/lib/exportFormat.js';

const PIN = 'pinned behaviour: confirm the change was intended';

function contribution(overrides = {}) {
  return {
    name: 'Card',
    type: 'bug-fix',
    files: [
      { upstreamPath: 'src/a.ts', relPath: 'a.ts', change: 'added', patch: '--- a\n+++ b\n' },
      { upstreamPath: 'src/b.ts', relPath: 'b.ts', change: 'modified', patch: '--- a\n+++ b\n' },
      { upstreamPath: 'src/c.ts', relPath: 'c.ts', change: 'deleted', patch: '--- a\n+++ b\n' },
      { upstreamPath: 'src/shared.ts', relPath: 'shared.ts', change: 'modified', hunks: 2, patch: '```\n' },
    ],
    dependsOn: ['Gauge'],
    missingDependencies: ['src/missing.ts'],
    checklist: { lint: { status: 'pass', details: [] }, build: { status: 'fail', details: ['a|b', 'c\\|d'] } },
    ...overrides,
  };
}

const render = (c) =>
  renderSummary({
    contribution: c,
    baseVersion: '1.0.0',
    cliVersion: '2.0.0',
    notExported: [{ relPath: 'n.ts' }],
    regeneratedUpstream: ['r.ts'],
    patches: c.files.map((file) => ({ file, fileName: 'x.patch' })),
  });

describe('exportFormat (pinned)', () => {
  it('renderSummary describes every kind of change, dependencies and shared hunks', () => {
    const text = render(contribution());
    expect(text, PIN).toContain('1 file(s) added, 1 file(s) modified, 1 file(s) deleted.');
    expect(text, PIN).toContain('Shared-file hunks: shared.ts (2).');
    expect(text, PIN).toContain('Depends on contribution(s): Gauge.');
    expect(text, PIN).toContain('Missing dependencies');
    expect(text, PIN).toContain('    hunks: 2');
  });

  it('renderSummary escapes pipes in checklist details and leaves empty cells empty', () => {
    const text = render(contribution());
    expect(text, PIN).toContain('| lint | pass | |');
    expect(text, PIN).toContain('| build | fail | a\\|b; c\\\\\\|d |');
  });

  it('renderSummary has an empty description for a contribution with nothing to say', () => {
    const text = render(contribution({ files: [], dependsOn: [], missingDependencies: [], checklist: {} }));
    expect(text, PIN).toContain('depends_on: []');
    expect(text, PIN).not.toContain('Depends on contribution(s)');
    expect(text, PIN).not.toContain('Missing dependencies');
  });

  it('parseIntents reads quoted, commented and bare values, and [] without a yaml block', () => {
    const text = '```yaml\nfiles:\n  - path: a\n    intent: "bug \\"x\\""\n  - path: b\n    intent: customization  # note\n  - path: c\n    intent: plain\n```\n';
    expect(parseIntents(text), PIN).toEqual(['bug "x"', 'customization', 'plain']);
    expect(parseIntents('no yaml here'), PIN).toEqual([]);
  });
});
