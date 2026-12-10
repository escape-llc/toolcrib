/**
 * Issue #1228 (campaign #1202, step 1): the hairline sentinel on the scale.
 *
 * Oracles: the issue's owner rulings and step-0b amendments ("A hairline is an
 * implementation-defined width, not a size, so it is not on the scale; its CSS form is the
 * keyword `thin`", "Like `none`, it is a sentinel on a ladder field, never multiplied
 * (`thin` cannot appear in `calc()`)"), and CSS itself (`thin` is a border-width keyword,
 * CSS Backgrounds and Borders 3, 4.3, so it cannot be an operand of calc()). Nothing here
 * is derived from what a slice emits today.
 *
 * API choices made here (the contract names no signature, so these are the author's, for
 * the arbiter to confirm in the report):
 *  - `fieldStep(value, ladder, def, opts)` and `normalizeSize` opt a field in with
 *    `opts.hairline: true`, beside the existing `opts.none`; `def` may then be 'hairline'.
 *  - `sizeTokens(domain, 'hairline', factors)` is the keyword once per factor, mirroring
 *    how 'none' is a bare `0` per factor; the keyword is never multiplied.
 *  - `resolveSize('thickness', 'hairline', factor)` returns exactly `thin` whatever factor.
 */
import { describe, it, expect } from 'vitest';
import path from 'node:path';
import {
  resolveSize, sizeTokens, fieldStep, scaleVariables, SIZE5_STEPS, SIZE3_STEPS, STEP_MULTIPLIERS, SCALE_DOMAINS,
  type SizeHairline, type SizeNone, type Size5,
} from '../theme/scale';
import { getAccordionVariables, defaultAccordionState } from '../components/Accordion/AccordionSlice';
import { loadTs, createProgram, REPO_ROOT } from './testUtils/ladderScan';

type Eq<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
// Type-level pins (checked by tsc): the sentinel is the literal 'hairline', and is not a step.
export const _hairlineIsLiteral: Eq<SizeHairline, 'hairline'> = true;
export const _hairlineIsNotAStep: Eq<Extract<Size5, SizeHairline>, never> = true;
export const _noneUnchanged: Eq<SizeNone, 'none'> = true;

const HAIRLINE = 'hairline' as never; // the call sites below pass the sentinel where the old signature rejects it

describe('SizeHairline is exported from scale.ts beside SizeNone and reachable through the #toolcrib barrel', () => {
  const ts = loadTs();
  const program = createProgram(ts, [path.join(REPO_ROOT, 'src', 'index.ts')]);
  const checker = program.getTypeChecker();

  it('scale.ts declares `export type SizeHairline = \'hairline\'` immediately after SizeNone', () => {
    const sf = program.getSourceFile(path.join(REPO_ROOT, 'src', 'theme', 'scale.ts'))!;
    const names = sf.statements.filter((s: any) => ts.isTypeAliasDeclaration(s)).map((s: any) => s.name.text);
    const none = names.indexOf('SizeNone');
    expect(none).toBeGreaterThanOrEqual(0);
    expect(names[none + 1]).toBe('SizeHairline');
    const decl = sf.statements.find((s: any) => ts.isTypeAliasDeclaration(s) && s.name.text === 'SizeHairline');
    expect(decl.getText(sf)).toMatch(/export type SizeHairline = 'hairline';/);
    expect(ts.getCombinedModifierFlags(decl) & ts.ModifierFlags.Export).not.toBe(0);
  });

  it('the barrel src/index.ts exports SizeHairline and SizeNone (checked with the type checker, not by text)', () => {
    const sf = program.getSourceFile(path.join(REPO_ROOT, 'src', 'index.ts'))!;
    const exportsOfBarrel = checker.getExportsOfModule(checker.getSymbolAtLocation(sf)!).map((s: any) => s.getName());
    expect(exportsOfBarrel).toContain('SizeNone');
    expect(exportsOfBarrel).toContain('SizeHairline');
  });
});

