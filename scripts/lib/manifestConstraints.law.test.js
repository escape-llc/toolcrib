import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Issue #1014, ruling 1 and the "Manifest data" section: the committed manifest
// keeps `constraints` as human text only, and gains `constraintRules`.
const here = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.resolve(here, '..', '..', 'ai-docs', 'component-manifest.json'), 'utf8'));
const byName = (n) => manifest.components.find((c) => c.name === n);

describe('committed manifest: constraint rules (#1014)', () => {
  it('Splitter carries the human text and a children=2 rule', () => {
    const s = byName('Splitter');
    expect(s.constraints).toBe('Requires exactly 2 children');
    expect(s.constraintRules).toEqual([{ kind: 'children', count: 2 }]);
  });

  it('no constraints string still carries a machine-readable rule token', () => {
    for (const c of manifest.components) {
      if (typeof c.constraints !== 'string') continue;
      expect(c.constraints, c.name).not.toMatch(/^\s*[a-z]+=\S+\s*\|/);
    }
  });

  it('every constraintRules entry is children (count >= 1) or unbound (non-empty identifier list)', () => {
    for (const c of manifest.components) {
      if (c.constraintRules === undefined) continue;
      expect(Array.isArray(c.constraintRules), c.name).toBe(true);
      expect(c.constraintRules.length, `${c.name} omits an empty constraintRules`).toBeGreaterThan(0);
      for (const r of c.constraintRules) {
        expect(['children', 'unbound'], `${c.name} kind`).toContain(r.kind);
        if (r.kind === 'children') {
          expect(Number.isInteger(r.count) && r.count >= 1, `${c.name} count`).toBe(true);
        } else {
          expect(Array.isArray(r.slots) && r.slots.length > 0, `${c.name} slots`).toBe(true);
          for (const s of r.slots) expect(s, `${c.name} slot`).toMatch(/^[A-Za-z_$][\w$]*$/);
        }
      }
    }
  });

  it('TabStrip declares its Panel slot unbound, and its text has no leading token', () => {
    const t = byName('TabStrip');
    expect(t.constraintRules).toContainEqual({ kind: 'unbound', slots: ['Panel'] });
    expect(t.constraints).toEqual(expect.any(String));
    expect(t.constraints).not.toMatch(/^\s*unbound=/);
  });
});
