/**
 * Step 2b of #1308 (A10): the proof of the environment and the cascade evaluator in `testUtils/factors.ts`, on
 * hand-written CSS, BEFORE it is used on the toolkit's own sheets. If this file fails, no L-media result means anything.
 *
 * Oracles (all outside the code under test): Media Queries 4 (`min-width` is inclusive; `not`, `and`, comma = or; `not`
 * cannot be mixed with `and` without parentheses), Cascade 4 (specificity, then later source order, last write wins;
 * a rule inside a non-matching `@media` does not exist), Selectors 4 section 17 (`:where()` is zero, `:root` is one class).
 */
import { describe, it, expect } from 'vitest';
import {
  environment, envLabel, contextOf, matchesQuery, factorsNamed, rootRules, cascadeAt,
  W_POINTS, R_POINTS, F_POINTS, W_WIDTH, type Env,
} from './testUtils/factors';

const env = (W: Env['W'] = 'base', R: Env['R'] = 'no-preference', F: Env['F'] = 'none'): Env => ({ W, R, F });
const at = (css: string, e: Env) => cascadeAt(css, e);

describe('the environment E = W x R x F', () => {
  it('has exactly 5 * 2 * 2 = 20 distinct points, named as the contract names them', () => {
    expect([...W_POINTS]).toEqual(['base', 'sm', 'md', 'lg', 'xl']);
    expect([...R_POINTS]).toEqual(['no-preference', 'reduce']);
    expect([...F_POINTS]).toEqual(['none', 'active']);
    const all = environment();
    expect(all).toHaveLength(20);
    expect(new Set(all.map(envLabel)).size).toBe(20);
  });

  it('a W point is the breakpoint width (base is 0): sm 640, md 768, lg 1024, xl 1280', () => {
    expect(W_WIDTH).toEqual({ base: 0, sm: 640, md: 768, lg: 1024, xl: 1280 });
    expect(contextOf(env('lg', 'reduce', 'active'))).toEqual({ width: 1024, reduce: true, forced: true });
  });
});