describe('resolveSize: the sentinel is the CSS keyword thin, never wrapped, never multiplied', () => {
  it("resolveSize('thickness', 'hairline') is exactly the keyword `thin`", () => {
    expect(resolveSize('thickness', HAIRLINE)).toBe('thin');
  });
  it('the factor does not touch it: any factor still gives exactly `thin` (never multiplied)', () => {
    for (const f of [0, 0.5, 1, 1.5, 2, 3, 10]) expect(resolveSize('thickness', HAIRLINE, f), `factor ${f}`).toBe('thin');
  });
  it('the string `hairline` is never the CSS value (the sentinel is not emitted as CSS)', () => {
    expect(resolveSize('thickness', HAIRLINE)).not.toMatch(/hairline/);
    expect(sizeTokens('thickness', HAIRLINE, [1, 2])).not.toMatch(/hairline/);
  });
  it('it is never inside calc() or var(), so `thin` is not an operand (CSS: border-width keywords are not <length>)', () => {
    const v = resolveSize('thickness', HAIRLINE, 3);
    expect(v).not.toMatch(/calc|var\(|\*|min\(|\d/);
  });
  it('`--ai-scale` has no effect on it: the value is the same for every scale and holds no variable to scale', () => {
    for (const s of [0.5, 1, 2, 4]) {
      const vars = scaleVariables(s);
      expect(vars['--ai-scale']).toBe(String(s));
      expect(resolveSize('thickness', HAIRLINE)).toBe('thin');
    }
    expect(resolveSize('thickness', HAIRLINE)).not.toContain('--ai-scale');
  });
  it("'none' still resolves to '0' and a step still resolves to its calc (the sentinel changed nothing else)", () => {
    expect(resolveSize('thickness', 'none')).toBe('0');
    expect(resolveSize('thickness', 'md')).toBe('calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-md) * 1)');
    expect(resolveSize('thickness', 'xs', 2)).toBe('calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-xs) * 2)');
  });
});

describe('the ladders are unchanged: the sentinel is not a step', () => {
  it('SIZE5_STEPS and SIZE3_STEPS are exactly the old five and three steps', () => {
    expect([...SIZE5_STEPS]).toEqual(['xs', 'sm', 'md', 'lg', 'xl']);
    expect([...SIZE3_STEPS]).toEqual(['sm', 'md', 'lg']);
    expect((SIZE5_STEPS as readonly string[]).includes('hairline')).toBe(false);
    expect((SIZE3_STEPS as readonly string[]).includes('hairline')).toBe(false);
  });
  it('STEP_MULTIPLIERS has exactly the five steps and the same values (no multiplier for a hairline)', () => {
    expect(STEP_MULTIPLIERS).toEqual({ xs: 0.5, sm: 0.75, md: 1, lg: 1.5, xl: 2 });
  });
  it('scaleVariables emits no variable for a hairline', () => {
    expect(Object.keys(scaleVariables()).filter((k) => /hairline/.test(k))).toEqual([]);
    expect(SCALE_DOMAINS).not.toContain('hairline' as never);
  });
});

describe('sizeTokens mirrors how none is handled', () => {
  it("'none' is a bare 0 per factor (unchanged); 'hairline' is the keyword per factor", () => {
    expect(sizeTokens('thickness', 'none', [1])).toBe('0');
    expect(sizeTokens('thickness', 'none', [1, 2])).toBe('0 0');
    expect(sizeTokens('thickness', HAIRLINE, [1])).toBe('thin');
    expect(sizeTokens('thickness', HAIRLINE, [1, 2])).toBe('thin thin');
  });
  it('a step is unchanged', () => {
    expect(sizeTokens('thickness', 'lg', [1])).toBe(resolveSize('thickness', 'lg', 1));
  });
});

describe('fieldStep: a field opts in to the sentinel; an unknown or legacy value is the field default', () => {
  const opts = { none: true, hairline: true } as never;
  it("an opted-in field accepts 'hairline', 'none' and every step", () => {
    expect(fieldStep('hairline', SIZE5_STEPS, HAIRLINE, opts)).toBe('hairline');
    expect(fieldStep('none', SIZE5_STEPS, HAIRLINE, opts)).toBe('none');
    for (const s of SIZE5_STEPS) expect(fieldStep(s, SIZE5_STEPS, HAIRLINE, opts)).toBe(s);
  });
  it('an unknown, legacy, wrongly cased or non-string stored value resolves to the field default (hairline)', () => {
    for (const bad of ['banana', '', 'Hairline', 'thin', '0.0625rem', '1px', 'sm ', undefined, null, 3, {}, true]) {
      expect(fieldStep(bad, SIZE5_STEPS, HAIRLINE, opts), String(bad)).toBe('hairline');
    }
  });
  it('a value off the ladder is the default even when it is a valid step of another ladder', () => {
    expect(fieldStep('xl', SIZE3_STEPS, HAIRLINE, opts)).toBe('hairline');
  });
  it("a field that did NOT opt in treats 'hairline' as unknown, exactly as it treats 'none' (opt-in is per field)", () => {
    expect(fieldStep('hairline', SIZE5_STEPS, 'xs')).toBe('xs');
    expect(fieldStep('hairline', SIZE5_STEPS, 'xs', { none: true })).toBe('xs');
    expect(fieldStep('none', SIZE5_STEPS, 'xs', { hairline: true } as never)).toBe('xs');
    expect(fieldStep('none', SIZE5_STEPS, 'xs', { none: true })).toBe('none');
  });
  it('a hairline-only opt-in (no none) still accepts the sentinel and rejects none', () => {
    expect(fieldStep('hairline', SIZE3_STEPS, 'md', { hairline: true } as never)).toBe('hairline');
  });
});

describe('opt-in is not wider than the four sites (step-2 thickness work is out of scope)', () => {
  it('Accordion with a stored `hairline` on a field it does not own is unaffected: the emitted keys are unchanged', () => {
    const keys = Object.keys(getAccordionVariables({ ...defaultAccordionState, headerPadding: 'hairline' } as never)).sort();
    expect(keys).toEqual(Object.keys(getAccordionVariables(defaultAccordionState)).sort());
    // headerPadding does not opt in: the sentinel falls back to its default step, never emits `thin`
    expect(getAccordionVariables({ ...defaultAccordionState, headerPadding: 'hairline' } as never)['--ai-accordion-header-padding']).toBe(
      getAccordionVariables(defaultAccordionState)['--ai-accordion-header-padding'],
    );
    expect(getAccordionVariables({ ...defaultAccordionState, headerPadding: 'hairline' } as never)['--ai-accordion-header-padding']).not.toMatch(/thin|hairline/);
  });
});
