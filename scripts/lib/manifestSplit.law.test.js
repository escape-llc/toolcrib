// LAWS.md X21 (issue #1100): a category's split `$defs` set is EXACTLY the
// transitive closure of definitions named as a TYPE IDENTIFIER inside a
// `type` field, starting from that category's components (props[*].type and
// slotProps[slot][prop].type) and continuing through the `type` fields of
// defs already included. A name appearing only in a `description` (or any
// non-`type` string) must not cause inclusion.
//
// Oracle: the owner-stated law above. The tokenizer and closure below are
// written here independently: identifiers are maximal [A-Za-z_$][\w$]* runs
// in a type string; a def is referenced iff its exact name is such a token.
// Real-data check reads the committed ai-docs/component-manifest.json as JSON.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { splitByCategory } from './manifestSplit.js';

const SCHEMA_URL = 'https://example.com/schema';

// Arbiter ruling (PR #1107): text inside a quoted string literal ('..', "..",
// `..`, with backslash escapes) is not a type identifier, so strip first.
function tokens(typeString) {
  const stripped = typeString.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, ' ');
  return new Set(stripped.match(/[A-Za-z_$][\w$]*/g) ?? []);
}

function componentTypeStrings(component) {
  const out = [];
  for (const p of Object.values(component.props ?? {})) if (typeof p.type === 'string') out.push(p.type);
  for (const slot of Object.values(component.slotProps ?? {})) {
    for (const p of Object.values(slot)) if (typeof p.type === 'string') out.push(p.type);
  }
  return out;
}

function expectedClosure(manifest, category) {
  const defs = manifest.$defs ?? {};
  const included = new Set();
  const queue = [];
  const visit = (typeString) => {
    for (const t of tokens(typeString)) {
      if (Object.prototype.hasOwnProperty.call(defs, t) && !included.has(t)) {
        included.add(t);
        queue.push(t);
      }
    }
  };
  for (const c of manifest.components.filter((x) => x.category === category)) {
    componentTypeStrings(c).forEach(visit);
  }
  while (queue.length) {
    const name = queue.pop();
    for (const p of Object.values(defs[name])) if (p && typeof p.type === 'string') visit(p.type);
  }
  return [...included].sort();
}

function run(manifest, categories) {
  const slugs = Object.fromEntries(categories.map((c) => [c, c.toLowerCase()]));
  return splitByCategory(manifest, categories, slugs, (c) => `d ${c}`, SCHEMA_URL);
}

const base = (components, $defs) => ({ name: 'f', version: '0', components, $defs });
const comp = (props, extra = {}) => ({ name: 'T', category: 'A', props, ...extra });
const keys = (r) => Object.keys(r.a.$defs ?? {}).sort();

