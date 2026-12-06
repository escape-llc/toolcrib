// Table-driven tests for ../../eslint-rules/no-literal-style-values.js,
// using ESLint's own RuleTester -- same rationale as the sibling
// *.rule-check.mjs files. Parsed with espree only (no typescript-eslint):
// the rule needs no TypeScript tooling.

import assert from 'node:assert/strict';
import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { noLiteralStyleValues, stripVars, findLiteralColor, findPixelLength } from '../../eslint-rules/no-literal-style-values.js';

// The pure helpers first: var() stripping has to handle nested parens in a fallback.
assert.equal(stripVars('var(--ai-x, rgb(0, 0, 0))').trim(), '');
assert.equal(stripVars('0.0625rem solid var(--ai-border, #e5e7eb)').trim(), '0.0625rem solid');
assert.equal(findLiteralColor('var(--ai-text-primary, #111827)'), undefined);
assert.equal(findLiteralColor('color-mix(in srgb, var(--ai-color-primary) 12%, transparent)'), undefined);
assert.equal(findLiteralColor('1px solid #ccc'), '#ccc');
assert.equal(findLiteralColor('rgba(0, 0, 0, 0.5)'), 'rgba()');
assert.equal(findLiteralColor('0.0625rem solid red'), 'red');
// A color word inside a url() path is not a color (Gemini, PR #658).
assert.equal(findLiteralColor('url(/assets/gold-icon.png) no-repeat'), undefined);
assert.equal(findLiteralColor("url('/a(1).png') red"), 'red');
assert.equal(findPixelLength('0px'), undefined);
assert.equal(findPixelLength('0.5rem 12px'), '12px');
assert.equal(findPixelLength('var(--ai-padding-md, 12px)'), undefined);
// Negative offsets too (Gemini, PR #658).
assert.equal(findPixelLength('-12px'), '-12px');
assert.equal(findPixelLength('0 -4px'), '-4px');

const ruleTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const color = /uses the literal color/;
const length = /literal length|renders as/;

ruleTester.run('no-literal-style-values', noLiteralStyleValues, {
  valid: [
    "<div style={{ color: 'var(--ai-text-secondary)', padding: 'var(--ai-padding-md)' }} />",
    // A literal only as a var() fallback is fine.
    "<div style={{ background: 'var(--ai-bg-container, #f3f4f6)', border: '0.0625rem solid var(--ai-border, #e5e7eb)' }} />",
    // rem, em, %, 0, auto and keywords.
    "<div style={{ margin: '0 auto', padding: '0.5rem 1em', gap: '2%', fontSize: '0.875rem', color: 'inherit', background: 'transparent' }} />",
    "<div style={{ margin: 0, color: 'currentColor' }} />",
    // Unitless / non-token properties are out of scope.
    "<div style={{ lineHeight: 1.5, flex: 1, zIndex: 2, width: 56, height: '120px' }} />",
    // Toolcrib components take no style at all (a type error), so they're not this rule's concern.
    "<Card style={{ color: '#fff' }} />",
    // A style object passed by name is out of reach of a syntactic check.
    '<div style={boxStyle} />',
    // An expression we can't read statically.
    '<div style={{ color: someColor }} />',
  ],
  invalid: [
    { code: "<div style={{ color: '#fff' }} />", errors: [{ message: color }] },
    { code: "<div style={{ background: 'rgba(239, 68, 68, 0.15)' }} />", errors: [{ message: color }] },
    { code: "<span style={{ color: 'red' }} />", errors: [{ message: color }] },
    { code: "<div style={{ border: '1px solid #ccc' }} />", errors: [{ message: color }] },
    { code: "<div style={{ borderBottom: '1px solid var(--ai-border)' }} />", errors: [{ message: length }] },
    { code: "<div style={{ padding: '12px' }} />", errors: [{ message: length }] },
    { code: '<div style={{ padding: 12 }} />', errors: [{ message: length }] },
    { code: "<div style={{ marginTop: '-4px' }} />", errors: [{ message: length }] },
    { code: '<div style={{ marginLeft: -12 }} />', errors: [{ message: length }] },
    { code: "<div style={{ fontSize: '14px' }} />", errors: [{ message: length }] },
    { code: "<div style={{ borderRadius: '8px' }} />", errors: [{ message: length }] },
    // Both arms of a ternary are checked.
    { code: "<div style={{ color: active ? 'var(--ai-color-primary)' : '#999' }} />", errors: [{ message: color }] },
    // Template text is checked; interpolations are skipped.
    { code: '<div style={{ boxShadow: `0 0 0 2px ${ring}, 0 1px 2px #0003` }} />', errors: [{ message: color }] },
  ],
});

