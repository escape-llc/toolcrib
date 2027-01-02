/**
 * LAWS.md T89 (normalize total and idempotent) for `numberGroup`.
 * #1308 step 7, batch 6: the new group kind `numberGroup` (arbiter ruling). A clamped finite number: the one value of a group
 * whose variable is a plain number (VuMeter's thickness 1..3, default 1.75; the ruling names Typography's master font size and
 * base line height, the Viewport rem insets and LivingColor's duration as the next users).
 *
 *   numberGroup({
 *     var: '--ai-x',                       // the ONE variable the group owns
 *     kind: 'ratio',                       // the kind of that variable (`Css<kind>`)
 *     min: 1, max: 3,                      // the closed interval of valid values, min <= max
 *     default: 1.75,                       // in [min, max]
 *     render: (n: number) => css.ratio(String(n)),   // the unit-bearing emit: the ONE place a number becomes a CSS value
 *   }): Group<{ value: number }, '--ai-x', false, { '--ai-x': Css<kind> | null }>
 *
 * Oracles (nothing is read from the implementation): the arbiter's ruling ("a clamped number with `min`, `max`, `default`;
 * unit-bearing emit via the kind's `Css` type; `schema(z)`; shift/step semantics specified in the laws: `set` clamps, no shift
 * ladder"), the old VuMeter rule the baseline pins (`fixtures/slicesPre1308s7f.json`: a finite number is clamped to [1, 3], any
 * other input is the default 1.75, NOT the nearest bound: `Infinity` gives 1.75), the group laws every kind obeys
 * (`testUtils/groupLaws.ts`: identity, associativity, action, normalize idempotent and in the schema, schema/normalize
 * agreement, `emit` owns exactly the declared variables), and the snapshot ruling (LAWS.md T30: `-0` is not a value; capture
 * normalizes it to 0).
 *
 * The laws this file states, each with the misreading it catches (N1..N9 are the mutation proofs, planted against the
 * implementation once it exists):
 *  - the value is the record `{ value }`; `normalize` clamps a finite number to `[min, max]`, takes a non-finite number, a
 *    non-number, a missing field or a non-record to the DEFAULT (never to a bound), drops extra keys, and turns `-0` into `0`;
 *    it is total and idempotent (N1 a clamp off by one at either end; N2 a non-finite input sent to a bound, e.g. `Infinity` to
 *    `max`; N3 a bound moved: `min` treated as exclusive; N8 `-0` kept);
 *  - the strict schema accepts exactly the finite numbers in `[min, max]` inside `{ value }` (N4 a schema looser than normalize:
 *    out of range, NaN, a string, an extra key);
 *  - `emit` writes the one variable through `render` of the (normalized) value; the unit lives in `render` only (N5 a unit hard
 *    coded in the group, or `render` called with the unclamped input; N6 a second variable written);
 *  - NO shift ladder: `chain` is undefined, the strict patch schema rejects a shift, a shift is a type error as a patch and as a
 *    move, and the parse boundary refuses it (as for every non-chain group, `groupShift.law.property.test.ts`);
 *  - `set` clamps: the move `set(g, { value: v })` compiles to the constant patch of the CLAMPED value, a constant patch parsed
 *    from storage is clamped, a constant out of range is not accepted by the strict patch schema (N7 `set` stores the raw
 *    input; N9 a patch that shifts);
 *  - building: `min <= max` and `default` in `[min, max]`, or the builder throws (a default the schema refuses is not a group).
 *
 * Doubts, rulings assumed: the option is spelled `default` (the ruling says "`default`"; `defaultValue` would match `edgeGroup`);
 * the value is a record `{ value }` (like `{ step }`, so a group value is always a record and `schema` is a strict object); one
 * variable only (a second site is the next ruling). The group has no `step`: a nudge by a fixed amount is not a patch of this
 * kind.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as fc from 'fast-check';
import { z } from 'zod';
import { numberGroup } from '../theme/groups/numberGroup';
import { defineGroupedSlice, type SlicePatch } from '../theme/groupedSlice';
import { css } from '../theme/cssKinds';
import { setTo, shift } from '../theme/patchAlgebra';
import { checkGroup, groupCfg } from './testUtils/groupLaws';
import { loadTs, scanRemLiterals } from './testUtils/ladderScan';
import { stripComments } from './testUtils/cssCalc';

/** Fixtures: a unitless ratio over [1, 3] (the VuMeter shape), a px length over [0.5, 8], and a range that spans zero. */
const ratio = numberGroup({ var: '--x-ratio', kind: 'ratio', min: 1, max: 3, default: 1.75, render: (n) => css.ratio(String(n)) });
const px = numberGroup({ var: '--x-px', kind: 'length', min: 0.5, max: 8, default: 2, render: (n) => css.length(`${n}px`) });
const signed = numberGroup({ var: '--x-signed', kind: 'ratio', min: -2, max: 2, default: 0, render: (n) => css.ratio(String(n)) });

