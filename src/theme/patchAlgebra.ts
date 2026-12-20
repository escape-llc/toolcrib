import type { z, ZodType } from 'zod';

/** The zod namespace, injected into every schema builder so this runtime path never imports zod (tree-shaking). */
export type Zod = typeof z;

/**
 * The patch algebra of one group. A group's patch is an element of a submonoid of `End(G)` under
 * composition: the identity, every constant, and, for a group whose value is a position on a finite chain,
 * the clamped shifts. `last` (right-biased replacement) is exactly `{ id } U { const v }`, so replacement is the
 * special case, not a separate mechanism.
 *
 * Composition is written in diagrammatic order, like `fold.ts`: `then(f, g)` applies `f` first, then `g`.
 *
 * Laws (see src/__tests__/patchAlgebra.law.property.test.ts):
 *  - `then` is associative with `id` as identity, on canonical forms;
 *  - `act(act(g, p), q) = act(g, then(p, q))`;
 *  - `canon` is idempotent and preserves the function a patch denotes;
 *  - clamped shifts are closed under composition: `composeShift` below.
 *
 * Pure: no React, no module-scope side effects.
 */

/** A group whose value is a position on a finite chain `0 .. size-1` (a step ladder). */
export interface Chain<G> {
  readonly size: number;
  /** `densityShift` moves every `spacing` chain; a `step` chain is any other ladder-driven group. */
  readonly axis: 'spacing' | 'step';
  /**
   * An adjoined fixed point (a deliberate `none`): the value is `1 + C`, the point plus a chain `C`, not a longer chain.
   * It sits at position 0; every shift fixes it and acts on `C` (positions `1 .. size-1`), clamped inside `C`, so a
   * relative move never creates or destroys it. A constant may still set it.
   */
  readonly point?: 0;
  /** Position of a VALID value. */
  index(g: G): number;
  /** The value at a position in `0 .. size-1`. */
  at(i: number): G;
}

export interface IdPatch {
  readonly kind: 'id';
}
export interface ConstPatch<G> {
  readonly kind: 'const';
  readonly value: G;
}
/** `x -> min(hi, max(lo, x + by))` on chain positions. `lo`/`hi` may be +-Infinity before normalizing. */
export interface ShiftPatch {
  readonly kind: 'shift';
  readonly by: number;
  readonly lo: number;
  readonly hi: number;
}

/** The patch of a group with no order: the identity, or a constant. */
export type Patch<G> = IdPatch | ConstPatch<G>;
/** The patch of a chain group: the above, plus clamped shifts. Only chain groups may carry `shift`. */
export type ChainPatch<G> = Patch<G> | ShiftPatch;

/**
 * A patch of a sum group, applied per fiber: `tag -> field -> that field's patch`, so the tag is invariant. A shift
 * of a field is clamped by THAT fiber's chain. Canonical: no id field, no empty fiber, and no fibers at all is `id`.
 */
export interface FiberPatch {
  readonly kind: 'fiber';
  readonly fibers: Readonly<Record<string, Readonly<Record<string, ChainPatch<unknown>>>>>;
}
/** The patch of a sum group: the identity, a constant, or a fiberwise patch. Never a bare shift (a sum is not a chain). */
export type SumPatch<G> = Patch<G> | FiberPatch;

/** What a sum group offers to the slice: its patch algebra, the shift of one field, and the chain fields it can shift. */
export interface SumPatches<G> {
  readonly ops: PatchOps<G, SumPatch<G>>;
  /** `shift(by)` on `field`, in every fiber that has `field` as a chain; the identity when no fiber does. */
  shiftField(field: string, by: number): SumPatch<G>;
  readonly chainFields: readonly { readonly field: string; readonly axis: Chain<unknown>['axis'] }[];
}

/** The identity patch: the theme's own value. */
export const keep: IdPatch = { kind: 'id' };
/**
 * The constant patch: replace the group with `value`, whatever the theme has.
 * @barrelExport
 */
