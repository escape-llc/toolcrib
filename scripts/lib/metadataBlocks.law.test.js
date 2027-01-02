/**
 * Laws X36, X37, X38 (#1275; step-0 contract plus step-0b rulings C1-C3).
 *
 *  - X36: `extractBlocks` returns exactly the kind records from `<details>`-enclosed
 *    yaml fences, in document order; everything listed as ignored is ignored.
 *  - X37: round trip. A generated kind record (or sequence of them), written with
 *    YAML.stringify inside a details block among arbitrary markdown, with LF or CRLF
 *    endings, comes back as `{kind, schema, data}` (schema null when absent).
 *  - X38: a candidate fence that fails to parse (or is still open at end of input)
 *    gives exactly one `{error, raw}`; non-candidates never give errors.
 *
 * Oracles: the ruling text (C1-C3); YAML 1.2 (the `yaml` package builds the fixtures,
 * never the expected values: expectations are the objects the fixtures were built from);
 * CommonMark 0.31 fenced-code-block rules for the fence grammar the ruling restates.
 *
 * Every "ignored" case carries a positive control record so an implementation that
 * returns nothing cannot pass vacuously.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import YAML from 'yaml';
import { extractBlocks } from './metadataBlocks.js';

fc.configureGlobal({ seed: 1275, numRuns: 200 });

const open = '<details><summary>x</summary>';
const close = '</details>';

/** A details block holding one fence; `fence` is the fence marker, `info` its info string. */
function det(body, { fence = '```', info = 'yaml', indent = '' } = {}) {
  return `${open}\n\n${indent}${fence}${info}\n${body}\n${indent}${fence}\n\n${close}`;
}

const CONTROL_BODY = 'kind: control\nschema: 1';
const CONTROL = { kind: 'control', schema: 1, data: { kind: 'control', schema: 1 } };
const control = () => det(CONTROL_BODY);

/** Extracts, and throws when the control record is absent (no vacuous pass). */
function extractWithControl(md) {
  const out = extractBlocks(md);
  if (!out.some((r) => r.kind === 'control')) throw new Error(`positive control missing from ${JSON.stringify(out)}`);
  return out.filter((r) => r.kind !== 'control');
}

const rec = (data) => ({ kind: data.kind, schema: data.schema ?? null, data });