// ---------------------------------------------------------------------------
// Issue #1189: font and motion literals, calc()/color-mix(), custom components,
// and CSSProperties-typed object literals. Expected values come from the
// issue's rulings, not from the rule's code.
// ---------------------------------------------------------------------------

const fontFamily = /--ai-font-family/;
const fontWeight = /--ai-font-weight/;
const duration = /--ai-transition-duration/;
const easing = /--ai-transition-easing/;
const reducedMotion = /reduced.motion/i;

ruleTester.run('no-literal-style-values (font + motion)', noLiteralStyleValues, {
  valid: [
    // fontFamily from the theme, with or without a literal fallback.
    "<div style={{ fontFamily: 'var(--ai-font-family)' }} />",
    "<div style={{ fontFamily: 'var(--ai-font-family-mono)' }} />",
    "<div style={{ fontFamily: 'var(--ai-font-family, sans-serif)' }} />",
    "<div style={{ fontFamily: 'inherit' }} />",
    // fontWeight: only inherit/initial/unset/revert and var() are allowed.
    "<div style={{ fontWeight: 'var(--ai-font-weight-bold)' }} />",
    "<div style={{ fontWeight: 'var(--ai-font-weight-bold, 700)' }} />",
    "<div style={{ fontWeight: 'inherit' }} />",
    "<div style={{ fontWeight: 'initial' }} />",
    "<div style={{ fontWeight: 'unset' }} />",
    "<div style={{ fontWeight: 'revert' }} />",
    // Motion from the theme.
    "<div style={{ transition: 'var(--ai-transition-duration-fast)' }} />",
    "<div style={{ transitionDuration: 'var(--ai-transition-duration-fast)' }} />",
    "<div style={{ transition: 'opacity var(--ai-transition-duration-normal) var(--ai-transition-easing)' }} />",
    "<div style={{ transitionTimingFunction: 'var(--ai-transition-easing)' }} />",
    "<div style={{ animationDuration: 'var(--ai-transition-duration-slow)' }} />",
    "<div style={{ animationTimingFunction: 'var(--ai-transition-easing)' }} />",
    // A var() with a literal fallback is fine.
    "<div style={{ transitionDuration: 'var(--ai-transition-duration-fast, 150ms)' }} />",
    "<div style={{ transitionTimingFunction: 'var(--ai-transition-easing, ease-out)' }} />",
    // none and zero durations don't animate.
    "<div style={{ transition: 'none' }} />",
    "<div style={{ animation: 'none' }} />",
    "<div style={{ transitionDuration: '0s' }} />",
    "<div style={{ transitionDuration: '0ms' }} />",
    // Delays are not flagged.
    "<div style={{ transitionDelay: '200ms' }} />",
    "<div style={{ animationDelay: '0.2s' }} />",
    // A name or a value we cannot read statically.
    "<div style={{ transition: someTransition }} />",
    "<div style={{ transition: `opacity ${dur}` }} />",
  ],
  invalid: [
    { code: "<div style={{ fontFamily: 'Arial, sans-serif' }} />", errors: [{ message: fontFamily }] },
    { code: "<div style={{ fontFamily: 'monospace' }} />", errors: [{ message: fontFamily }] },
    { code: "<div style={{ fontWeight: 700 }} />", errors: [{ message: fontWeight }] },
    { code: "<div style={{ fontWeight: '600' }} />", errors: [{ message: fontWeight }] },
    { code: "<div style={{ fontWeight: 'bold' }} />", errors: [{ message: fontWeight }] },
    { code: "<div style={{ fontWeight: 'normal' }} />", errors: [{ message: fontWeight }] },
    // Ternary arms.
    { code: "<div style={{ fontWeight: on ? 'var(--ai-font-weight-bold)' : 700 }} />", errors: [{ message: fontWeight }] },
    { code: "<div style={{ fontFamily: on ? 'var(--ai-font-family)' : 'Georgia' }} />", errors: [{ message: fontFamily }] },
    // Literal durations (name both the variable and the reduced-motion reason).
    { code: "<div style={{ transition: 'opacity 200ms' }} />", errors: [{ message: duration }] },
    { code: "<div style={{ transition: 'opacity 0.2s' }} />", errors: [{ message: reducedMotion }] },
    { code: "<div style={{ transitionDuration: '200ms' }} />", errors: [{ message: duration }] },
    { code: "<div style={{ transitionDuration: '0.2s' }} />", errors: [{ message: reducedMotion }] },
    { code: "<div style={{ animation: 'spin 1s linear infinite' }} />", errors: [{ message: duration }] },
    { code: "<div style={{ animationDuration: '300ms' }} />", errors: [{ message: duration }] },
    // Literal easings.
    { code: "<div style={{ transitionTimingFunction: 'ease' }} />", errors: [{ message: easing }] },
    { code: "<div style={{ transitionTimingFunction: 'ease-in' }} />", errors: [{ message: easing }] },
    { code: "<div style={{ transitionTimingFunction: 'ease-out' }} />", errors: [{ message: easing }] },
    { code: "<div style={{ transitionTimingFunction: 'ease-in-out' }} />", errors: [{ message: easing }] },
    { code: "<div style={{ transitionTimingFunction: 'linear' }} />", errors: [{ message: easing }] },
    { code: "<div style={{ transitionTimingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)' }} />", errors: [{ message: easing }] },
    { code: "<div style={{ animationTimingFunction: 'ease-in-out' }} />", errors: [{ message: easing }] },
    // A literal duration even when the easing comes from the theme.
    { code: "<div style={{ transition: 'opacity 200ms var(--ai-transition-easing)' }} />", errors: [{ message: duration }] },
    // Ternary arms and template text.
    { code: "<div style={{ transitionDuration: on ? 'var(--ai-transition-duration-fast)' : '200ms' }} />", errors: [{ message: duration }] },
    { code: '<div style={{ transition: `opacity 200ms ${easing}` }} />', errors: [{ message: duration }] },
  ],
});