export const setTo = <const G>(value: G): ConstPatch<G> => ({ kind: 'const', value });
/**
 * One step roomier (or tighter, when negative) than whatever the theme has, clamped to the ladder.
 * Usable in an instance's `overrides`: `overrides={{ spacing: shift(+1) }}`.
 * @barrelExport
 */
export const shift = (by: number, lo = -Infinity, hi = Infinity): ShiftPatch => ({ kind: 'shift', by, lo, hi });

/**
 * The closed form of composing two clamped shifts, `f` first then `g`, over unbounded integers:
 * `clamp(clamp(x + a1, l1, u1) + a2, l2, u2) = clamp(x + a1 + a2, clamp(l1 + a2, l2, u2), clamp(u1 + a2, l2, u2))`.
 * Requires `l1 <= u1` and `l2 <= u2`; the result keeps `l <= u` because clamping is monotone.
 */
export function composeShift(f: ShiftPatch, g: ShiftPatch): ShiftPatch {
  const clampG = (v: number) => Math.min(g.hi, Math.max(g.lo, v));
  return { kind: 'shift', by: f.by + g.by, lo: clampG(f.lo + g.by), hi: clampG(f.hi + g.by) };
}

/** The shift as a function on integers. */
export const evalShift = (s: ShiftPatch, x: number): number => Math.min(s.hi, Math.max(s.lo, x + s.by));

export interface PatchOps<G, P = ChainPatch<G>> {
  /** The action of a patch on a valid value. */
  act(value: G, patch: P): G;
  /** `then(p, q)`: `p` first, then `q`; returns the canonical form. */
  then(p: P, q: P): P;
  /** The canonical form: same function, one representation. */
  canon(p: P): P;
  /** Untrusted input to a canonical patch; anything unreadable is the identity. Throws on a shift on a group that has no chain (it is not repaired). */
  parse(input: unknown): P;
  /** Strict schema of exactly the canonical, non-identity patches (`id` is "group absent"). A builder: no zod call at import. */
  schema(z: Zod): ZodType<P>;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Structural equality of JSON-like values, key order ignored. */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  if (isRecord(a) && isRecord(b)) {
    const ka = Object.keys(a).filter((k) => a[k] !== undefined);
    const kb = Object.keys(b).filter((k) => b[k] !== undefined);
    return ka.length === kb.length && ka.every((k) => deepEqual(a[k], b[k]));
  }
  return false;
}

/**
 * A shift is an element of the patch monoid of a chain (or `1 + C`) only, and fiberwise on a sum's chain field. On any other
 * group it is not a patch at all, so every operation refuses it by throwing, never by reading it as the identity.
 */
export function refuseShift(): never {
  throw new Error('a shift is defined only on a chain group (or on a sum\'s chain field), not on this group');
}
/** `true` for a value that is, or claims to be, a shift patch. */
export const isShiftLike = (p: unknown): boolean => isRecord(p) && p.kind === 'shift';

const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x);
const isBound = (x: unknown): x is number => isInt(x) || x === Infinity || x === -Infinity;

/** What a group must offer to have patches. */
export interface PatchedGroup<G> {
  readonly normalize: (input: unknown) => G;
  readonly schema: (z: Zod) => ZodType<G>;
  readonly chain?: Chain<G>;
  /** A group of the unit type (`constGroup`): it has one value, so every patch of it is the identity. */
  readonly unit?: boolean;
}

