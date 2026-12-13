/**
 * The fold core (spike #1307). A domain is a monoid of contributions `M` acting on the state `S` a node sees;
 * the value at a node is `foldl(act, root, contributions on its path)`. The laws every domain must satisfy
 * (`empty` is an identity, `concat` is associative, `act` is a monoid action) are checked by one generic
 * harness, `checkFoldLaws` in `src/__tests__/testUtils/foldLaws.ts`.
 *
 * Pure: no React, no module-scope side effects (a factory is called on use, never at import).
 */

export interface Monoid<M> {
  readonly empty: M;
  /** `concat(a, b)` is "a, then b": along a path, `a` is the outer contribution. */
  concat(a: M, b: M): M;
}

/** Folds contributions left to right (outermost first) with the monoid's `concat`. */
export function fold<M>(m: Monoid<M>, xs: readonly M[]): M {
  return xs.reduce(m.concat, m.empty);
}

/**
 * A domain: contributions `M` act on the state `S`. The action law is
 * `act(act(s, a), b) = act(s, concat(a, b))` and `act(s, empty) = s`.
 */
export interface Domain<S, M> {
  readonly monoid: Monoid<M>;
  /** The state outside any contribution. */
  readonly root: S;
  act(s: S, m: M): S;
}

/** The value at the end of a path: `foldl(act, root, path)`. */
export function run<S, M>(d: Domain<S, M>, path: readonly M[]): S {
  return path.reduce(d.act, d.root);
}

// ---- instances ------------------------------------------------------------------------------------------------

/** Right-biased `Option`: `undefined` is the identity, a defined later value replaces an earlier one. `T` must not include `undefined`. */
export const last = <T>(): Monoid<T | undefined> => ({
  empty: undefined,
  concat: (a, b) => (b === undefined ? a : b),
});

/**
 * `Option<Option<T>>`: `keep` is the identity, `set` replaces, `reset` clears. `reset` is a RIGHT zero of
 * `concat` (it absorbs everything before it: `concat(x, reset) = reset`); it is not a left zero, because an
 * inner `set` after a `reset` wins (`concat(reset, set v) = set v`).
 */
export type LastOrReset<T> = { readonly kind: 'keep' } | { readonly kind: 'set'; readonly value: T } | { readonly kind: 'reset' };

export const lastOrReset = <T>(): Monoid<LastOrReset<T>> => ({
  empty: { kind: 'keep' },
  concat: (a, b) => (b.kind === 'keep' ? a : b),
});

/** The truncated monoid `({0..n}, min(a + b, n))`. */
export const saturating = (n: number): Monoid<number> => ({
  empty: 0,
  concat: (a, b) => Math.min(a + b, n),
});

/** The product of monoids over a record, componentwise. */
export const product = <R extends Record<string, unknown>>(parts: { readonly [K in keyof R]: Monoid<R[K]> }): Monoid<R> => {
  const keys = Object.keys(parts) as (keyof R & string)[];
  return {
    empty: Object.fromEntries(keys.map((k) => [k, parts[k].empty])) as R,
    concat: (a, b) => Object.fromEntries(keys.map((k) => [k, parts[k].concat(a[k], b[k])])) as R,
  };
};

/** Endomorphisms under composition; `concat(f, g)` applies `f` first, then `g`. */
export const endo = <S>(): Monoid<(s: S) => S> => ({
  empty: (s) => s,
  concat: (f, g) => (s) => g(f(s)),
});

// ---- domains built from a monoid -------------------------------------------------------------------------------

/** The regular action of a monoid on its own carrier: `act(s, m) = concat(s, m)`. */
export const regular = <M>(monoid: Monoid<M>): Domain<M, M> => ({
  monoid,
  root: monoid.empty,
  act: monoid.concat,
});

/** The action of an endomorphism: `act(s, f) = f(s)`. */
export const endoDomain = <S>(root: S): Domain<S, (s: S) => S> => ({
  monoid: endo<S>(),
  root,
  act: (s, f) => f(s),
});
