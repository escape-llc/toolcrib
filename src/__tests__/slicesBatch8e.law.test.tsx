/**
 * #1308 step 8, batch 8e: the two `@property` sheets are driven from declared kinds.
 *
 * Contract: ruling D1 (no new registrations; `scaleInitialValuesCSS` and `RULE_VARIABLES_CSS` are driven from declared
 * kinds) and the batch 8e brief. Laws applied: T33 is preserved (the server emits no `@property`, `scaleCspSsr.test.tsx`).
 * New law: "a registration's syntax is a function of its declared kind and of whether it has an initial value, never of
 * its name; every declaration is registered".
 * Oracles: CSS Properties and Values API Level 1 (section 3.3: any syntax but `*` needs an initial value, which must be
 * computationally independent; with `*` it is optional); `cssKinds.ts`'s definitions of `ratio` and `alpha`; the sheets
 * at c82da62 (frozen by hand in `testUtils/slicesBatch8e.ts`).
 *
 * WHAT IS DECLARED AT c82da62: of the 30 registered names only 7 have a declared kind: `--ai-unit-extent` and
 * `-block` (`extentGroup`) and `--ai-font-size-<step>` (`typography.masterFontSize`), all `length`. `--ai-scale`,
 * `--ai-scale-<step>`, the six `--ai-unit-*`, `--ai-space-x-ratio` and the ten rule-set variables have none. So there
 * is something to remove: the syntax choice by name in `scaleInitialValuesCSS`, and the ten literal rules of
 * `RULE_VARIABLES_CSS`.
 *
 * SPECIFIED SHAPE (the test author's API choices):
 *  - `theme/propertyRules.ts` exports `propertyRulesCSS(declarations)`, one rule per entry, the only code that writes
 *    an `@property` rule under src/theme; `declarations` is `Record<name, {kind: VarKind, inherits: boolean,
 *    initial?: string}>`;
 *  - syntax: no `initial` gives `*`; with one, `length` gives `<length>`, `ratio` and `alpha` give `<number>`. Other
 *    kinds with an initial value are not specified (no sheet has one);
 *  - `theme/scale.ts` exports `scaleDeclarations()`; `scaleInitialValuesCSS()` is its rendering;
 *  - `theme/ruleReads.ts` exports `RULE_VARIABLE_DECLARATIONS`; `RULE_VARIABLES_CSS` is its rendering (still a string).
 *
 * BROWSERS AND `rem` (measured with Playwright, root font size 16px and 32px): Chromium 159.0.8154.6, Firefox 159 and
 * WebKit 27.2 all REJECT `syntax: '<length>'` with `initial-value: 0.5rem` or `0.375rem`: the computed value of an
 * unset property is empty, and `CSS.registerProperty` throws SyntaxError. `16px`, `85vw`, `50vh` and `<number>` are
 * accepted; `2em` and `var()` are rejected like `rem` (controls). So `--ai-unit-space`, `-control`, `-thickness`,
 * `-blur` and `-radius` are not registered in any engine today. Their names, syntax and `inherits` are frozen; their
 * initial values are not, and no law here says they are valid.
 *
 * DOUBTS:
 *  A1 (NEEDS A RULING) the five rejected rules. Byte-identity with c82da62 keeps them broken; `DD-0001` calls them the
 *     single fallback, and `scale.law.test.ts` / `scaleThickness.law.test.ts` pin the `rem` text ("without a provider
 *     the ring resolves" is false in a browser). A fix (px, or another syntax) changes behaviour and is not in 8e.
 *  A2 the module, export names and object shape are mine. A different shape that still takes synthetic declarations
 *     needs only the helpers changed.
 *  A3 the kinds of the rule-set variables are not pinned (they do not change `*`), except `--ai-surface-inset`.
 *  A4 with the rule sheet's ten variables, a declaration table is as long as the CSS it replaces; what goes is the
 *     literal CSS and a second way of writing a registration.
 *  A5 bundle budgets (10800, 27000; 10082 and 26332 at c82da62): `RULE_VARIABLES_CSS` becomes a module-scope call, so
 *     it needs `/* @__PURE__ *\/`.
 *
 * MUTATION PROOFS (plausible misreadings, and the law that catches each):
 *  M1  syntax still chosen by name -> "syntax follows the kind, whatever the name".
 *  M2  `<length>` or `<number>` for a kind with no initial value -> "syntax follows the kind", "rule sheet unchanged".
 *  M3  a declaration skipped by the renderer -> "one rule per declaration".
 *  M4  `--ai-unit-alpha` declared `ratio` -> "scale kinds".
 *  M5  `RULE_VARIABLES_CSS` left literal -> "the sheet is the rendering", "only the renderer writes".
 *  M6  a scale variable left out of the declarations -> "every emitted scale variable is declared", "scale sheet
 *      unchanged".
 *  M7  a rule variable's `inherits` or initial value changed -> "rule sheet unchanged".
 *  M8  a scale initial value or `inherits` changed -> "scale sheet unchanged".
 *  M9  a new registration added (D1) -> "scale sheet unchanged" / "rule sheet unchanged".
 *
 * MUTATION RUN AT c82da62 (src reverted after; only the frozen laws pass today, so only they can see a mutant):
 *  caught: M7 (`--ai-surface-inset` to `inherits: false`: "rule sheet unchanged"), M8 (`SCALE_UNITS.alpha` to `0.6`:
 *  "scale sheet unchanged"), M9 (an extra `--ai-extra` rule in `RULE_VARIABLES_CSS`: "rule sheet unchanged").
 *  NOT RUN: M1 to M6 need the new API; the arbiter plants them once it exists.
 */
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { scaleInitialValuesCSS, scaleVariables, fontSizeVariables, extentGroup, SIZE5_STEPS } from '../theme/scale';
import { RULE_VARIABLES_CSS, cornerRadius, paintBg, paintColor } from '../theme/ruleReads';
import { typographyGrouped } from '../theme/typography';
import { defaultParameters } from '../theme/defaultParameters';
import {
  RULE_BASELINE, SCALE_BASELINE, REJECTED_INITIAL, SYNTAX_OF, VAR_KINDS,
  comparable, parsed, render, scaleDecls, ruleDecls, filesWritingPropertyRules, type Declarations,
} from './testUtils/slicesBatch8e';

