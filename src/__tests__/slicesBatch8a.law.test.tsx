/**
 * LAWS.md T113 (each group's descriptor agrees with its `normalize`, schema and variables).
 * #1308 step 8, batch 8a: group descriptors. Every group builder exposes readonly metadata, enough to derive an editor
 * control with no knowledge of the slice.
 *
 * Contract: the step 8 rulings (D1: no new `@property` registrations; D2: labels, ordering and overrides live in an
 * editor-only table, widget type and options derive from the group, no label text on groups; D3: groups with no control
 * today stay hidden; D4: the palette stays one group) and the batch 8a brief. Laws applied: none of `LAWS.md` changes;
 * the new law is "a group's descriptor agrees with its own `normalize`, `schema` and `vars`".
 * Oracles: `normalize`/`schema`/`chain` of the same group (agreement laws); the valid-value tables the earlier batches
 * wrote (`testUtils/groupedSliceArbs.ts`, completeness); `fixtures/kindsPre1308s8a.json` (the `css.<kind>` call that built
 * each value at e79e680, see its generator).
 *
 * SPECIFIED SHAPE (the test author's API choices; types in `testUtils/slicesBatch8a.ts`):
 *  - `group.kinds: Readonly<Record<V, VarKind>>`, keys exactly `vars`;
 *  - `group.control`, plain JSON data, one of
 *      `{type:'choice', field, options}`   choiceGroup, roleFillGroup
 *      `{type:'step', field, values}`      stepGroup, spacingGroup, scaleGroup, blurGroup, shadowGroup, mapStep; `values`
 *                                          are the chain positions in chain order, `none` (where legal) first
 *      `{type:'number', field, min, max}`  numberGroup
 *      `{type:'edge', widths}`             edgeGroup
 *      `{type:'sum', tag, cases:[{tag, fields:{name: control}}]}`  sumGroup, one entry per case and field, units included
 *      `{type:'tier', values}`             tierGroup (the base modes; the tiers are the viewport's)
 *      `{type:'unit'}`                     constGroup, unitGroup
 *      `{type:'custom'}`                   a bare `defineGroup` / `defineKindedGroup`: the editor's table supplies it
 *    `field` is the value's key, or `null` when the value is the bare thing (`leafGroup`);
 *  - a bare `defineGroup` has kind `other` for each variable; `defineKindedGroup` has its declared kinds.
 *
 * SIZE AND TREE-SHAKING: the budgets stay (10800 for nothing used, 27000 for Button only; measured 10257 and 26240 before
 * this batch, so 543 and 760 bytes free). Descriptors ship with every component, so expect field names, option lists
 * already in the closures, and short kind strings: a few hundred bytes gzipped at most. Reuse the arrays and `vars` the
 * builders already hold. No label text, and no module-scope call that is not `/* @__PURE__ *\/`.
 *
 * DOUBTS (rulings assumed; the arbiter confirms or amends):
 *  A1 the five bare groups (drawer size and placement, animation motion, table stripes, shadow mode) are `custom`, so
 *     their widgets come from the editor table, not from the group. D2 read strictly would need them to declare controls.
 *  A2 a `constGroup` value carries no kind at run time, so the builder needs kinds from its call sites (signature not
 *     specified here). Only the built-in slices check them; a synthetic constGroup's kinds are not asserted.
 *  A3 names `kinds` and `control` are the test author's.
 *  A4 the kind fixture has no mark for blur sizes, margins, radii, `padding-xs`, the toast accent width and the Kbd edge
 *     (built without a `css.<kind>` call); they are listed below as `length`.
 *  A5 the baseline takes about 80 s on its own: one editor mount per section and state, every option of every select.
 *  A6 the baseline cannot see a control that emits on reselecting its current value: Base UI reports no change.
 *
 * MUTATION PROOFS (plausible misreadings, and the law that catches each):
 *  M1  a step descriptor without `none`, or with it for a group that has none -> "chain order", "completeness".
 *  M2  `values` sorted differently from the chain -> "chain order", the baseline.
 *  M3  number bounds off (slider range used as the group's range) -> "a value outside is rejected".
 *  M4  `kinds` missing the mapStep variable -> "kinds cover exactly vars".
 *  M5  a leafGroup keeping the inner `field` -> "completeness", "builders".
 *  M6  sum descriptor dropping a case or field -> "the sum mirrors its cases".
 *  M7  label text put on a descriptor or group -> "no labels".
 *  M8  a constGroup kind guessed as `other` -> "kinds agree with the frozen kinds".
 *  M9  an editor option label, order or emitted patch changed -> the baseline.
 *  M10 a conditional control always shown (Accordion edge under `ghost`) -> the baseline.
 *
 * MUTATION RUN AT e79e680 (src reverted after; only the laws that pass today can see a mutant):
 *  caught: M7 (`const label` in `choiceGroup`: "no group source names a label"), M9 (two Tooltip theme options swapped:
 *  baseline `tooltip, default`; the Drawer floating header turning `none` into `sm`: baseline `drawer, default`, `fill`,
 *  `extentXl`), M10 (the Accordion edge control hidden under `bordered` too: baseline `accordion, borderedSolid`).
 *  NOT RUN: M1 to M6 and M8. Their laws need the descriptors; the arbiter plants them once they exist.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { z } from 'zod';
import kindsFixture from './fixtures/kindsPre1308s8a.json';
import { defineGroup, defineKindedGroup } from '../theme/groupedSlice';
import { css } from '../theme/cssKinds';
import { choiceGroup } from '../theme/groups/choiceGroup';
import { constGroup, unitGroup } from '../theme/groups/constGroup';
import { edgeGroup } from '../theme/groups/edgeGroup';
import { mapStep } from '../theme/groups/mapStep';
import { numberGroup } from '../theme/groups/numberGroup';
import { scaleGroup } from '../theme/groups/scaleGroup';
import { spacingGroup } from '../theme/groups/spacingGroup';
import { stepGroup } from '../theme/groups/stepGroup';
import { blurGroup } from '../theme/groups/blurGroup';
import { shadowGroup } from '../theme/groups/shadowGroup';
import { roleFillGroup } from '../theme/groups/surfaceRoleGroup';
import { leafGroup, sumGroup } from '../theme/groups/sumGroup';
import { tierGroup } from '../theme/groups/tierGroup';
import {
  builtInGroups,
  canon,
  controlOf,
  DOMAINS,
  hasNumber,
  kindsOf,
  valuesOf,
  VAR_KINDS,
  type Control,
  type DescribedGroup,
} from './testUtils/slicesBatch8a';

const GROUPS = builtInGroups();
const name = (g: { id: string; group: string }) => `${g.id}.${g.group}`;
const CASES = GROUPS.map((g) => [name(g), g] as const);

const CUSTOM = ['animation.motion', 'drawer.placement', 'drawer.size', 'shadow.mode', 'table.stripes'];
const UNMARKED_LENGTHS = /^--ai-(margin-(gap|xs|sm|md|lg|xl)|radius-(sm|md|lg|xl)|padding-xs|.*-blur(-size)?|scrollarea-fade-size|toast-accent-width|kbd-border-bottom-width)$/;

const accepts = (g: DescribedGroup, v: unknown) => g.schema(z).safeParse(v).success;
const normal = (g: DescribedGroup, v: unknown, where: string) => {
  expect(accepts(g, v), `${where}: the schema rejects ${canon(v)}`).toBe(true);
  expect(canon(g.normalize(v)), `${where}: ${canon(v)} is not a fixed point of normalize`).toBe(canon(v));
};
const abnormal = (g: DescribedGroup, v: unknown, where: string) => {
  expect(accepts(g, v), `${where}: the schema accepts ${canon(v)}`).toBe(false);
  expect(canon(g.normalize(v)), `${where}: ${canon(v)} is normal`).not.toBe(canon(v));
};

/** Values just outside what a control can produce, from the descriptor alone. */
function outsideOf(control: Control): unknown[] {
  const at = (field: string | null, v: unknown) => (field === null ? v : { [field]: v });
  switch (control.type) {
    case 'choice':
      return [at(control.field, '__none_of_these__')];
    case 'step':
      return ['__nope__', 'none', 'xs', 'sm', 'md', 'lg', 'xl'].filter((s) => !control.values.includes(s)).map((s) => at(control.field, s));
    case 'number':
      return [at(control.field, control.min - 0.001), at(control.field, control.max + 0.001)];
    case 'edge':
      return [{ line: 'solid', width: '__nope__' }, { line: 'solid', width: 'none' }, { line: '__nope__' }];
    case 'tier':
      return [{ base: '__nope__' }];
    case 'sum': {
      const inCases = control.cases.flatMap((c) =>
        Object.entries(c.fields).flatMap(([field, f]) => {
          if (f.type === 'unit') return [];
          const good = valuesOf({ ...control, cases: [c] })[0] as Record<string, unknown>;
          return outsideOf(f).map((bad) => ({ ...good, [field]: bad }));
        }),
      );
      return [{ [control.tag]: '__nope__' }, ...inCases];
    }
    case 'unit':
      return [{ extra: 1 }];
    case 'custom':
      return [];
  }
}