const ALL = [
  { name: 'ratio 1..3', g: ratio, min: 1, max: 3, def: 1.75, render: (n: number) => String(n), v: '--x-ratio' },
  { name: 'px 0.5..8', g: px, min: 0.5, max: 8, def: 2, render: (n: number) => `${n}px`, v: '--x-px' },
  { name: 'signed -2..2', g: signed, min: -2, max: 2, def: 0, render: (n: number) => String(n), v: '--x-signed' },
] as const;

/** A valid number of a fixture: finite, in range, never `-0` (`-0` is not a value). */
const validNumber = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true }).map((x) => (Object.is(x, -0) ? 0 : x));
const validArb = (min: number, max: number) => validNumber(min, max).map((value) => ({ value }));
/** Junk near the group: records over `value` with every kind of number and non-number, and extra keys. */
const nearJunk = fc.record(
  { value: fc.oneof(fc.double(), fc.string(), fc.constantFrom(null, undefined, true, '1', [], {}, Infinity, -Infinity, NaN)), extra: fc.boolean() },
  { requiredKeys: [] },
);

for (const { name, g, min, max } of ALL) checkGroup(`numberGroup (${name})`, g, validArb(min, max), nearJunk);

describe.each(ALL)('numberGroup ($name): the value, the default and normalize', ({ g, min, max, def }) => {
  const clamp = (x: number) => Math.min(max, Math.max(min, x));

  it('the default is `default`, as the record { value }', () => {
    expect(g.defaultValue).toEqual({ value: def });
  });

  it('a finite number is clamped to [min, max]: the bounds are values, one step beyond is the bound (N1, N3)', () => {
    for (const x of [min, max, (min + max) / 2, min - 1e-9, max + 1e-9, min - 1, max + 1, min - 1e6, max + 1e6, -1e300, 1e300, Number.MAX_VALUE, -Number.MAX_VALUE]) {
      expect(g.normalize({ value: x }), `value ${x}`).toEqual({ value: clamp(x) });
    }
    expect(g.normalize({ value: min })).toEqual({ value: min });
    expect(g.normalize({ value: max })).toEqual({ value: max });
  });

  it('property: any finite number lands on its clamp, and a number inside the range is a fixed point', async () => {
    await fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }), (x) => {
        const out = g.normalize({ value: x }) as { value: number };
        expect(out.value).toBe(clamp(x) === 0 ? 0 : clamp(x));
        expect(out.value).toBeGreaterThanOrEqual(min);
        expect(out.value).toBeLessThanOrEqual(max);
        if (x >= min && x <= max && !Object.is(x, -0)) expect(out.value).toBe(x);
      }),
      groupCfg,
    );
  });

  it('a non-finite number, a non-number, a missing field or a non-record is the DEFAULT, never a bound (N2)', () => {
    for (const bad of [NaN, Infinity, -Infinity, '1', '', null, undefined, true, [], {}, [1]]) {
      expect(g.normalize({ value: bad }), `value ${String(bad)}`).toEqual({ value: def });
    }
    for (const bad of [undefined, null, 7, 'x', [], [2], true, NaN, () => 1]) {
      expect(g.normalize(bad), String(bad)).toEqual({ value: def });
    }
    expect(g.normalize({})).toEqual({ value: def });
    expect(g.normalize({ other: 2 })).toEqual({ value: def });
  });

  it('extra keys are dropped; a value is never aliased to the input object', () => {
    const input = { value: (min + max) / 2, extra: 1, step: 'md' };
    const out = g.normalize(input);
    expect(Object.keys(out)).toEqual(['value']);
    expect(out).not.toBe(input);
  });

  it('negative zero is not a value: it normalizes to +0 where 0 is in range (LAWS.md T30, N8)', () => {
    const out = g.normalize({ value: -0 }) as { value: number };
    if (min <= 0 && 0 <= max) expect(Object.is(out.value, 0)).toBe(true);
    else expect(Object.is(out.value, -0)).toBe(false);
  });
});