ruleTester.run('no-literal-style-values (calc / color-mix)', noLiteralStyleValues, {
  valid: [
    "<div style={{ padding: 'calc(var(--ai-padding-md) * 2)' }} />",
    "<div style={{ padding: 'calc(var(--ai-padding-md) + 4px)' }} />",
    "<div style={{ margin: 'calc(-1 * var(--ai-margin-sm))' }} />",
    "<div style={{ background: 'color-mix(in srgb, var(--ai-color-primary) 20%, transparent)' }} />",
    "<div style={{ background: 'color-mix(in srgb, var(--ai-color-primary), #fff)' }} />",
    "<div style={{ padding: 'calc(var(--ai-padding-lg) - 0.25rem)' }} />",
  ],
  invalid: [
    { code: "<div style={{ padding: 'calc(10px + 4px)' }} />", errors: [{ message: length }] },
    { code: "<div style={{ background: 'color-mix(in srgb, #fff, #000)' }} />", errors: [{ message: color }] },
    { code: "<div style={{ background: 'color-mix(in srgb, red 30%, blue)' }} />", errors: [{ message: color }] },
  ],
});

ruleTester.run('no-literal-style-values (custom components)', noLiteralStyleValues, {
  valid: [
    // Names imported from '#toolcrib' are toolkit and are not checked.
    "import { Card } from '#toolcrib';\n<Card style={{ color: '#fff' }} />",
    "import { Card, Button } from '#toolcrib';\n<Button style={{ padding: '12px' }} />",
    // An aliased toolkit import is still toolkit.
    "import { Card as C } from '#toolcrib';\n<C style={{ color: '#fff' }} />",
    // Namespace import from '#toolcrib': <T.Card> is toolkit.
    "import * as T from '#toolcrib';\n<T.Card style={{ color: '#fff' }} />",
    // '#toolcrib/...' subpaths count as toolkit.
    "import { Card } from '#toolcrib/components';\n<Card style={{ color: '#fff' }} />",
    // A custom component with a clean style is fine.
    "import { Mine } from './Mine';\n<Mine style={{ color: 'var(--ai-text-primary)' }} />",
    "const Mine = () => null;\n<Mine style={{ padding: 'var(--ai-padding-md)' }} />",
    // A custom component with no style prop.
    "import { Mine } from './Mine';\n<Mine color=\"#fff\" />",
    // Mixed file: the toolkit element is skipped, the custom one is clean.
    "import { Card } from '#toolcrib';\nimport { Mine } from './Mine';\n<Card style={{ color: '#fff' }}><Mine style={{ color: 'var(--ai-text-primary)' }} /></Card>",
  ],
  invalid: [
    // Imported from somewhere other than '#toolcrib'.
    { code: "import { Mine } from './Mine';\n<Mine style={{ color: '#fff' }} />", errors: [{ message: color }] },
    { code: "import Mine from '../Mine';\n<Mine style={{ padding: '12px' }} />", errors: [{ message: length }] },
    { code: "import { Mine } from 'some-ui-lib';\n<Mine style={{ fontFamily: 'Arial' }} />", errors: [{ message: fontFamily }] },
    // Locally declared.
    { code: "const Mine = () => null;\n<Mine style={{ color: '#fff' }} />", errors: [{ message: color }] },
    { code: "function Mine() { return null; }\n<Mine style={{ transition: 'opacity 200ms' }} />", errors: [{ message: duration }] },
    // Same rules as a raw element: ternary arm.
    { code: "import { Mine } from './Mine';\n<Mine style={{ color: on ? 'var(--ai-color-primary)' : '#999' }} />", errors: [{ message: color }] },
    // Mixed file: only the custom element is flagged.
    {
      code: "import { Card } from '#toolcrib';\nimport { Mine } from './Mine';\n<Card style={{ color: '#fff' }}><Mine style={{ color: '#fff' }} /></Card>",
      errors: [{ message: color }],
    },
    // A member element on a non-toolkit namespace is custom.
    { code: "import * as Lib from './lib';\n<Lib.Panel style={{ color: '#fff' }} />", errors: [{ message: color }] },
    { code: "import { Foo } from './Foo';\n<Foo.Bar style={{ padding: '12px' }} />", errors: [{ message: length }] },
    // A name imported from '#toolcrib' elsewhere does not exempt a different, custom name.
    { code: "import { Card } from '#toolcrib';\nimport { Other } from './Other';\n<Other style={{ color: 'red' }} />", errors: [{ message: color }] },
  ],
});