describe('X36: included shapes', () => {
  it('X36 a yaml fence inside details gives {kind, schema, data} with the whole mapping as data', () => {
    expect(extractBlocks(det('kind: a\nschema: 2\nx: [1, 2]'))).toEqual([
      { kind: 'a', schema: 2, data: { kind: 'a', schema: 2, x: [1, 2] } },
    ]);
  });

  it('X36 schema is null when absent', () => {
    expect(extractBlocks(det('kind: a'))).toEqual([{ kind: 'a', schema: null, data: { kind: 'a' } }]);
  });

  it('X36 details tag variants (case-insensitive, with attributes) all open details', () => {
    for (const tag of ['<details>', '<details open>', '<DETAILS>', '<Details class="x" open>']) {
      const out = extractBlocks(`${tag}\n<summary>s</summary>\n\n\`\`\`yaml\nkind: a\n\`\`\`\n\n</DETAILS>`);
      expect(out, tag).toEqual([rec({ kind: 'a' })]);
    }
  });

  it('X36 a backtick fence of 4 or more is accepted, with a closing fence at least as long', () => {
    for (const n of [4, 5, 8]) {
      const f = '`'.repeat(n);
      expect(extractBlocks(det('kind: a', { fence: f })), `len ${n}`).toEqual([rec({ kind: 'a' })]);
    }
    const longClose = `${open}\n\n\`\`\`\`yaml\nkind: a\n\`\`\`\`\`\n\n${close}`;
    expect(extractBlocks(longClose)).toEqual([rec({ kind: 'a' })]);
  });

  it('X36 an opening fence with 0 to 3 spaces of indent is recognised', () => {
    for (const indent of ['', ' ', '  ', '   ']) {
      expect(extractBlocks(det('kind: a', { indent })), JSON.stringify(indent)).toEqual([rec({ kind: 'a' })]);
    }
  });

  it('X36 the info string is trimmed before it is compared with yaml', () => {
    expect(extractBlocks(det('kind: a', { info: 'yaml  ' }))).toEqual([rec({ kind: 'a' })]);
  });

  it('X36 a sequence gives one record per element that is a kind mapping, other elements dropped silently', () => {
    const body = YAML.stringify([{ kind: 'a' }, 5, { x: 1 }, { kind: 'b', schema: 3 }, 'str', null, { kind: 7 }]);
    expect(extractBlocks(det(body))).toEqual([rec({ kind: 'a' }), rec({ kind: 'b', schema: 3 })]);
  });

  it('X36 nested sequences are not flattened', () => {
    const body = YAML.stringify([[{ kind: 'a' }], { kind: 'b' }]);
    expect(extractBlocks(det(body))).toEqual([rec({ kind: 'b' })]);
  });

  it('X36 records come in document order with no dedupe', () => {
    const md = [det('kind: a'), 'text', det('kind: b'), det('kind: a')].join('\n\n');
    expect(extractBlocks(md).map((r) => r.kind)).toEqual(['a', 'b', 'a']);
  });

  it('X36 several fences in one details element are all read', () => {
    const md = `${open}\n\n\`\`\`yaml\nkind: a\n\`\`\`\n\ntext\n\n\`\`\`yaml\nkind: b\n\`\`\`\n\n${close}`;
    expect(extractBlocks(md).map((r) => r.kind)).toEqual(['a', 'b']);
  });

  it('X36 nested details: a fence is inside until the outermost element closes', () => {
    const md = `<details><summary>o</summary>\n<details><summary>i</summary>\n\n</details>\n\n\`\`\`yaml\nkind: a\n\`\`\`\n\n</details>`;
    expect(extractBlocks(md)).toEqual([rec({ kind: 'a' })]);
  });

  it('X36 an unclosed details element still encloses a later fence', () => {
    expect(extractBlocks(`${open}\n\n\`\`\`yaml\nkind: a\n\`\`\`\n`)).toEqual([rec({ kind: 'a' })]);
  });

  it('X36 details depth never goes below 0: stray closings do not cancel a later opening', () => {
    const md = `${close}\n${close}\n${open}\n\n\`\`\`yaml\nkind: a\n\`\`\`\n`;
    expect(extractBlocks(md)).toEqual([rec({ kind: 'a' })]);
  });

  it('X36 a closing details tag inside another fence does not close the element', () => {
    const md = `${open}\n\n\`\`\`text\n</details>\n\`\`\`\n\n\`\`\`yaml\nkind: a\n\`\`\`\n`;
    expect(extractBlocks(md)).toEqual([rec({ kind: 'a' })]);
  });

  it('X36 a shorter backtick line inside a longer yaml fence is content, not a close', () => {
    const body = 'kind: a\nnote: |\n  ```\n  x';
    const out = extractBlocks(det(body, { fence: '````' }));
    expect(out).toHaveLength(1);
    expect(out[0].data.note).toBe('```\nx\n');
  });

  it('X36 a warning (unresolved tag) is not a parse failure', () => {
    const out = extractBlocks(det('kind: a\nv: !foo bar'));
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('a');
  });

  it('X36 CRLF and LF documents give the same result', () => {
    const lf = [det('kind: a\nschema: 1'), 'prose', det(YAML.stringify([{ kind: 'b' }, { kind: 'c', k: 'v' }]))].join('\n\n');
    const a = extractBlocks(lf);
    expect(a.map((r) => r.kind)).toEqual(['a', 'b', 'c']);
    expect(extractBlocks(lf.replace(/\n/g, '\r\n'))).toEqual(a);
  });
});

describe('X36: ignored shapes (each with a positive control)', () => {
  const cases = {
    'outside any details element': '```yaml\nkind: a\n```',
    'after the details element closed (closing tag before the fence)': `${open}\nx\n${close}\n\n\`\`\`yaml\nkind: a\n\`\`\``,
    'tilde fence': det('kind: a', { fence: '~~~' }),
    'long tilde fence': det('kind: a', { fence: '~~~~' }),
    'info string yml': det('kind: a', { info: 'yml' }),
    'info string YAML': det('kind: a', { info: 'YAML' }),
    'info string with a title': det('kind: a', { info: 'yaml title=x' }),
    'info string json': det('kind: a', { info: 'json' }),
    'no info string': det('kind: a', { info: '' }),
    'opening fence indented 4 spaces': det('kind: a', { indent: '    ' }),
    'fence behind a blockquote marker': `${open}\n\n> \`\`\`yaml\n> kind: a\n> \`\`\`\n\n${close}`,
    'a fence inside a fence (the 4-backtick documentation example)':
      `${open}\n\n\`\`\`\`markdown\n<details><summary>x</summary>\n\n\`\`\`yaml\nkind: a\n\`\`\`\n\n</details>\n\`\`\`\`\n\n${close}`,
    'a documented block inside a plain fenced example outside details':
      '````markdown\n<details><summary>x</summary>\n\n```yaml\nkind: a\n```\n\n</details>\n````',
    'a fence whose closing line carries an info string does not close (so a yaml line inside stays content)':
      `${open}\n\n\`\`\`\n\`\`\`yaml\nkind: a\n\`\`\`\n\n${close}`,
  };
  for (const [name, text] of Object.entries(cases)) {
    it(`X36 ignores: ${name}`, () => {
      expect(extractWithControl(`${control()}\n\n${text}`)).toEqual([]);
    });
  }

  it('X36 ignored parsed values: null, scalar, mapping without kind, non-string kind, empty fence', () => {
    const bodies = ['', '# only a comment', '42', 'just a string', 'a: 1', 'kind: 5', 'kind: [x]', 'kind: null', '[]', '[1, 2]'];
    for (const b of bodies) {
      expect(extractWithControl(`${det(b)}\n\n${control()}`), JSON.stringify(b)).toEqual([]);
    }
  });

  it('X36 the kind of an ignored sequence element is still read for the rest of the sequence', () => {
    expect(extractWithControl(`${det(YAML.stringify([5, { kind: 'b' }]))}\n\n${control()}`)).toEqual([rec({ kind: 'b' })]);
  });
});