describe('matchesQuery (Media Queries 4)', () => {
  const ctx = (width: number, reduce = false, forced = false) => ({ width, reduce, forced });

  it('min-width is inclusive: matches at exactly N, not at N-1', () => {
    expect(matchesQuery('(min-width: 640px)', ctx(639))).toBe(false);
    expect(matchesQuery('(min-width: 640px)', ctx(640))).toBe(true);
    expect(matchesQuery('(min-width:640px)', ctx(641))).toBe(true);
  });

  it('prefers-reduced-motion and forced-colors match their own values only', () => {
    expect(matchesQuery('(prefers-reduced-motion: reduce)', ctx(0, true))).toBe(true);
    expect(matchesQuery('(prefers-reduced-motion: reduce)', ctx(0, false))).toBe(false);
    expect(matchesQuery('(prefers-reduced-motion: no-preference)', ctx(0, false))).toBe(true);
    expect(matchesQuery('(prefers-reduced-motion: no-preference)', ctx(0, true))).toBe(false);
    expect(matchesQuery('(forced-colors: active)', ctx(0, false, true))).toBe(true);
    expect(matchesQuery('(forced-colors: active)', ctx(0, false, false))).toBe(false);
    expect(matchesQuery('(forced-colors: none)', ctx(0, false, false))).toBe(true);
    expect(matchesQuery('(forced-colors: none)', ctx(0, false, true))).toBe(false);
  });

  it('not (...) negates', () => {
    expect(matchesQuery('not (forced-colors: active)', ctx(0, false, false))).toBe(true);
    expect(matchesQuery('not (forced-colors: active)', ctx(0, false, true))).toBe(false);
    expect(matchesQuery('not (min-width: 640px)', ctx(500))).toBe(true);
    expect(matchesQuery('not (min-width: 640px)', ctx(640))).toBe(false);
  });

  it('and is a conjunction, over all three factors', () => {
    const q = '(min-width: 768px) and (prefers-reduced-motion: reduce) and (forced-colors: active)';
    expect(matchesQuery(q, ctx(768, true, true))).toBe(true);
    expect(matchesQuery(q, ctx(767, true, true))).toBe(false);
    expect(matchesQuery(q, ctx(768, false, true))).toBe(false);
    expect(matchesQuery(q, ctx(768, true, false))).toBe(false);
  });

  it('a negation inside parentheses can be one conjunct', () => {
    const q = '(min-width: 640px) and (not (forced-colors: active))';
    expect(matchesQuery(q, ctx(700, false, false))).toBe(true);
    expect(matchesQuery(q, ctx(700, false, true))).toBe(false);
    expect(matchesQuery(q, ctx(600, false, false))).toBe(false);
  });

  it('a comma is OR', () => {
    const q = '(min-width: 1000px), (prefers-reduced-motion: reduce)';
    expect(matchesQuery(q, ctx(0, true))).toBe(true);
    expect(matchesQuery(q, ctx(1000))).toBe(true);
    expect(matchesQuery(q, ctx(999))).toBe(false);
  });

  it('is case- and space-insensitive in the places the spec allows', () => {
    expect(matchesQuery('(MIN-WIDTH : 640px)', ctx(640))).toBe(true);
    expect(matchesQuery('  NOT (forced-colors: active)  ', ctx(0))).toBe(true);
  });

  it('throws, never guesses, on what it does not understand (so no rule is silently ignored)', () => {
    for (const q of [
      '', '(prefers-color-scheme: dark)', '(max-width: 640px)', '(min-width: 40em)', 'screen', 'screen and (min-width: 640px)',
      '(prefers-reduced-motion: more)', '(forced-colors: maybe)', '(min-width: 640px', 'not (forced-colors: active) and (min-width: 640px)',
      '(min-width: 640px) or (forced-colors: active)',
    ]) {
      expect(() => matchesQuery(q, ctx(1000)), JSON.stringify(q)).toThrow();
    }
  });

  it('factorsNamed maps features to factors, and throws on a feature that is no factor', () => {
    expect([...factorsNamed('(min-width: 640px) and (forced-colors: active)')].sort()).toEqual(['F', 'W']);
    expect([...factorsNamed('not (prefers-reduced-motion: reduce)')]).toEqual(['R']);
    expect(() => factorsNamed('(prefers-color-scheme: dark)')).toThrow();
  });
});