// Object literals declared with a CSSProperties type: needs a TypeScript parser.
const tsTester = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

ruleTester.run('no-literal-style-values (espree: types are not parsed, plain objects ignored)', noLiteralStyleValues, {
  valid: ["const card = { color: '#fff', padding: '12px' };"],
  invalid: [],
});

tsTester.run('no-literal-style-values (CSSProperties-typed objects)', noLiteralStyleValues, {
  valid: [
    // Theme values are fine in a typed object.
    "const card: React.CSSProperties = { color: 'var(--ai-text-primary)', padding: 'var(--ai-padding-md)' };",
    "const card: CSSProperties = { color: 'var(--ai-text-primary)', fontFamily: 'var(--ai-font-family)' };",
    "const card = { color: 'var(--ai-text-primary)' } satisfies React.CSSProperties;",
    "const card: React.CSSProperties = { transition: 'opacity var(--ai-transition-duration-fast) var(--ai-transition-easing)' };",
    // An object with no CSSProperties type is not checked, whatever it holds.
    "const card = { color: '#fff', padding: '12px' };",
    "const card: Record<string, string> = { color: '#fff' };",
    "const card: { color: string } = { color: '#fff' };",
    "const tokens = { primary: '#ff0000', gap: '12px' };",
    // Typed JSX still behaves as before under the TS parser.
    "<div style={{ color: 'var(--ai-text-primary)' }} />",
  ],
  invalid: [
    { code: "const card: React.CSSProperties = { color: '#fff' };", errors: [{ message: color }] },
    { code: "const card: CSSProperties = { color: '#fff' };", errors: [{ message: color }] },
    { code: "const card = { color: '#fff' } satisfies React.CSSProperties;", errors: [{ message: color }] },
    { code: "const card = { color: '#fff' } satisfies CSSProperties;", errors: [{ message: color }] },
    { code: "const card: React.CSSProperties = { padding: '12px' };", errors: [{ message: length }] },
    { code: "const card: React.CSSProperties = { fontFamily: 'Arial' };", errors: [{ message: fontFamily }] },
    { code: "const card: React.CSSProperties = { fontWeight: 700 };", errors: [{ message: fontWeight }] },
    { code: "const card: React.CSSProperties = { transition: 'opacity 200ms ease' };", errors: [{ message: duration }] },
    { code: "const card: React.CSSProperties = { transitionTimingFunction: 'ease-out' };", errors: [{ message: easing }] },
    { code: "const card: React.CSSProperties = { background: 'color-mix(in srgb, #fff, #000)' };", errors: [{ message: color }] },
    // Ternary arm inside a typed object.
    { code: "const card: React.CSSProperties = { color: on ? 'var(--ai-color-primary)' : '#999' };", errors: [{ message: color }] },
    // Declared in one place, used elsewhere: still checked where declared (no data flow needed).
    { code: "export const base: React.CSSProperties = { color: '#fff' };\n<div style={base} />", errors: [{ message: color }] },
    // Custom component style object, and a raw element, keep working under the TS parser.
    { code: "import { Mine } from './Mine';\n<Mine style={{ color: '#fff' }} />", errors: [{ message: color }] },
    { code: "<div style={{ fontFamily: 'Arial' }} />", errors: [{ message: fontFamily }] },
  ],
});