export function patchOps<G>(group: PatchedGroup<G>): PatchOps<G> {
  const chain = group.chain;
  const top = chain ? chain.size - 1 : 0;
  // The bottom of `C`: 1 when a fixed point sits below it (`1 + C`), else 0.
  const floor = chain?.point === undefined ? 0 : 1;
  const clamp = (v: number) => Math.min(top, Math.max(floor, v));
  /** The same function on the chain, with `lo <= hi` both inside `0 .. size-1`. */
  const bound = (s: ShiftPatch): ShiftPatch => {
    const lo = Math.min(s.lo, s.hi);
    return { kind: 'shift', by: s.by, lo: clamp(lo), hi: clamp(s.hi) };
  };
  const constant = (value: G): ConstPatch<G> => ({ kind: 'const', value });

  const canon: PatchOps<G>['canon'] = (p) => {
    if (p.kind === 'shift' && !chain) return refuseShift();
    // The terminal group: End(1) is trivial, so the only patch is the identity (an absent key).
    if (group.unit === true) return keep;
    if (p.kind === 'const') return constant(group.normalize(p.value));
    if (p.kind === 'id' || !chain) return keep;
    const b = bound(p);
    const lo = evalShift(b, floor);
    const hi = evalShift(b, top);
    // With a fixed point a flat shift is not a constant (the point stays put); it is the flat map on C.
    if (lo === hi) return chain.point === undefined ? constant(chain.at(lo)) : { kind: 'shift', by: 0, lo, hi };
    if (b.by === 0 && lo === floor && hi === top) return keep;
    return { kind: 'shift', by: b.by, lo, hi };
  };

  const act: PatchOps<G>['act'] = (value, p) => {
    if (p.kind === 'id') return value;
    if (p.kind === 'const') return p.value;
    if (!chain) return refuseShift();
    const i = chain.index(value);
    return chain.point !== undefined && i === chain.point ? value : chain.at(evalShift(bound(p), i));
  };

  const then: PatchOps<G>['then'] = (p, q) => {
    if (!chain && (p.kind === 'shift' || q.kind === 'shift')) return refuseShift();
    if (q.kind === 'id') return canon(p);
    if (q.kind === 'const') return canon(q);
    if (p.kind === 'id') return canon(q);
    if (p.kind === 'const') return canon(constant(act(p.value, q)));
    return canon(composeShift(bound(p), bound(q)));
  };

  const parse: PatchOps<G>['parse'] = (input) => {
    if (!isRecord(input)) return keep;
    if (input.kind === 'const' && 'value' in input) return canon(constant(group.normalize(input.value)));
    if (input.kind === 'shift' && !chain) return refuseShift();
    if (chain && input.kind === 'shift' && isInt(input.by) && isBound(input.lo) && isBound(input.hi)) {
      return canon({ kind: 'shift', by: input.by, lo: input.lo, hi: input.hi });
    }
    return keep;
  };

  const schema: PatchOps<G>['schema'] = (z) => {
    // No non-identity patch exists, so nothing but an absent key is valid.
    if (group.unit === true) return z.never() as unknown as ZodType<ChainPatch<G>>;
    const constSchema = z.strictObject({ kind: z.literal('const'), value: group.schema(z) });
    const shiftSchema = z.strictObject({ kind: z.literal('shift'), by: z.number().int(), lo: z.number().int(), hi: z.number().int() });
    // A discriminated union, so an error names the leaf inside the variant (`...density.value.step`), not just the group.
    const base = (chain ? z.discriminatedUnion('kind', [constSchema, shiftSchema]) : constSchema) as unknown as ZodType<ChainPatch<G>>;
    // Only the canonical form, and never `id`: an `id` group is an absent key.
    return base.refine((x) => deepEqual(canon(x), x), 'a patch must be in normal form');
  };

  return { act, then, canon, parse, schema };
}

/** The chain of a `{ step }` group over an ordered list of steps (a ladder, with `none` first when legal). */
export function stepChain<S extends string>(order: readonly S[], axis: Chain<{ step: S }>['axis'], pointFirst = false): Chain<{ step: S }> {
  return {
    size: order.length,
    axis,
    ...(pointFirst ? { point: 0 as const } : {}),
    index: (g) => Math.max(0, order.indexOf(g.step)),
    at: (i) => ({ step: order[Math.min(order.length - 1, Math.max(0, i))] }),
  };
}