describe('X36: a decoy fence never changes what follows it', () => {
  it('X36 a candidate after a tilde decoy is still found', () => {
    expect(extractBlocks(`${det('kind: a', { fence: '~~~' })}\n\n${det('kind: b')}`)).toEqual([rec({ kind: 'b' })]);
  });
});

/* ---------- X37: round trip ---------- */

const SAFE = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,;:!?()[]{}-_=+*/\\|@#$%^&\'"\n';
const textArb = fc.string({ unit: fc.constantFrom(...SAFE), maxLength: 30 });
const keyArb = fc.stringMatching(/^[a-z][a-z0-9_]{0,6}$/).filter((k) => k !== 'kind' && k !== 'schema');
const numArb = fc.oneof(fc.integer({ min: -1000, max: 1000 }), fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e6, max: 1e6 })).filter((n) => !Object.is(n, -0));
const valueArb = fc.letrec((tie) => ({
  value: fc.oneof(
    { depthSize: 'small', maxDepth: 3 },
    textArb, numArb, fc.boolean(), fc.constant(null),
    fc.array(tie('value'), { maxLength: 4 }),
    fc.dictionary(keyArb, tie('value'), { maxKeys: 4 }),
  ),
})).value;
const kindArb = fc.stringMatching(/^[a-z][a-z-]{0,10}$/);
const mappingArb = fc
  .tuple(kindArb, fc.option(fc.integer({ min: 0, max: 9 }), { nil: undefined }), fc.dictionary(keyArb, valueArb, { maxKeys: 5 }))
  .map(([kind, schema, rest]) => (schema === undefined ? { kind, ...rest } : { kind, schema, ...rest }));