/** The descriptor of one group agrees with the group. */
function agrees(g: DescribedGroup, where: string) {
  const control = controlOf(g, where);
  expect(JSON.parse(JSON.stringify(control)), `${where}: the descriptor is plain data`).toEqual(control);
  const kinds = kindsOf(g, where);
  expect(Object.keys(kinds).sort(), `${where}: kinds cover exactly vars`).toEqual([...g.vars].sort());
  for (const k of Object.values(kinds)) expect(VAR_KINDS, where).toContain(k);
  if (control.type === 'custom') return;
  const values = valuesOf(control);
  expect(values.length, `${where}: a descriptor lists something`).toBeGreaterThan(0);
  for (const v of values) {
    normal(g, v, where);
    expect(Object.keys(g.emit(v)).sort(), where).toEqual([...g.vars].sort());
  }
  for (const v of outsideOf(control)) abnormal(g, v, where);
}

/** A `step` descriptor lists the chain, in order. */
function followsChain(g: DescribedGroup, where: string) {
  const control = controlOf(g, where);
  if (control.type === 'step') {
    const chain = g.chain as { size: number; at: (i: number) => unknown } | undefined;
    expect(chain, `${where}: a step descriptor needs a chain`).toBeDefined();
    expect(control.values.length, `${where}: chain size`).toBe(chain!.size);
    control.values.forEach((v, i) => expect(canon(chain!.at(i)), `${where}: position ${i}`).toBe(canon(control.field === null ? v : { [control.field]: v })));
  } else if (control.type !== 'custom') {
    expect(g.chain, `${where}: a chain group is a step control`).toBeUndefined();
  }
}