// A bare number on a length property inside a ternary/logical arm (Gemini, PR #1191).
const px = /renders as .*px/;

ruleTester.run('no-literal-style-values (bare numbers in conditional arms)', noLiteralStyleValues, {
  valid: [
    "<div style={{ padding: c ? 0 : 'var(--ai-padding-md)' }} />",
    '<div style={{ lineHeight: c ? 1.5 : 2 }} />',
    '<div style={{ flex: c ? 1 : 2 }} />',
    '<div style={{ padding: +0 }} />',
  ],
  invalid: [
    // A positive unary number is a literal length too.
    { code: '<div style={{ padding: +10 }} />', errors: [{ message: px }] },
    { code: '<div style={{ margin: c ? +4 : 0 }} />', errors: [{ message: px }] },
    { code: '<div style={{ padding: c ? 10 : 20 }} />', errors: [{ message: px }, { message: px }] },
    { code: '<div style={{ gap: c && 8 }} />', errors: [{ message: px }] },
    { code: '<div style={{ margin: c ? -4 : 0 }} />', errors: [{ message: px }] },
    { code: "<div style={{ borderRadius: a ? 'var(--ai-radius-md)' : 6 }} />", errors: [{ message: px }] },
  ],
});

tsTester.run('no-literal-style-values (bare numbers in conditional arms, CSSProperties)', noLiteralStyleValues, {
  valid: [
    "const s: React.CSSProperties = { padding: c ? 0 : 'var(--ai-padding-md)' };",
    'const s: React.CSSProperties = { lineHeight: c ? 1.5 : 2, flex: c ? 1 : 2 };',
  ],
  invalid: [
    { code: 'const s: React.CSSProperties = { padding: c ? 10 : 20 };', errors: [{ message: px }, { message: px }] },
    { code: 'const s: React.CSSProperties = { gap: c && 8 };', errors: [{ message: px }] },
    { code: 'const s: React.CSSProperties = { margin: c ? -4 : 0 };', errors: [{ message: px }] },
    { code: "const s: CSSProperties = { borderRadius: a ? 'var(--ai-radius-md)' : 6 };", errors: [{ message: px }] },
    { code: 'const s = { padding: c ? 10 : 20 } satisfies React.CSSProperties;', errors: [{ message: px }, { message: px }] },
  ],
});

console.log('no-literal-style-values: all RuleTester cases passed');
