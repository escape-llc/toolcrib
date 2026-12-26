// Table-driven tests for ./local/no-raw-style-writes.js (issue #1303, law T73),
// run through oxlint by ./oxlintRuleTester.mjs. Parsed as plain JS + JSX. The rule is this
// repository's own and does not ship, so it lives outside eslint-rules/.
//
// T73: document CSS has one writer. The rule reports the forms contract
// amendment 1 lists (JSX <style>, createElement('style'), insertRule,
// adoptedStyleSheets, setProperty on documentElement) everywhere except in the
// writer module, src/theme/styleWriter.tsx. Messages are asserted by the module
// they name, never by exact wording.

import { RuleTester } from './oxlintRuleTester.mjs';
import { noRawStyleWrites } from './local/no-raw-style-writes.js';

const ruleTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const errors = [{ message: /styleWriter/ }];

const FORMS = [
  'const a = <style>{css}</style>;',
  'const a = <style dangerouslySetInnerHTML={{ __html: css }} />;',
  "document.createElement('style');",
  'document.createElement(`style`);',
  "createElement('style', { nonce }, css);",
  "React.createElement('style');",
  "targetDocument.createElement('style');",
  'sheet.insertRule(rule);',
  'el.sheet.insertRule(rule, 0);',
  'document.adoptedStyleSheets = [sheet];',
  'doc.adoptedStyleSheets.push(sheet);',
  "document.documentElement.style.setProperty('--ai-color-primary', v);",
  'targetDocument.documentElement.style.setProperty(name, v);',
  "document?.documentElement.style.setProperty('--a', v);",
  "const root = document.documentElement; root.style.setProperty('--a', v);",
  'const root = (doc ?? document).documentElement; for (const k in vars) root.style.setProperty(k, vars[k]);',
];

const valid = [
  // Other elements and other writes.
  "el.style.setProperty('--ai-h', v);",
  "ref.current.style.setProperty('--a', v);",
  "document.createElement('div');",
  "document.createElement('meta');",
  "createElement('Style');",
  'const a = <Style />;',
  'const a = <div style={{ color }} />;',
  "doc.querySelector('style');",
  'const n = document.documentElement.clientWidth;',
  "const v = document.documentElement.style.getPropertyValue('--a');",
  "const s = '<style></style>';",
  // The writer module itself, in this repository and as vendored.
  ...FORMS.map(code => ({ code, filename: '/repo/src/theme/styleWriter.tsx' })),
  { code: "document.createElement('style');", filename: '/app/toolcrib/theme/styleWriter.tsx' },
];

const invalid = [
  ...FORMS.map(code => ({ code, errors })),
  // Only the writer module is exempt, not a look-alike name.
  { code: "document.createElement('style');", filename: '/repo/src/theme/myStyleWriter.tsx', errors },
  { code: "document.createElement('style');", filename: '/repo/src/theme/themeContext.tsx', errors },
];

await ruleTester.run('no-raw-style-writes', noRawStyleWrites, { valid, invalid });

console.log('no-raw-style-writes.rule-check: all assertions passed');
