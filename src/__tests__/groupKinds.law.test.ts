/**
 * Step 1b of #1308 (issue body, "The model", Values: "Kinds: `Css<K>` phantom kinds"; step 1 ruling 5: "Kinds flow
 * through every builder"). A variable has one kind, and no builder may erase it or let two owners of the same variable
 * disagree about it. The type errors are the test: `tsc` fails if a `@ts-expect-error` below stops being an error, or if
 * a positive line stops compiling. Laws: LAWS.md has no ID for the grouped-slice model yet (no register row mentions
 * kinds, patches or closed terms); the law is named by the issue body, "The model" / Values / Kinds.
 *
 * Where each expected kind comes from (never from the code under test):
 *  - `constGroup`: the kind of each value the caller passes (`css.length(..)` is `Css<'length'>`);
 *  - `roleFillGroup`: a surface role is painted, so its variable is a color (`Css<'color'>`; ruling 1b, surfaceRoleGroup docs);
 *  - `edgeGroup`: its variable is a border (`Css<'border'>`, the kind it already declares through `defineKindedGroup`);
 *  - `sumGroup`: every case emits the SAME variable set (issue body, Values), so a variable that two cases give different
 *    kinds is a type error, and a variable all cases agree on keeps that kind.
 *
 * Why the negatives are disagreement cases: a negative of the form "X is not kind K" holds trivially while the kind is
 * erased (the erased type is `string`, which is neither). A sum whose cases disagree compiles today, so its
 * `@ts-expect-error` is unused today; that is the failure for the right reason. The positive `Is<..>` lines are the other
 * half: they fail `tsc` today because the emit type is `string | null`.
 *
 * API choice: no new API. A builder's group must expose its kinds through the return type of `emit`
 * (`Record<V, Css<K> | null>`, as `KindedVars` already states for `defineKindedGroup`).
 */
import { describe, it, expect } from 'vitest';
import { constGroup, unitGroup, UNIT } from '../theme/groups/constGroup';
import { roleFillGroup } from '../theme/groups/surfaceRoleGroup';
import { edgeGroup } from '../theme/groups/edgeGroup';
import { sumGroup } from '../theme/groups/sumGroup';
import { css, type Css } from '../theme/cssKinds';

type EmitOf<G> = G extends { emit: (...a: never[]) => infer R } ? R : never;
type Is<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** The kind of variable `V` of group `G`, `null` (not written) left out. */
type Emitted<G, V extends string> = Exclude<EmitOf<G>[V & keyof EmitOf<G>], null>;

const lengthConst = constGroup({ '--k-x': css.length('1px') });
const lengthConst2 = constGroup({ '--k-x': css.length('2px') });
const colorConst = constGroup({ '--k-x': css.color('red') });
const fill = roleFillGroup({ var: '--k-x', field: 'paint', options: { none: 'none', tone: 'container' }, defaultOption: 'none' });
const edge = edgeGroup({ var: '--k-x', defaultValue: { line: 'none' } });

// ---- positive: each builder keeps the kind of the variable it owns (these fail `tsc` while the kind is erased) ----
export const constKeepsLength: Is<Emitted<typeof lengthConst, '--k-x'>, Css<'length'>> = true;
export const constKeepsColor: Is<Emitted<typeof colorConst, '--k-x'>, Css<'color'>> = true;
export const roleFillKeepsColor: Is<Emitted<typeof fill, '--k-x'>, Css<'color'>> = true;
export const edgeKeepsBorder: Is<Emitted<typeof edge, '--k-x'>, Css<'border'>> = true;

// A constant with two variables keeps each variable's own kind.
const mixed = constGroup({ '--k-a': css.length('1px'), '--k-b': css.color('red') });
export const mixedA: Is<Emitted<typeof mixed, '--k-a'>, Css<'length'>> = true;
export const mixedB: Is<Emitted<typeof mixed, '--k-b'>, Css<'color'>> = true;

// ---- sum: cases that agree on a variable's kind compile, and the sum keeps that kind ----------------------------
const agreeLength = sumGroup({ tag: 't', cases: [{ tag: 'a', fields: { x: lengthConst } }, { tag: 'b', fields: { x: lengthConst2 } }], defaultTag: 'a' });
export const sumKeepsLength: Is<Emitted<typeof agreeLength, '--k-x'>, Css<'length'>> = true;
const agreeColor = sumGroup({ tag: 't', cases: [{ tag: 'a', fields: { x: colorConst } }, { tag: 'b', fields: { x: fill } }], defaultTag: 'a' });
export const sumKeepsColor: Is<Emitted<typeof agreeColor, '--k-x'>, Css<'color'>> = true;

// ---- sum: cases that disagree on a variable's kind do not compile (these `@ts-expect-error` are unused while kinds are erased) ----
// @ts-expect-error '--k-x' is a length in one case and a color in the other
export const lengthVsColor = sumGroup({ tag: 't', cases: [{ tag: 'a', fields: { x: lengthConst } }, { tag: 'b', fields: { x: colorConst } }], defaultTag: 'a' });
// @ts-expect-error '--k-x' is a color (a role fill) in one case and a length in the other
export const fillVsLength = sumGroup({ tag: 't', cases: [{ tag: 'a', fields: { x: fill } }, { tag: 'b', fields: { x: lengthConst } }], defaultTag: 'a' });
// @ts-expect-error '--k-x' is a border (an edge) in one case and a color (a role fill) in the other
export const edgeVsFill = sumGroup({ tag: 't', cases: [{ tag: 'a', fields: { x: edge } }, { tag: 'b', fields: { x: fill } }], defaultTag: 'a' });
// @ts-expect-error '--k-x' is a border (an edge) in one case and a length (a constant) in the other
export const edgeVsConst = sumGroup({ tag: 't', cases: [{ tag: 'a', fields: { x: edge } }, { tag: 'b', fields: { x: lengthConst } }], defaultTag: 'a' });

describe('groupKinds: a kind is a cast, so emission is unchanged', () => {
  it('each builder still writes exactly the strings it was given, and unitGroup writes none', () => {
    expect(lengthConst.emit(UNIT)).toEqual({ '--k-x': '1px' });
    expect(mixed.emit(UNIT)).toEqual({ '--k-a': '1px', '--k-b': 'red' });
    expect(unitGroup().emit(UNIT)).toEqual({});
    expect(agreeLength.emit(agreeLength.defaultValue)).toEqual({ '--k-x': '1px' });
    expect(Object.keys(edge.emit({ line: 'none' }))).toEqual(['--k-x']);
  });
});