describe('the cascade (Cascade 4), on hand-written CSS', () => {
  it('a later block at equal specificity wins over an earlier matching one', () => {
    const css = `:where(:root) { --a: base; --b: base }
      @media (min-width: 640px) { :where(:root) { --a: sm } }
      @media (min-width: 768px) { :where(:root) { --a: md } }`;
    expect(at(css, env('base'))).toEqual({ '--a': 'base', '--b': 'base' });
    expect(at(css, env('sm'))).toEqual({ '--a': 'sm', '--b': 'base' });
    expect(at(css, env('md'))).toEqual({ '--a': 'md', '--b': 'base' });
    expect(at(css, env('xl'))).toEqual({ '--a': 'md', '--b': 'base' });
  });

  it('order is source order, not query order: a LATER block for a narrower query overrides an earlier wider one', () => {
    const css = `:where(:root) { --a: base }
      @media (min-width: 768px) { :where(:root) { --a: md } }
      @media (min-width: 640px) { :where(:root) { --a: sm } }`;
    expect(at(css, env('md'))).toEqual({ '--a': 'sm' }); // both match at 768; the later one wins
    expect(at(css, env('sm'))).toEqual({ '--a': 'sm' });
  });

  it('a later base rule overrides an earlier matching @media block (equal specificity, later wins)', () => {
    const css = `@media (min-width: 640px) { :where(:root) { --a: sm } }
      :where(:root) { --a: base }`;
    expect(at(css, env('xl'))).toEqual({ '--a': 'base' });
  });

  it('a block whose query does not match is ignored, even when it comes last', () => {
    const css = `:where(:root) { --a: base }
      @media (prefers-reduced-motion: reduce) { :where(:root) { --a: reduce } }
      @media (forced-colors: active) { :where(:root) { --a: forced } }`;
    expect(at(css, env('base', 'no-preference', 'none'))).toEqual({ '--a': 'base' });
    expect(at(css, env('base', 'reduce', 'none'))).toEqual({ '--a': 'reduce' });
    expect(at(css, env('base', 'no-preference', 'active'))).toEqual({ '--a': 'forced' });
    expect(at(css, env('base', 'reduce', 'active'))).toEqual({ '--a': 'forced' }); // both match; the later wins
  });

  it('a conjunction block applies only where every conjunct holds, and the not-block only where the negated one fails', () => {
    const css = `:where(:root) { --a: base }
      @media (min-width: 768px) and (prefers-reduced-motion: reduce) { :where(:root) { --a: md-reduce } }
      @media not (forced-colors: active) { :where(:root) { --b: unforced } }`;
    expect(at(css, env('md', 'reduce'))).toEqual({ '--a': 'md-reduce', '--b': 'unforced' });
    expect(at(css, env('sm', 'reduce'))).toEqual({ '--a': 'base', '--b': 'unforced' });
    expect(at(css, env('md', 'no-preference'))).toEqual({ '--a': 'base', '--b': 'unforced' });
    expect(at(css, env('md', 'reduce', 'active'))).toEqual({ '--a': 'md-reduce' });
  });

  it('nested @media blocks need every enclosing query to match', () => {
    const css = `:where(:root) { --a: base }
      @media (min-width: 640px) { @media (prefers-reduced-motion: reduce) { :where(:root) { --a: nested } } }`;
    expect(at(css, env('sm', 'reduce'))).toEqual({ '--a': 'nested' });
    expect(at(css, env('sm', 'no-preference'))).toEqual({ '--a': 'base' });
    expect(at(css, env('base', 'reduce'))).toEqual({ '--a': 'base' });
  });

  it('specificity beats source order: an earlier :root (0,1,0) beats a later :where(:root) (0,0,0); html (0,0,1) beats :where(:root)', () => {
    const css = `:root { --a: root; --b: root }
      :where(:root) { --a: where; --c: where }
      html { --c: html }`;
    expect(at(css, env())).toEqual({ '--a': 'root', '--b': 'root', '--c': 'html' });
  });

  it('!important beats a more specific normal declaration', () => {
    const css = `:where(:root) { --a: important !important } :root { --a: normal }`;
    expect(at(css, env())).toEqual({ '--a': 'important' });
  });

  it('a selector list matches the root through any member; non-root rules are not the root element\'s', () => {
    const css = `:where(:root) { --a: base } .card, :where(:root) { --a: list } [data-x] { --a: other }`;
    expect(at(css, env())).toEqual({ '--a': 'list' });
  });

  it('several sheets cascade in the order given (a later sheet is later in source order)', () => {
    const one = ':where(:root) { --a: one; --b: one }';
    const two = ':where(:root) { --a: two }';
    expect(cascadeAt([one, two], env())).toEqual({ '--a': 'two', '--b': 'one' });
    expect(cascadeAt([two, one], env())).toEqual({ '--a': 'one', '--b': 'one' });
  });

  it('an empty sheet, or one with no root-targeting rule, throws (no vacuous pass)', () => {
    expect(() => at('', env())).toThrow();
    expect(() => at('.card { --a: x }', env())).toThrow();
    expect(() => rootRules('@keyframes k { from { opacity: 0 } }')).toThrow();
  });

  it('an unsupported query or at-rule around a root rule throws', () => {
    expect(() => at('@media (prefers-color-scheme: dark) { :where(:root) { --a: x } }', env())).toThrow();
    expect(() => at('@supports (display: grid) { :where(:root) { --a: x } }', env())).toThrow();
  });

  it('declarations are read with their full values (calc(), var(), commas, colons inside parentheses)', () => {
    const css = ':where(:root) { --a: calc(1.5s * var(--ai-motion-on)); --b: cubic-bezier(0.4, 0, 0.2, 1); --c: url(a:b) }';
    expect(at(css, env())).toEqual({ '--a': 'calc(1.5s * var(--ai-motion-on))', '--b': 'cubic-bezier(0.4, 0, 0.2, 1)', '--c': 'url(a:b)' });
  });
});