describe('the sheets register what they did at c82da62 (ruling D1)', () => {
  it('scale sheet unchanged: names, syntax, inherits, initial value', () => {
    expect(comparable(scaleInitialValuesCSS())).toEqual(SCALE_BASELINE);
  });

  it('rule sheet unchanged: names, syntax, inherits, initial value', () => {
    expect(comparable(RULE_VARIABLES_CSS)).toEqual(RULE_BASELINE);
  });

  it('every emitted scale variable is registered', () => {
    const emitted = [
      ...Object.keys(scaleVariables()),
      ...Object.keys(fontSizeVariables(defaultParameters.masterFontSize)),
      ...extentGroup.vars,
    ];
    expect(Object.keys(parsed(scaleInitialValuesCSS())).sort()).toEqual([...emitted].sort());
  });

  it('every variable the inline reads name is registered in the rule sheet', () => {
    const read = JSON.stringify([cornerRadius('4px'), paintBg('red'), paintColor('red')]);
    const names = [...read.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]);
    expect(names.length).toBe(6);
    for (const name of names) expect(parsed(RULE_VARIABLES_CSS), name).toHaveProperty(name);
  });
});

/** Names that would mislead a choice by name, and any other custom property name. */
const nameArb = fc.oneof(
  fc.constantFrom('--ai-scale', '--ai-scale-md', '--ai-unit-alpha', '--ai-space-x-ratio', '--ai-unit-space', '--ai-surface-inset'),
  fc.stringMatching(/^--[a-z][a-z0-9-]{0,12}$/),
);
const declarationArb = fc.oneof(
  fc.record({
    kind: fc.constantFrom('length' as const, 'ratio' as const, 'alpha' as const),
    inherits: fc.boolean(),
    initial: fc.constantFrom('0', '1px', '0.5'),
  }),
  fc.record({ kind: fc.constantFrom(...VAR_KINDS), inherits: fc.boolean() }),
);
const declarationsArb: fc.Arbitrary<Declarations> = fc
  .uniqueArray(fc.tuple(nameArb, declarationArb), { minLength: 1, maxLength: 8, selector: ([name]) => name })
  .map((entries) => Object.fromEntries(entries));