describe('splitByCategory $defs closure law (LAWS.md X21)', () => {
  it('excludes a def named only in a description', () => {
    const m = base(
      [comp({ x: { type: 'string', description: 'Takes a Widget somehow' } })],
      { Widget: { v: { type: 'string' } } },
    );
    const r = run(m, ['A']);
    expect(keys(r)).toEqual([]);
    expect('$defs' in r.a).toBe(false);
  });

  it('excludes a def named only in a description of an included def', () => {
    const m = base(
      [comp({ x: { type: 'One' } })],
      { One: { v: { type: 'string', description: 'see Two' } }, Two: { w: { type: 'string' } } },
    );
    expect(keys(run(m, ['A']))).toEqual(['One']);
  });

  it('includes defs inside nested generic, union and function types', () => {
    const m = base(
      [comp({
        a: { type: 'Array<Foo> | Bar' },
        b: { type: 'Record<string, Baz>' },
        c: { type: '(x: Qux) => void' },
        d: { type: 'AccordionItemData[]' },
      })],
      {
        Foo: { v: { type: 'string' } }, Bar: { v: { type: 'string' } }, Baz: { v: { type: 'string' } },
        Qux: { v: { type: 'string' } }, AccordionItemData: { v: { type: 'string' } }, Unused: { v: { type: 'string' } },
      },
    );
    expect(keys(run(m, ['A']))).toEqual(['AccordionItemData', 'Bar', 'Baz', 'Foo', 'Qux']);
  });

  it('includes defs referenced from slotProps types', () => {
    const m = base(
      [comp({}, { slotProps: { Item: { data: { type: 'Row[]' } } } })],
      { Row: { v: { type: 'string' } } },
    );
    expect(keys(run(m, ['A']))).toEqual(['Row']);
  });

  it('includes a def reachable only through another def, depth >= 3', () => {
    const m = base(
      [comp({ x: { type: 'D1' } })],
      {
        D1: { f: { type: 'Array<D2>' } },
        D2: { f: { type: 'Record<string, D3>' } },
        D3: { f: { type: '() => D4' } },
        D4: { f: { type: 'string' } },
        Other: { f: { type: 'string' } },
      },
    );
    expect(keys(run(m, ['A']))).toEqual(['D1', 'D2', 'D3', 'D4']);
  });

  it('terminates on cycles between defs', () => {
    const m = base(
      [comp({ x: { type: 'P' } })],
      { P: { f: { type: 'Q' } }, Q: { f: { type: 'P[]' } }, Self: { f: { type: 'Self' } } },
    );
    expect(keys(run(m, ['A']))).toEqual(['P', 'Q']);
  });

  it('matches names exactly, not by prefix or suffix', () => {
    const m = base(
      [comp({ x: { type: 'ColumnDef' } })],
      { Column: { v: { type: 'string' } }, ColumnDef: { v: { type: 'string' } }, ColumnDefs: { v: { type: 'string' } }, MyColumnDef: { v: { type: 'string' } } },
    );
    expect(keys(run(m, ['A']))).toEqual(['ColumnDef']);
  });

  it('does not match `Column` when only `ColumnGroup` is named', () => {
    const m = base(
      [comp({ x: { type: 'ColumnGroup' } })],
      { Column: { v: { type: 'string' } }, ColumnGroup: { v: { type: 'string' } } },
    );
    expect(keys(run(m, ['A']))).toEqual(['ColumnGroup']);
  });

  it('does not treat text inside quoted string literals as a type identifier', () => {
    const w = { Widget: { v: { type: 'string' } } };
    for (const type of [`'Widget' | 'other'`, `"Widget" | "x"`, '`Widget` | `x`', `'it\\'s Widget' | 'o'`]) {
      expect(keys(run(base([comp({ x: { type } })], w), ['A'])), type).toEqual([]);
    }
  });

  it('includes a def named as an identifier alongside a string literal', () => {
    const m = base([comp({ x: { type: `Widget | 'x'` } })], { Widget: { v: { type: 'string' } } });
    expect(keys(run(m, ['A']))).toEqual(['Widget']);
  });

  it('treats a def named like an Object.prototype property as any other def', () => {
    for (const name of ['toString', 'constructor', 'valueOf', 'hasOwnProperty']) {
      const m = base(
        [comp({ x: { type: `${name}[]` } })],
        { [name]: { x: { type: 'Leaf' } }, Leaf: { v: { type: 'string' } } },
      );
      expect(keys(run(m, ['A'])), name).toEqual([name, 'Leaf'].sort());
    }
  });

  it('does not include a prototype-named def that is not referenced', () => {
    const m = base(
      [comp({ x: { type: 'Mine' } })],
      { Mine: { v: { type: 'string' } }, toString: { x: { type: 'Leaf' } }, Leaf: { v: { type: 'string' } } },
    );
    expect(keys(run(m, ['A']))).toEqual(['Mine']);
  });

  it('only counts components of the category itself', () => {
    const m = base(
      [comp({ x: { type: 'Mine' } }), { name: 'U', category: 'B', props: { y: { type: 'Theirs' } } }],
      { Mine: { v: { type: 'string' } }, Theirs: { v: { type: 'string' } } },
    );
    const r = run(m, ['A', 'B']);
    expect(keys(r)).toEqual(['Mine']);
    expect(Object.keys(r.b.$defs).sort()).toEqual(['Theirs']);
  });

  it('real committed manifest: each category $defs equals the type-identifier closure', () => {
    const manifest = JSON.parse(readFileSync(path.resolve(process.cwd(), 'ai-docs', 'component-manifest.json'), 'utf8'));
    const categories = Object.keys(manifest.manifestSplit.categories);
    const result = run(manifest, categories);
    const diffs = [];
    for (const category of categories) {
      const actual = Object.keys(result[category.toLowerCase()].$defs ?? {}).sort();
      const expected = expectedClosure(manifest, category);
      const extra = actual.filter((d) => !expected.includes(d));
      const missing = expected.filter((d) => !actual.includes(d));
      if (extra.length || missing.length) diffs.push({ category, extra, missing });
    }
    expect(diffs).toEqual([]);
  });
});