describe.each(ALL)('numberGroup ($name): the strict schema (takes z)', ({ g, min, max }) => {
  it('accepts exactly the finite numbers in [min, max], inside a record with the one key `value` (N4)', () => {
    const schema = g.schema(z);
    for (const x of [min, max, (min + max) / 2]) expect(schema.safeParse({ value: x }).success, String(x)).toBe(true);
    for (const x of [min - 1e-9, max + 1e-9, min - 1, max + 1, NaN, Infinity, -Infinity, '1', null, undefined, true, [], {}]) {
      expect(schema.safeParse({ value: x }).success, `value ${String(x)}`).toBe(false);
    }
    expect(schema.safeParse({ value: (min + max) / 2, extra: 1 }).success, 'an extra key').toBe(false);
    expect(schema.safeParse({}).success, 'no value').toBe(false);
    expect(schema.safeParse((min + max) / 2).success, 'a bare number').toBe(false);
    expect(schema.safeParse(null).success).toBe(false);
  });

  it('schema and normalize agree on every number: accepted iff it is its own normalization', async () => {
    await fc.assert(
      fc.property(fc.oneof(fc.double(), fc.constantFrom(min, max, min - 1, max + 1)), (x) => {
        const accepted = g.schema(z).safeParse({ value: x }).success;
        const fixed = JSON.stringify(g.normalize({ value: x })) === JSON.stringify({ value: x });
        expect(accepted, String(x)).toBe(fixed);
      }),
      groupCfg,
    );
  });
});

describe.each(ALL)('numberGroup ($name): emit writes the one variable through render', ({ g, min, max, render, v, def }) => {
  it('owns exactly the one declared variable', () => {
    expect([...g.vars]).toEqual([v]);
  });

  it('every valid value is rendered, once, with its unit from `render` (N5)', async () => {
    await fc.assert(
      fc.property(validNumber(min, max), (x) => {
        expect(g.emit({ value: x })).toEqual({ [v]: render(x) });
      }),
      groupCfg,
    );
    expect(g.emit({ value: min })).toEqual({ [v]: render(min) });
    expect(g.emit({ value: max })).toEqual({ [v]: render(max) });
    expect(g.emit(g.defaultValue)).toEqual({ [v]: render(def) });
  });

  it('what a stored value emits is the render of its normalization: junk never reaches a CSS value (N5)', () => {
    for (const bad of [{ value: min - 5 }, { value: max + 5 }, { value: NaN }, { value: '1px; color: red' }, { value: '</style>' }, { value: Infinity }, 'x']) {
      expect(g.emit(g.normalize(bad))).toEqual({ [v]: render((g.normalize(bad) as { value: number }).value) });
    }
    for (const bad of ['1px; color: red', '</style><script>', 'url(x)']) {
      expect(JSON.stringify(g.emit(g.normalize({ value: bad })))).not.toContain(bad);
    }
  });

  it('is not a chain: it has no order, so no position and no step', () => {
    expect(g.chain).toBeUndefined();
  });
});