const expectedRules = (declarations: Declarations) =>
  Object.fromEntries(
    Object.entries(declarations).map(([name, d]) => [
      name,
      {
        syntax: d.initial === undefined ? '*' : SYNTAX_OF[d.kind as keyof typeof SYNTAX_OF],
        inherits: String(d.inherits),
        initialValue: d.initial,
      },
    ]),
  );

describe('propertyRulesCSS: a registration follows its declaration', () => {
  it('syntax follows the kind, whatever the name; one rule per declaration', () => {
    fc.assert(
      fc.property(declarationsArb, (declarations) => {
        expect(parsed(render(declarations))).toEqual(expectedRules(declarations));
      }),
      { seed: 1308, numRuns: 300 },
    );
  });
});

describe('both sheets are the rendering of their declarations', () => {
  it('the scale sheet is the rendering', () => {
    expect(scaleInitialValuesCSS()).toBe(render(scaleDecls()));
  });

  it('the rule sheet is the rendering', () => {
    expect(RULE_VARIABLES_CSS).toBe(render(ruleDecls()));
  });

  it('every declared kind is in the vocabulary and every syntax follows it', () => {
    for (const declarations of [scaleDecls(), ruleDecls()]) {
      for (const [name, d] of Object.entries(declarations)) expect(VAR_KINDS, name).toContain(d.kind);
      expect(parsed(render(declarations))).toEqual(expectedRules(declarations));
    }
  });

  it('scale kinds: ratios, the alpha unit and lengths', () => {
    const ratios = ['--ai-scale', ...SIZE5_STEPS.map((s) => `--ai-scale-${s}`), '--ai-space-x-ratio'];
    const expected = Object.fromEntries(
      Object.keys(SCALE_BASELINE).map((name) => [name, name === '--ai-unit-alpha' ? 'alpha' : ratios.includes(name) ? 'ratio' : 'length']),
    );
    expect(Object.fromEntries(Object.entries(scaleDecls()).map(([n, d]) => [n, d.kind]))).toEqual(expected);
  });

  it('a variable a group already declares has the group\'s kind', () => {
    const declared: Record<string, string> = { ...extentGroup.kinds, ...typographyGrouped.groups.masterFontSize.kinds };
    const scale = scaleDecls();
    const shared = Object.keys(declared).filter((name) => name in SCALE_BASELINE);
    expect(shared.length).toBe(7);
    for (const name of shared) expect(scale[name]?.kind, name).toBe(declared[name]);
  });

  it('the surface inset is a length', () => {
    expect(ruleDecls()['--ai-surface-inset']?.kind).toBe('length');
  });

  it('a scale declaration\'s initial value is the default emission', () => {
    const emitted: Record<string, string> = {
      ...scaleVariables(),
      ...fontSizeVariables(defaultParameters.masterFontSize),
      ...(extentGroup.emit({} as never) as Record<string, string>),
    };
    const scale = scaleDecls();
    for (const name of Object.keys(SCALE_BASELINE)) expect(scale[name]?.initial, name).toBe(emitted[name]);
    expect(REJECTED_INITIAL.every((name) => name in scale)).toBe(true);
  });

  it('only the renderer writes @property rules under src/theme', () => {
    expect(filesWritingPropertyRules()).toEqual(['src/theme/propertyRules.ts']);
  });
});
