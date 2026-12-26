// Table-driven tests for ../../eslint-rules/no-color-scheme-sniffing.js (issue
// #1189), run through oxlint by ./oxlintRuleTester.mjs. Parsed as plain JS + JSX.

import { RuleTester } from './oxlintRuleTester.mjs';
import { noColorSchemeSniffing } from '../../eslint-rules/no-color-scheme-sniffing.js';

const ruleTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

// The message points at the theme's own dark-mode value.
const msg = /isDarkMode|dark.?mode|theme/i;

await ruleTester.run('no-color-scheme-sniffing', noColorSchemeSniffing, {
  valid: [
    "window.matchMedia('(prefers-reduced-motion: reduce)');",
    "window.matchMedia('(prefers-contrast: more)');",
    "const s = 'hello world';",
    "const q = '(min-width: 600px)';",
    "const s = 'color-scheme';",
    'const s = `prefers-reduced-motion ${x}`;',
    // A name that isn't a string is not sniffing.
    'const prefersColorScheme = 1;',
    // Dynamic text can't be read statically.
    'window.matchMedia(query);',
  ],
  invalid: [
    { code: "window.matchMedia('(prefers-color-scheme: dark)');", errors: [{ message: msg }] },
    { code: 'window.matchMedia("(prefers-color-scheme: light)");', errors: [{ message: msg }] },
    { code: 'window.matchMedia(`(prefers-color-scheme: dark)`);', errors: [{ message: msg }] },
    // Any string containing the text, not only matchMedia arguments.
    { code: "const QUERY = '(prefers-color-scheme: dark)';", errors: [{ message: msg }] },
    { code: "const s = 'x prefers-color-scheme y';", errors: [{ message: msg }] },
    // Static text of a template with interpolation.
    { code: 'const s = `(prefers-color-scheme: ${scheme})`;', errors: [{ message: msg }] },
    // Ternary arm.
    { code: "const q = on ? '(prefers-color-scheme: dark)' : '(min-width: 1px)';", errors: [{ message: msg }] },
    // Two occurrences, two reports.
    {
      code: "const a = '(prefers-color-scheme: dark)'; const b = '(prefers-color-scheme: light)';",
      errors: [{ message: msg }, { message: msg }],
    },
    // In JSX.
    { code: "<Foo query=\"(prefers-color-scheme: dark)\" />", errors: [{ message: msg }] },
  ],
});

console.log('no-color-scheme-sniffing: all RuleTester cases passed');