describe('8a-1: every group of every built-in slice carries a descriptor', () => {
  it('finds the groups', () => {
    expect(GROUPS.length).toBeGreaterThan(80);
  });

  it.each(CASES)('%s: the descriptor agrees with schema, normalize and vars', (where, { def }) => agrees(def, where));

  it.each(CASES)('%s: chain order', (where, { def }) => followsChain(def, where));

  it('only the bare groups are custom', () => {
    expect(GROUPS.filter((g) => controlOf(g.def, name(g)).type === 'custom').map(name).sort()).toEqual(CUSTOM);
  });

  it.each(CASES)('%s: completeness, the descriptor produces every valid value and no other', (where, { id, group, def }) => {
    const control = controlOf(def, where);
    if (control.type === 'custom' || control.type === 'unit' || control.type === 'tier') return;
    const domain = DOMAINS[id]?.[group];
    if (!domain) throw new Error(`${where}: no valid-value table (a new group needs one)`);
    if (hasNumber(control)) {
      // a number is a range, not a list: every listed value is valid
      for (const v of domain) normal(def, v, where);
      return;
    }
    expect([...new Set(valuesOf(control).map(canon))].sort()).toEqual([...new Set(domain.map(canon))].sort());
  });

  it('the four viewport families are tier controls over none and the five steps', () => {
    const tiers = GROUPS.filter((g) => controlOf(g.def, name(g)).type === 'tier');
    expect(tiers.map(name).sort()).toEqual(['margin.mode', 'padding.mode', 'radius.mode']);
    for (const g of tiers) expect((g.def.control as unknown as { values: string[] }).values).toEqual(['none', 'xs', 'sm', 'md', 'lg', 'xl']);
  });

  it.each(CASES.filter(([, g]) => g.def.cases))('%s: the sum mirrors its cases', (where, { def }) => {
    const control = controlOf(def, where) as Extract<Control, { type: 'sum' }>;
    expect(control.type).toBe('sum');
    expect(control.tag).toBe((def as unknown as { tag: string }).tag);
    expect(control.cases.map((c) => c.tag)).toEqual(def.cases!.map((c) => c.tag));
    control.cases.forEach((c, i) => {
      const source = def.cases![i].fields;
      expect(Object.keys(c.fields)).toEqual(Object.keys(source));
      for (const [field, f] of Object.entries(c.fields)) {
        expect(f, `${where} ${String(c.tag)}.${field}`).toEqual(controlOf(source[field], `${where}.${field}`));
        followsChain(source[field], `${where} ${String(c.tag)}.${field}`);
      }
    });
  });
});

