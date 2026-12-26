// Table-driven tests for ../../eslint-rules/no-manual-theme-vars.js (issue
// #1189), run through oxlint by ./oxlintRuleTester.mjs. Parsed as plain JS + JSX: the rule is
// consumer-facing and needs no TypeScript tooling.

import { RuleTester, typescriptParser } from './oxlintRuleTester.mjs';
import { noManualThemeVars } from '../../eslint-rules/no-manual-theme-vars.js';

const ruleTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

// The message should point at the supported routes.
const msg = /theme|overrides/i;

await ruleTester.run('no-manual-theme-vars', noManualThemeVars, {
  valid: [
    // Reading the theme is fine.
    "<div style={{ color: 'var(--ai-color-text)' }} />",
    "const v = getComputedStyle(document.documentElement).getPropertyValue('--ai-color-primary');",
    "document.documentElement.style.getPropertyValue('--ai-color-primary');",
    // Other custom properties are the consumer's own.
    "<div style={{ '--my-gap': '1rem' }} />",
    "<div style={{ '--card-accent': 'var(--ai-color-primary)' }} />",
    "el.style.setProperty('--my-var', '1');",
    "el.style.setProperty('--aix', '1');",
    // Ordinary style keys.
    "<div style={{ color: 'inherit' }} />",
    // Not a style prop on a raw element.
    "<div data={{ '--ai-color-primary': 'red' }} />",
    "const t = { '--ai-color-primary': 'red' };",
    // A computed/dynamic variable name can't be read statically.
    "el.style.setProperty(name, 'red');",
    "el.style.removeProperty('--ai-color-primary');",
    // A custom component's own (non --ai-) variables are fine.
    "<Mine style={{ '--my-x': '1' }} />",
  ],
  invalid: [
    // (a) --ai-* key in a raw element's style object.
    { code: "<div style={{ '--ai-color-primary': 'red' }} />", errors: [{ message: msg }] },
    { code: '<div style={{ "--ai-padding-md": "2rem" }} />', errors: [{ message: msg }] },
    { code: "<span style={{ color: 'red', '--ai-radius-md': '4px' }} />", errors: [{ message: msg }] },
    { code: "<div style={{ '--ai-a': 1, '--ai-b': 2 }} />", errors: [{ message: msg }, { message: msg }] },
    // Ternary value does not hide the key.
    { code: "<div style={{ '--ai-color-primary': on ? 'red' : 'blue' }} />", errors: [{ message: msg }] },
    // (a) on a custom (non-toolkit) component, imported or locally declared.
    { code: "import { Mine } from './Mine';\n<Mine style={{ '--ai-x': 1 }} />", errors: [{ message: msg }] },
    { code: "const Mine = () => null;\n<Mine style={{ '--ai-x': 1 }} />", errors: [{ message: msg }] },
    // (b) setProperty with a static --ai- first argument.
    { code: "document.documentElement.style.setProperty('--ai-color-primary', 'red');", errors: [{ message: msg }] },
    { code: "el.style.setProperty('--ai-padding-md', '2rem');", errors: [{ message: msg }] },
    { code: 'el.style.setProperty(`--ai-radius-md`, \'4px\');', errors: [{ message: msg }] },
    { code: "root.setProperty('--ai-font-sans', 'Arial');", errors: [{ message: msg }] },
  ],
});

// Object literals typed CSSProperties, wherever declared (Gemini, PR #1191).
const tsTester = new RuleTester({
  languageOptions: {
    parser: typescriptParser,
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

await tsTester.run('no-manual-theme-vars (CSSProperties-typed objects)', noManualThemeVars, {
  valid: [
    "const s: React.CSSProperties = { '--my-x': 1 };",
    "const s: CSSProperties = { '--my-x': 1 };",
    "const s = { '--my-x': 1 } satisfies React.CSSProperties;",
    // An untyped object is not a style object we can see.
    "const t = { '--ai-color-primary': 'red' };",
    "const t: Record<string, string> = { '--ai-color-primary': 'red' };",
    // Existing JSX behaviour is unchanged under the TS parser.
    "<div style={{ '--my-x': '1' }} />",
  ],
  invalid: [
    { code: "const s: React.CSSProperties = { '--ai-color-primary': 'red' };", errors: [{ message: msg }] },
    { code: "const s: CSSProperties = { '--ai-color-primary': 'red' };", errors: [{ message: msg }] },
    { code: "const s = { '--ai-color-primary': 'red' } satisfies React.CSSProperties;", errors: [{ message: msg }] },
    { code: "const s = { '--ai-color-primary': 'red' } as React.CSSProperties;", errors: [{ message: msg }] },
    { code: "const s = { '--ai-color-primary': 'red' } satisfies CSSProperties;", errors: [{ message: msg }] },
    // Declared in one place, used elsewhere: flagged where declared.
    { code: "export const s: React.CSSProperties = { '--ai-padding-md': '2rem' };\n<div style={s} />", errors: [{ message: msg }] },
    { code: "<div style={{ '--ai-color-primary': 'red' }} />", errors: [{ message: msg }] },
  ],
});

console.log('no-manual-theme-vars: all RuleTester cases passed');