describe('numberGroup: no shift ladder, and `set` clamps', () => {
  const slice = defineGroupedSlice({ id: 'number-group-law', name: 'number group law', category: 'Containers', groups: { n: ratio } });
  type P = SlicePatch<typeof slice.groups>;

  it('a shift is a type error, as a patch and as a move', () => {
    // @ts-expect-error a number group is not a chain: identity or constant only
    const p: P = { n: shift(1) };
    // @ts-expect-error the shift move exists for chain groups only
    slice.moves.shift('n', 1);
    expect(p).toBeDefined();
  });

  it('the strict patch schema rejects a shift, and the parse boundary refuses it (it neither drops it nor returns the identity)', async () => {
    const jsonShift = fc.tuple(fc.integer({ min: -8, max: 8 }), fc.integer({ min: 0, max: 5 }), fc.integer({ min: 0, max: 5 }))
      .map(([by, a, b]) => ({ kind: 'shift', by, lo: Math.min(a, b), hi: Math.max(a, b) }));
    await fc.assert(
      fc.property(jsonShift, (s) => {
        expect(slice.theme.patchSchema!(z).safeParse({ n: s }).success).toBe(false);
        expect(() => slice.normalizePatch({ n: s })).toThrow();
        expect(() => slice.apply(slice.defaultState, { n: s } as unknown as P)).toThrow();
      }),
      groupCfg,
    );
  });

  it('the move `set` clamps: it compiles to the constant patch of the clamped value (N7)', () => {
    for (const [given, want] of [[2, 2], [1, 1], [3, 3], [99, 3], [-5, 1], [0.999999, 1], [3.000001, 3], [NaN, 1.75], [Infinity, 1.75], [-Infinity, 1.75]] as const) {
      expect(slice.compile([slice.moves.set('n', { value: given })]), `set ${given}`).toEqual({ n: setTo({ value: want }) });
    }
  });

  it('applying a set to a state gives the clamped value, and a later set wins', () => {
    const at = (ms: Parameters<typeof slice.compile>[0]) => slice.apply(slice.defaultState, slice.compile(ms)).n;
    expect(at([slice.moves.set('n', { value: 99 })])).toEqual({ value: 3 });
    expect(at([slice.moves.set('n', { value: 99 }), slice.moves.set('n', { value: 2 })])).toEqual({ value: 2 });
    expect(at([slice.moves.set('n', { value: 2 }), slice.moves.reset('n')])).toEqual(slice.defaultState.n);
    expect(slice.applyMoves(slice.defaultState, [slice.moves.set('n', { value: -4 })]).n).toEqual({ value: 1 });
  });

  it('a constant patch read from storage is clamped; a junk one is the default; the strict schema accepts only a valid one (N7)', () => {
    expect(slice.normalizePatch({ n: setTo({ value: 99 }) })).toEqual({ n: setTo({ value: 3 }) });
    expect(slice.normalizePatch({ n: setTo({ value: -1 }) })).toEqual({ n: setTo({ value: 1 }) });
    expect(slice.normalizePatch({ n: setTo({ value: NaN }) })).toEqual({ n: setTo({ value: 1.75 }) });
    const schema = slice.theme.patchSchema!(z);
    expect(schema.safeParse({ n: setTo({ value: 2 }) }).success).toBe(true);
    for (const bad of [99, -1, NaN, Infinity, '2']) expect(schema.safeParse({ n: setTo({ value: bad }) }).success, String(bad)).toBe(false);
    expect(schema.safeParse({ n: { value: 2 } }).success, 'a bare state in place of a patch').toBe(false);
    expect(schema.safeParse({ n: 2 }).success).toBe(false);
  });

  it('a sparse override emits the render of the clamped value, only its own variable', () => {
    const vars = slice.sparse(slice.defaultState, { n: setTo({ value: 99 }) });
    expect(vars).toEqual({ '--x-ratio': '3' });
    expect(slice.sparse(slice.defaultState, {})).toEqual({});
  });
});

describe('numberGroup: building a group', () => {
  const base = { var: '--x-b', kind: 'ratio', render: (n: number) => css.ratio(String(n)) } as const;

  it('a default outside [min, max], or min above max, is refused at build', () => {
    expect(() => numberGroup({ ...base, min: 1, max: 3, default: 3.5 })).toThrow();
    expect(() => numberGroup({ ...base, min: 1, max: 3, default: 0.5 })).toThrow();
    expect(() => numberGroup({ ...base, min: 3, max: 1, default: 2 })).toThrow();
    expect(() => numberGroup({ ...base, min: 1, max: 3, default: NaN })).toThrow();
  });

  it('a default on a bound, and a one-point range, build', () => {
    expect(numberGroup({ ...base, min: 1, max: 3, default: 1 }).defaultValue).toEqual({ value: 1 });
    expect(numberGroup({ ...base, min: 1, max: 3, default: 3 }).defaultValue).toEqual({ value: 3 });
    const point = numberGroup({ ...base, min: 2, max: 2, default: 2 });
    expect(point.normalize({ value: 99 })).toEqual({ value: 2 });
    expect(point.schema(z).safeParse({ value: 2 }).success).toBe(true);
    expect(point.schema(z).safeParse({ value: 2.1 }).success).toBe(false);
  });
});

describe('numberGroup: registration in the scans (Law B, zod injection)', () => {
  const file = path.join(__dirname, '..', 'theme', 'groups', 'numberGroup.ts');

  it('the file exists as the module the slices import', () => {
    expect(fs.existsSync(file)).toBe(true);
  });

  it('the group file holds no rem literal: every length is rendered by the caller (Law B scans theme/**) (N5)', () => {
    expect(scanRemLiterals(loadTs(), fs.readFileSync(file, 'utf8'), 'numberGroup.ts')).toEqual({});
  });

  it('the group file imports zod only as a type (the runtime slice path takes z by injection)', () => {
    expect(fs.readFileSync(file, 'utf8')).not.toMatch(/^import\s+(?!type\b)[^;]*from\s+['"]zod['"]/m);
  });

  it('the group file holds no unit of its own: no `px`, `rem`, `em`, `%` or `calc(` literal in an executable string', () => {
    const text = stripComments(fs.readFileSync(file, 'utf8'));
    expect(text).not.toMatch(/['"`][^'"`]*\d\s*(px|rem|em|ms|vh|vw|%)['"`]/);
    expect(text).not.toMatch(/calc\(/);
  });
});