describe('8a-2: kinds', () => {
  const frozen = kindsFixture as Record<string, string>;
  const expected = (v: string) => frozen[v] || (UNMARKED_LENGTHS.test(v) ? 'length' : undefined);

  it('the frozen table is whole', () => {
    expect(Object.keys(frozen).length).toBeGreaterThan(150);
    expect(Object.keys(frozen).filter((v) => !expected(v))).toEqual([]);
  });

  it.each(CASES)('%s: kinds agree with the frozen kinds', (where, { def }) => {
    expect(kindsOf(def, where)).toEqual(Object.fromEntries(def.vars.map((v) => [v, expected(v)])));
  });
});

const words = fc.uniqueArray(fc.stringMatching(/^[a-z]{1,8}$/), { minLength: 1, maxLength: 5 }) as fc.Arbitrary<[string, ...string[]]>;
const field = fc.stringMatching(/^f[a-z]{0,6}$/);
const described = (g: unknown) => g as DescribedGroup;
const check = (g: unknown, control: Control, kinds: Record<string, string>) => {
  const d = described(g);
  expect(controlOf(d, 'synthetic')).toEqual(control);
  expect(kindsOf(d, 'synthetic')).toEqual(kinds);
  agrees(d, 'synthetic');
  followsChain(d, 'synthetic');
};

