/**
 * LAWS.md T92 (a patch on a sum is fiberwise: the tag is invariant) and T91 (a shift on a sum's chain field only).
 * Spike #1307: the patch algebra of a sum group. A sum is not a chain (its fibers have chains of different lengths, so
 * `Chain.at(i)` cannot see the tag), so a patch acts PER FIBER: `id | const v | fiberwise(p)`, where `p` maps each tag to
 * a patch of that fiber's product, and a shift of a field is clamped by that fiber's own chain. Laws, over a synthetic
 * sum (a chain gap of a different length per case, an edge, a constant) and over the real Drawer header:
 *  - the tag is preserved by every non-const patch (and the value stays valid);
 *  - composition is fiberwise: `fiberwise(p) ; fiberwise(q) = fiberwise(t -> p_t ; q_t)`;
 *  - a constant on the left is evaluated through what follows, a constant on the right absorbs;
 *  - `canon` is fiberwise, idempotent, preserves the function, and a patch whose fibers are all id is id;
 *  - the action law `act(act(v, p), q) = act(v, then(p, q))`, over random patch sequences;
 *  - the schema accepts x if and only if `canon(x) = x` (and x is not id);
 *  - the type system refuses `shift` on a non-chain group and on a sum with no chain field in any fiber.
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import * as fc from 'fast-check';
import { sumGroup } from '../theme/groups/sumGroup';
import { constGroup } from '../theme/groups/constGroup';
import { spacingGroup } from '../theme/groups/spacingGroup';
import { edgeGroup } from '../theme/groups/edgeGroup';
import { css } from '../theme/cssKinds';
import { defineGroupedSlice, type GroupDefs, type GroupedSlice } from '../theme/groupedSlice';
import { deepEqual, keep, patchOps, setTo, shift, type PatchedGroup, type PatchOps, type SumPatch } from '../theme/patchAlgebra';
import { cardGrouped } from '../components/Card/CardSlice';
import { drawerGrouped } from '../components/Overlay/DrawerSlice';
import { GROUP_ARBS, edgeArb, spacingArb } from './testUtils/groupedSliceArbs';
import { rawFiberPatchArb } from './testUtils/patchArbs';

const cfg = { seed: 20261214, numRuns: 400 } as const;

// Fiber a: the gap chain has `none` plus 5 steps (6 positions); fiber b: 5 positions. The edge has no order.
const gapA = spacingGroup({ sites: { '--s-gap': [1, 2] }, none: true, defaultStep: 'none' });
const gapB = spacingGroup({ sites: { '--s-gap': [3] }, none: false, defaultStep: 'lg' });
const line = edgeGroup({ var: '--s-line', defaultValue: { line: 'solid', width: 'hairline' } });
const mode = sumGroup({
  tag: 'mode',
  defaultTag: 'a',
  cases: [
    { tag: 'a', fields: { gap: gapA, line, k: constGroup({ '--s-k': css.length('0') }) } },
    { tag: 'b', fields: { gap: gapB, line, k: constGroup({ '--s-k': css.length('9px') }) } },
  ],
});
// A sum with no chain field in any fiber.
const flat = sumGroup({
  tag: 'flat',
  defaultTag: 'a',
  cases: [
    { tag: 'a', fields: { line: edgeGroup({ var: '--f-line', defaultValue: { line: 'none' } }), k: constGroup({ '--f-k': css.length('0') }) } },
    { tag: 'b', fields: { line: edgeGroup({ var: '--f-line', defaultValue: { line: 'none' } }), k: constGroup({ '--f-k': css.length('1px') }) } },
  ],
});
const plainGap = spacingGroup({ sites: { '--t-gap': [1] }, none: true, defaultStep: 'none' });
const trial = defineGroupedSlice({ id: 'trial-sum', name: 'trial', category: 'Overlays', groups: { mode, flat, gap: plainGap } });

const header = drawerGrouped.groups.header;
type Any = Record<string, unknown>;

const SUMS = [
  {
    name: 'synthetic sum (gap chains of 6 and 5)',
    group: mode as unknown as { tag: string; defaultValue: unknown; cases: readonly { tag: string | boolean; fields: Record<string, unknown> }[]; patches: { ops: PatchOps<unknown, SumPatch<unknown>> }; normalize: (x: unknown) => unknown; schema: (z: unknown) => { safeParse: (x: unknown) => { success: boolean } } },
    value: fc.oneof(
      fc.record({ mode: fc.constant('a'), gap: spacingArb(true), line: edgeArb }),
      fc.record({ mode: fc.constant('b'), gap: spacingArb(false), line: edgeArb }),
    ) as fc.Arbitrary<unknown>,
  },
  {
    name: 'Drawer header (detached margin has no none)',
    group: header as unknown as never,
    value: GROUP_ARBS.drawer.header as fc.Arbitrary<unknown>,
  },
] as const;

describe.each(SUMS)('patch algebra of a sum: $name', ({ group, value }) => {
  const g = group as unknown as (typeof SUMS)[0]['group'];
  const ops = g.patches.ops;
  const tagKey = g.tag;
  const rawPatch = fc.oneof(
    fc.constant(keep),
    value.map((v) => setTo(v)),
    rawFiberPatchArb(g as never) as fc.Arbitrary<SumPatch<unknown>>,
    rawFiberPatchArb(g as never) as fc.Arbitrary<SumPatch<unknown>>,
  );
  const patch = rawPatch.map((p) => ops.canon(p));
  const fiberPatch = (rawFiberPatchArb(g as never) as fc.Arbitrary<SumPatch<unknown>>).map((p) => ops.canon(p));
  const sequence = fc.array(patch, { maxLength: 6 });
  const fold = (ps: SumPatch<unknown>[]) => ps.reduce((a, p) => ops.then(a, p), keep as SumPatch<unknown>);
  const key = (v: unknown) => String((v as Any)[tagKey]);

  it('the tag is invariant under every non-const patch, and the result is still a valid value', async () => {
    await fc.assert(fc.property(value, patch, (v, p) => {
      const r = ops.act(v, p) as Any;
      if (p.kind !== 'const') expect(r[tagKey]).toBe((v as Any)[tagKey]);
      expect(g.normalize(r)).toEqual(r);
      expect(g.schema(z).safeParse(r).success).toBe(true);
    }), cfg);
  });

  it('identity and associativity, structurally (one canonical form per function)', async () => {
    await fc.assert(fc.property(patch, patch, patch, (p, q, r) => {
      expect(ops.then(keep, p)).toEqual(p);
      expect(ops.then(p, keep)).toEqual(p);
      expect(ops.then(ops.then(p, q), r)).toEqual(ops.then(p, ops.then(q, r)));
    }), cfg);
  });

  it('action law over random patch sequences: acting one by one is acting by the fold; act(v, id) = v', async () => {
    await fc.assert(fc.property(value, sequence, (v, ps) => {
      expect(ops.act(v, keep)).toEqual(v);
      const stepwise = ps.reduce((cur, p) => ops.act(cur, p), v);
      expect(ops.act(v, fold(ps))).toEqual(stepwise);
    }), cfg);
  });

  it('composition is fiberwise: the fibers of then(p, q) are the field-wise compositions p_t ; q_t', async () => {
    await fc.assert(fc.property(fiberPatch, fiberPatch, (p, q) => {
      const r = ops.then(p, q);
      for (const c of g.cases) {
        const t = String(c.tag);
        const rows = [p, q].map((x) => ((x as { fibers?: Record<string, Record<string, never>> }).fibers ?? {})[t] ?? {});
        for (const [name, field] of Object.entries(c.fields)) {
          const f = patchOps<unknown>(field as PatchedGroup<unknown>);
          const want = f.then((rows[0][name] as never) ?? keep, (rows[1][name] as never) ?? keep);
          const got = (r as { fibers?: Record<string, Record<string, unknown>> }).fibers?.[t]?.[name] ?? keep;
          expect(got).toEqual(want);
        }
      }
    }), cfg);
  });

  it('a constant on the left is evaluated through what follows, in its own fiber; a constant on the right absorbs', async () => {
    await fc.assert(fc.property(value, fiberPatch, patch, (v, q, p) => {
      expect(ops.then(setTo(v), q)).toEqual(setTo(ops.act(v, q)));
      expect(ops.then(p, setTo(v))).toEqual(setTo(v));
      // evaluated in the fiber the constant's tag names, whatever the other fibers of q say
      const fibers = ((q as { fibers?: Record<string, unknown> }).fibers ?? {}) as Record<string, unknown>;
      if (!(key(v) in fibers)) expect(ops.act(v, q)).toEqual(v);
    }), cfg);
  });

  it('canon is idempotent, preserves the function, and a patch whose every fiber is id is id', async () => {
    await fc.assert(fc.property(value, rawPatch, (v, p) => {
      const c = ops.canon(p);
      expect(ops.canon(c)).toEqual(c);
      expect(ops.act(v, c)).toEqual(ops.act(v, p));
    }), cfg);
    const allId = { kind: 'fiber', fibers: Object.fromEntries(g.cases.map((c) => [String(c.tag), Object.fromEntries(Object.keys(c.fields).map((k) => [k, { kind: 'id' }]))])) };
    expect(ops.canon(allId as never)).toEqual(keep);
    expect(ops.canon({ kind: 'fiber', fibers: {} })).toEqual(keep);
    expect(ops.canon({ kind: 'fiber', fibers: Object.fromEntries(g.cases.map((c) => [String(c.tag), {}])) })).toEqual(keep);
  });

  it('parse never throws, is the identity on canonical forms, and yields canonical forms for anything', async () => {
    await fc.assert(fc.property(patch, (p) => { expect(ops.parse(JSON.parse(JSON.stringify(p)))).toEqual(p); }), cfg);
    await fc.assert(fc.property(fc.anything(), (x) => {
      const p = ops.parse(x);
      expect(ops.canon(p)).toEqual(p);
    }), cfg);
  });

  it('the schema accepts x if and only if canon(x) = x (and x is not the identity)', async () => {
    const schema = ops.schema(z);
    const junk = fc.oneof(fc.anything(), fc.constant({ kind: 'fiber', fibers: {} }), fc.constant({ kind: 'fiber', fibers: { nope: {} } }));
    await fc.assert(fc.property(fc.oneof(rawPatch, patch, junk), (x) => {
      const accepted = schema.safeParse(x).success;
      let normal = false;
      try {
        const k = (x as { kind?: unknown } | null)?.kind;
        normal = (k === 'const' || k === 'fiber') && deepEqual(ops.canon(x as SumPatch<unknown>), x);
      } catch {
        normal = false;
      }
      expect(accepted, JSON.stringify(x)).toBe(normal);
    }), { ...cfg, numRuns: 600 });
  });
});

describe('a shift on a sum acts per fiber, clamped by each fiber chain', () => {
  const ops = mode.patches.ops;
  const at = (m: string, step: string) => ({ mode: m, gap: { step }, line: { line: 'none' } }) as never;

  it('shift(by) on `gap` never reaches or leaves `none` (a fixed point), stops at xs in both fibers, and the tag never moves', () => {
    const p = mode.patches.shiftField('gap', -99);
    expect(ops.act(at('a', 'md'), p)).toMatchObject({ mode: 'a', gap: { step: 'xs' } });
    expect(ops.act(at('b', 'md'), p)).toMatchObject({ mode: 'b', gap: { step: 'xs' } });
    const up = mode.patches.shiftField('gap', 99);
    expect(ops.act(at('a', 'md'), up)).toMatchObject({ mode: 'a', gap: { step: 'xl' } });
    expect(ops.act(at('b', 'md'), up)).toMatchObject({ mode: 'b', gap: { step: 'xl' } });
    expect(ops.act(at('a', 'none'), mode.patches.shiftField('gap', 1))).toMatchObject({ gap: { step: 'none' } });
    expect(ops.act(at('a', 'none'), mode.patches.shiftField('gap', -1))).toMatchObject({ gap: { step: 'none' } });
  });

  it('a field that is not a chain (or does not exist) shifts nothing: the patch is the identity', () => {
    expect(mode.patches.shiftField('line', 1)).toEqual(keep);
    expect(mode.patches.shiftField('nope', 1)).toEqual(keep);
    expect(mode.patches.chainFields).toEqual([{ field: 'gap', axis: 'spacing' }]);
    expect(flat.patches.chainFields).toEqual([]);
  });

  it('a patch with only a detached entry moves the Drawer header when detached, leaves it attached, and keeps the tag', () => {
    const only = drawerGrouped.groups.header.patches.ops.canon({ kind: 'fiber', fibers: { true: { margin: shift(1) } } });
    const act = (v: unknown) => drawerGrouped.groups.header.patches.ops.act(v as never, only);
    expect(act({ detached: true, margin: 'md' })).toEqual({ detached: true, margin: 'lg' });
    expect(act({ detached: false, margin: 'md' })).toEqual({ detached: false, margin: 'md' });
    expect(act({ detached: false, margin: 'none' })).toEqual({ detached: false, margin: 'none' });
  });

  it('shift moves compile to fiberwise patches, and applying the compiled patch is applying the moves one by one', async () => {
    const { moves } = trial;
    const ms = [moves.shift('mode', 2, 'gap'), moves.shift('mode', -1, 'gap'), moves.shift('gap', 1)];
    const compiled = trial.compile(ms);
    expect(compiled.mode).toEqual(mode.patches.ops.then(mode.patches.shiftField('gap', 2), mode.patches.shiftField('gap', -1)));
    await fc.assert(fc.property(fc.constantFrom('a', 'b'), fc.constantFrom('none', 'xs', 'md', 'xl'), (m, step) => {
      const state = { mode: mode.normalize({ mode: m, gap: { step } }), flat: flat.defaultValue, gap: plainGap.defaultValue } as never;
      expect(trial.apply(state, compiled)).toEqual(trial.applyMoves(state, ms));
    }), cfg);
  });
});

describe('type level: shift needs a chain, or a sum with a chain field', () => {
  it('refuses shift on a non-chain group and on a sum with no chain field in any fiber', () => {
    // allowed: a chain group, and a chain field of a sum
    trial.moves.shift('gap', 1);
    trial.moves.shift('mode', 1, 'gap');
    // @ts-expect-error `line` is a field of `mode` but not a chain
    trial.moves.shift('mode', 1, 'line');
    // @ts-expect-error `flat` is a sum, but no fiber has a chain field
    trial.moves.shift('flat', 1, 'line');
    // @ts-expect-error a sum is not a chain group: it has no bare shift
    trial.moves.shift('mode', 1);
    // @ts-expect-error headerPaint is not a chain group
    cardGrouped.moves.shift('headerPaint', 1);
    // @ts-expect-error a bare shift patch is not a patch of a sum
    const bad: Parameters<typeof trial.apply>[1] = { mode: shift(1) };
    void bad;
    const ok: Parameters<typeof trial.apply>[1] = { mode: { kind: 'fiber', fibers: { a: { gap: shift(1) } } } };
    void ok;
    expect(trial.groups.mode.chain).toBeUndefined();
  });

  it('a shift on a sum the type forbids is refused (parse throws), never repaired or obeyed, when it arrives untrusted', () => {
    expect(() => mode.patches.ops.parse(shift(1))).toThrow();
    expect(() => mode.patches.ops.parse({ kind: 'shift', by: 1, lo: 0, hi: 3 })).toThrow();
  });
});

describe('the slice carries the sum patch end to end', () => {
  const slice = trial as unknown as GroupedSlice<GroupDefs>;
  it('compose and normalizePatch keep a canonical fiberwise patch, and the persistence schema accepts it through JSON', () => {
    const p = slice.compile([trial.moves.shift('mode', 1, 'gap') as never]);
    expect(slice.compose(p)).toEqual(p);
    expect(slice.normalizePatch(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(slice.theme.patchSchema!(z).safeParse(JSON.parse(JSON.stringify(p))).success).toBe(true);
  });
});