const kindDocArb = fc.oneof(
  mappingArb.map((m) => ({ text: YAML.stringify(m), expected: [m], source: m })),
  fc.array(mappingArb, { minLength: 1, maxLength: 4 }).map((ms) => ({ text: YAML.stringify(ms), expected: ms, source: ms })),
);
const proseArb = fc
  .array(fc.string({ unit: fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz ABC.,:;!?-#*0123456789'), maxLength: 30 }), { maxLength: 4 })
  .map((ls) => ls.join('\n'));

describe('X37: round trip through details, with LF or CRLF', () => {
  it('X37 a generated kind record (or sequence) embedded among markdown is returned unchanged', async () => {
    await fc.assert(
      fc.property(
        kindDocArb, proseArb, proseArb, fc.integer({ min: 3, max: 6 }), fc.integer({ min: 0, max: 3 }), fc.boolean(),
        (doc, before, after, fenceLen, indent, crlf) => {
          // the fixture itself must be a faithful YAML 1.2 round trip, else the case is not about extractBlocks
          fc.pre(JSON.stringify(YAML.parse(doc.text)) === JSON.stringify(doc.source));
          const fence = '`'.repeat(fenceLen);
          const pad = ' '.repeat(indent);
          let md = `${before}\n\n${open}\n\n${pad}${fence}yaml\n${doc.text.replace(/\n$/, '')}\n${pad}${fence}\n\n${close}\n\n${after}\n`;
          if (crlf) md = md.replace(/\n/g, '\r\n');
          const out = extractBlocks(md);
          expect(out).toEqual(doc.expected.map((m) => ({ kind: m.kind, schema: m.schema ?? null, data: m })));
        },
      ),
    );
  });

  it('X37 two generated blocks come back in order', async () => {
    await fc.assert(
      fc.property(kindDocArb, kindDocArb, proseArb, fc.boolean(), (d1, d2, mid, crlf) => {
        let md = `${det(d1.text.replace(/\n$/, ''))}\n\n${mid}\n\n${det(d2.text.replace(/\n$/, ''))}\n`;
        if (crlf) md = md.replace(/\n/g, '\r\n');
        const want = [...d1.expected, ...d2.expected].map((m) => ({ kind: m.kind, schema: m.schema ?? null, data: m }));
        expect(extractBlocks(md)).toEqual(want);
      }),
    );
  });

  it('X37 the same block outside details, or in a tilde fence, is not returned (counter-property)', async () => {
    await fc.assert(
      fc.property(kindDocArb, (d) => {
        const body = d.text.replace(/\n$/, '');
        const outcome = extractBlocks(`\`\`\`yaml\n${body}\n\`\`\`\n\n${det(body, { fence: '~~~' })}\n\n${control()}`);
        expect(outcome.filter((r) => r.kind !== 'control')).toEqual([]);
        expect(outcome.some((r) => r.kind === 'control')).toBe(true);
      }),
    );
  });
});

/* ---------- X38: errors ---------- */

describe('X38: an unparseable candidate gives exactly one {error, raw}', () => {
  const bad = {
    'syntax error': 'a: [unclosed',
    'duplicate keys': 'a: 1\na: 2',
    'two documents': 'kind: a\n---\nkind: b',
    'a mapping error mid-way': 'kind: a\nb: [x\nc: 1',
  };
  for (const [name, body] of Object.entries(bad)) {
    it(`X38 ${name}`, () => {
      const out = extractBlocks(det(body));
      expect(out).toHaveLength(1);
      expect(typeof out[0].error).toBe('string');
      expect(out[0].error.length).toBeGreaterThan(0);
      expect(out[0].raw).toBe(body);
      expect(Object.keys(out[0]).sort()).toEqual(['error', 'raw']);
    });
  }

  it('X38 an unclosed fence at end of input is one error whose raw has no fence line and no final newline', () => {
    const noNewline = extractBlocks(`${open}\n\n\`\`\`yaml\nkind: a\nx: 1`);
    expect(noNewline).toHaveLength(1);
    expect(typeof noNewline[0].error).toBe('string');
    expect(noNewline[0].raw).toBe('kind: a\nx: 1');
    const withNewline = extractBlocks(`${open}\n\n\`\`\`yaml\nkind: a\nx: 1\n`);
    expect(withNewline).toHaveLength(1);
    expect(withNewline[0].raw).toBe('kind: a\nx: 1');
  });

  it('X38 raw is LF-normalised under CRLF input', () => {
    const md = det('a: 1\n\nb: [x').replace(/\n/g, '\r\n');
    const out = extractBlocks(md);
    expect(out).toHaveLength(1);
    expect(out[0].raw).toBe('a: 1\n\nb: [x');
    expect(out[0].raw).not.toContain('\r');
  });

  it('X38 an error sits among records in document order', () => {
    const out = extractBlocks([det('kind: a'), det('a: [x'), det('kind: b')].join('\n\n'));
    expect(out).toHaveLength(3);
    expect(out[0].kind).toBe('a');
    expect(out[1].raw).toBe('a: [x');
    expect(out[2].kind).toBe('b');
  });

  it('X38 property: valid lines then a broken line give one error carrying exactly those lines, LF or CRLF', async () => {
    await fc.assert(
      fc.property(
        fc.uniqueArray(fc.tuple(keyArb, fc.integer({ min: 0, max: 99 })), { selector: (t) => t[0], maxLength: 5 }),
        fc.integer({ min: 3, max: 5 }),
        fc.boolean(),
        (pairs, fenceLen, crlf) => {
          const lines = [...pairs.map(([k, v]) => `${k}: ${v}`), 'zz: [unclosed'];
          const fence = '`'.repeat(fenceLen);
          let md = `${open}\n\n${fence}yaml\n${lines.join('\n')}\n${fence}\n\n${close}\n`;
          if (crlf) md = md.replace(/\n/g, '\r\n');
          const out = extractBlocks(md);
          expect(out).toHaveLength(1);
          expect(out[0].raw).toBe(lines.join('\n'));
          expect(typeof out[0].error).toBe('string');
        },
      ),
    );
  });
});

describe('X38: non-candidates never produce errors', () => {
  const broken = 'a: [unclosed';
  const cases = {
    'outside details': `\`\`\`yaml\n${broken}\n\`\`\``,
    'a tilde fence': det(broken, { fence: '~~~' }),
    'info yml': det(broken, { info: 'yml' }),
    'info YAML': det(broken, { info: 'YAML' }),
    'info with a title': det(broken, { info: 'yaml title=x' }),
    'no info string': det(broken, { info: '' }),
    'indented 4 spaces': det(broken, { indent: '    ' }),
    'inside a blockquote': `${open}\n\n> \`\`\`yaml\n> ${broken}\n> \`\`\`\n\n${close}`,
    'after the details element closed': `${open}\nx\n${close}\n\n\`\`\`yaml\n${broken}\n\`\`\``,
    'nested in a longer fence': `${open}\n\n\`\`\`\`markdown\n\`\`\`yaml\n${broken}\n\`\`\`\n\`\`\`\`\n\n${close}`,
    'an unclosed non-yaml fence at end of input': `${open}\n\n\`\`\`json\n${broken}`,
    'an unclosed yaml fence outside details at end of input': `\`\`\`yaml\n${broken}`,
  };
  for (const [name, text] of Object.entries(cases)) {
    it(`X38 no error for: ${name}`, () => {
      expect(extractWithControl(`${control()}\n\n${text}`)).toEqual([]);
    });
  }
});

/* ---------- step 5b gap-fill: contract tests (C1, C3) ---------- */

describe('X36 (C1): fence grammar edges', () => {
  it('X36 (C1) a line of one or two tildes is not a fence, so a later yaml fence is still extracted', () => {
    for (const line of ['~ note', '~~x', '~', '~~']) {
      const md = `${open}\n\n${line}\n\n\`\`\`yaml\nkind: a\n\`\`\`\n\n${close}`;
      expect(extractBlocks(md), JSON.stringify(line)).toEqual([rec({ kind: 'a' })]);
    }
  });

  it('X36 (C1) inside a candidate fence a line with an info string, trailing text or leading text is content, not a close', () => {
    const body = 'kind: a\nnote: |\n  ```js\n  ``` x\n  foo ```\n  end';
    const out = extractBlocks(det(body));
    expect(out).toHaveLength(1);
    expect(out[0].data.note).toBe('```js\n``` x\nfoo ```\nend\n');
  });

  it('X36 (C1) a close line may carry trailing spaces and tabs and still closes', () => {
    for (const trail of ['  ', '\t', ' \t ']) {
      const md = `${open}\n\n\`\`\`yaml\nkind: a\n\`\`\`${trail}\n\n${close}`;
      expect(extractBlocks(md), JSON.stringify(trail)).toEqual([rec({ kind: 'a' })]);
    }
  });

  it('X36 (C1) a close line of a different fence character is content: tildes inside a backtick yaml fence', () => {
    const out = extractBlocks(det('kind: a\nnote: |\n  ~~~\n  x'));
    expect(out).toHaveLength(1);
    expect(out[0].data.note).toBe('~~~\nx\n');
  });

  it('X36 (C1) a close line of a different fence character is content: backticks inside a tilde fence', () => {
    const md = `${open}\n\n~~~\n\`\`\`\n\`\`\`yaml\nkind: a\n\`\`\`\n~~~\n\n${close}`;
    expect(extractWithControl(`${control()}\n\n${md}`)).toEqual([]);
  });
});

describe('X36 (C3): parsed null is ignored', () => {
  it('X36 (C3) a fence whose content parses to null gives no record and does not throw', () => {
    for (const b of ['~', 'null', 'Null']) {
      expect(extractWithControl(`${det(b)}\n\n${control()}`), JSON.stringify(b)).toEqual([]);
    }
  });

  it('X36 (C3) a null element in a sequence is dropped and only kind mappings give records', () => {
    expect(extractBlocks(det('- null\n- {kind: a}'))).toEqual([rec({ kind: 'a' })]);
    expect(extractBlocks(det('- ~\n- {kind: a}\n- null'))).toEqual([rec({ kind: 'a' })]);
  });
});

describe('X38 (C3): the error is a message string', () => {
  it('X38 (C3) an unclosed candidate fence gives a non-empty string error', () => {
    const out = extractBlocks(`${open}\n\n\`\`\`yaml\nkind: a`);
    expect(out).toHaveLength(1);
    expect(typeof out[0].error).toBe('string');
    expect(out[0].error.length).toBeGreaterThan(0);
  });
});

// keep CONTROL referenced as the documented shape of the positive control
it('X36 the positive control itself extracts as a record', () => {
  expect(extractBlocks(control())).toEqual([CONTROL]);
});