describe('8a-3: every builder describes what it was given, whatever it was given', () => {
  it('choiceGroup', async () => {
    await fc.assert(
      fc.property(field, words, (f, options) => {
        const g = choiceGroup({ field: f, vars: { '--ai-x': 'other' }, options, defaultOption: options[0], emit: (o) => ({ '--ai-x': css.other(o) }) });
        check(g, { type: 'choice', field: f, options }, { '--ai-x': 'other' });
      }),
      { numRuns: 40, seed: 8 },
    );
  });

  it('roleFillGroup', () => {
    const g = roleFillGroup({ var: '--ai-x', field: 'fill', options: { off: 'none', raised: 'level-2' }, defaultOption: 'off' });
    check(g, { type: 'choice', field: 'fill', options: ['off', 'raised'] }, { '--ai-x': 'color' });
  });

  it('numberGroup, one variable and several', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -50, max: 50 }), fc.integer({ min: 1, max: 50 }), (min, width) => {
        const bounds = { min, max: min + width, default: min };
        const one = numberGroup({ var: '--ai-x', kind: 'ratio', ...bounds, render: (n) => css.ratio(String(n)) });
        check(one, { type: 'number', field: 'value', min, max: min + width }, { '--ai-x': 'ratio' });
        const two = numberGroup({ vars: { '--ai-x': 'time', '--ai-y': 'alpha' }, ...bounds, render: (n) => ({ '--ai-x': css.time(`${n}s`), '--ai-y': css.alpha('1') }) });
        check(two, { type: 'number', field: 'value', min, max: min + width }, { '--ai-x': 'time', '--ai-y': 'alpha' });
      }),
      { numRuns: 25, seed: 8 },
    );
  });

  const LADDERS = { size3: ['sm', 'md', 'lg'], size4: ['sm', 'md', 'lg', 'xl'], size5: ['xs', 'sm', 'md', 'lg', 'xl'] } as const;
  const rungs = (ladder: keyof typeof LADDERS, none: boolean) => [...(none ? ['none'] : []), ...LADDERS[ladder]];

  it.each(['size3', 'size4', 'size5'] as const)('spacingGroup and scaleGroup on %s, with and without none', (ladder) => {
    for (const none of [true, false]) {
      const spacing = spacingGroup({ sites: { '--ai-x': [1], '--ai-y': [2] }, none, ladder, defaultStep: 'md' });
      check(spacing, { type: 'step', field: 'step', values: rungs(ladder, none) }, { '--ai-x': 'length', '--ai-y': 'length' });
      const scale = scaleGroup({ sites: { '--ai-x': { domain: 'control', factors: [1] } }, none, ladder, defaultStep: 'md' });
      check(scale, { type: 'step', field: 'step', values: rungs(ladder, none) }, { '--ai-x': 'length' });
    }
  });

  it('stepGroup, blurGroup, shadowGroup, mapStep', () => {
    for (const none of [true, false]) {
      for (const ladder of ['size3', 'size5'] as const) {
        const g = stepGroup({ var: '--ai-x', kind: 'alpha', ladder, none, defaultStep: 'md', render: (s) => css.alpha(s) });
        check(g, { type: 'step', field: 'step', values: rungs(ladder, none) }, { '--ai-x': 'alpha' });
        const mapped = mapStep(g as never, { var: '--ai-y', kind: 'length', f: (s) => css.length(s) });
        check(mapped, { type: 'step', field: 'step', values: rungs(ladder, none) }, { '--ai-x': 'alpha', '--ai-y': 'length' });
      }
    }
    check(blurGroup({ var: '--ai-x', factor: 1 }), { type: 'step', field: 'step', values: rungs('size3', true) }, { '--ai-x': 'length' });
    check(shadowGroup({ var: '--ai-x', layers: [[1, 2, 0, 0.3]] }), { type: 'step', field: 'step', values: rungs('size3', true) }, { '--ai-x': 'shadow' });
  });

  it('edgeGroup', () => {
    const g = edgeGroup({ var: '--ai-x', defaultValue: { line: 'none' } });
    const control = controlOf(described(g), 'edge') as Extract<Control, { type: 'edge' }>;
    expect(control.type).toBe('edge');
    expect([...control.widths].sort()).toEqual(['hairline', 'lg', 'md', 'sm', 'xl', 'xs']);
    check(g, control, { '--ai-x': 'border' });
  });

  it('tierGroup', () => {
    const g = tierGroup({ vars: { '--ai-x': 'length' }, emit: (m) => ({ '--ai-x': css.length(m) }) });
    check(g, { type: 'tier', values: ['none', 'xs', 'sm', 'md', 'lg', 'xl'] }, { '--ai-x': 'length' });
  });

  it('leafGroup: the value is the bare field, the descriptor the same', () => {
    const inner = spacingGroup({ sites: { '--ai-x': [1] }, none: true, defaultStep: 'md' });
    check(leafGroup(inner, 'step'), { type: 'step', field: null, values: rungs('size5', true) }, { '--ai-x': 'length' });
    const choice = choiceGroup({ field: 'tone', vars: { '--ai-x': 'color' }, options: ['a', 'b'], defaultOption: 'a', emit: (o) => ({ '--ai-x': css.color(o) }) });
    check(leafGroup(choice, 'tone'), { type: 'choice', field: null, options: ['a', 'b'] }, { '--ai-x': 'color' });
    const number = numberGroup({ var: '--ai-x', kind: 'length', min: 0, max: 4, default: 0, render: (n) => css.length(`${n}px`) });
    check(leafGroup(number, 'value'), { type: 'number', field: null, min: 0, max: 4 }, { '--ai-x': 'length' });
  });

  it('sumGroup', () => {
    const step = spacingGroup({ sites: { '--ai-x': [1] }, none: false, defaultStep: 'md' });
    const g = sumGroup({
      tag: 'kind',
      defaultTag: 'on',
      cases: [
        { tag: 'on', fields: { size: leafGroup(step, 'step') } },
        { tag: 'off', fields: { fixed: constGroup({ '--ai-x': css.length('0') }) } },
      ],
    });
    const control = controlOf(described(g), 'sum');
    expect(control).toEqual({
      type: 'sum',
      tag: 'kind',
      cases: [
        { tag: 'on', fields: { size: { type: 'step', field: null, values: rungs('size5', false) } } },
        { tag: 'off', fields: { fixed: { type: 'unit' } } },
      ],
    });
    check(g, control, { '--ai-x': 'length' });
  });

  it('constGroup and unitGroup are unit controls', () => {
    expect(controlOf(described(constGroup({ '--ai-x': css.length('0') })), 'const')).toEqual({ type: 'unit' });
    check(unitGroup(), { type: 'unit' }, {});
  });

  it('a bare group is custom: defineGroup at kind other, defineKindedGroup at its declared kinds', () => {
    const rest = { defaultValue: null, normalize: () => null, schema: (x: typeof z) => x.null() };
    const plain = defineGroup({ ...rest, vars: ['--ai-x'], emit: () => ({ '--ai-x': 'a' }) });
    expect(controlOf(described(plain), 'defineGroup')).toEqual({ type: 'custom' });
    expect(kindsOf(described(plain), 'defineGroup')).toEqual({ '--ai-x': 'other' });
    const kinded = defineKindedGroup({ ...rest, vars: { '--ai-x': 'time' }, emit: () => ({ '--ai-x': css.time('1s') }) });
    expect(controlOf(described(kinded), 'defineKindedGroup')).toEqual({ type: 'custom' });
    expect(kindsOf(described(kinded), 'defineKindedGroup')).toEqual({ '--ai-x': 'time' });
  });
});

describe('8a-4: no labels on groups (D2)', () => {
  const sources = import.meta.glob(['../theme/groups/*.ts', '../theme/groupedSlice.ts'], { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

  it('no group source names a label or a tooltip', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(10);
    for (const [file, text] of Object.entries(sources)) {
      expect(text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), file).not.toMatch(/\b(labels?|tooltip)\b/i);
    }
  });

  it('no descriptor or group carries text for people', () => {
    const banned = new Set(['label', 'labels', 'title', 'tooltip', 'description', 'help']);
    const keys = (x: unknown): string[] => (x && typeof x === 'object' ? Object.entries(x).flatMap(([k, v]) => [k, ...keys(v)]) : []);
    for (const g of GROUPS) {
      expect([...Object.keys(g.def), ...keys(controlOf(g.def, name(g)))].filter((k) => banned.has(k)), name(g)).toEqual([]);
    }
  });
});
