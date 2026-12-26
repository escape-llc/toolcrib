// End-to-end check of the repo's own lint config, `.oxlintrc.json` at the repo
// root (issue #1357, contract 2). Every rule the repo enforces is proved to
// report a seeded violation and to pass a clean case, running oxlint with that
// config over fixture files placed where the config's file scopes match
// (src/components/** for toolkit source, demo/** for the consumer-style app).
//
// The per-rule *.rule-check.mjs files prove each rule's logic under ESLint's
// RuleTester; this file proves the same rules are wired and firing under
// oxlint, on TypeScript syntax, through the shipped config. Fixture code is
// reused from those files. Run as a plain node script (`npm run
// test-eslint-rules`), like its siblings. Fixtures are written under src/ and
// demo/ for the run and removed afterwards.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const configPath = path.join(root, '.oxlintrc.json');
const oxlintBin = path.resolve(here, '..', 'node_modules', 'oxlint', 'bin', 'oxlint');

assert.ok(fs.existsSync(configPath), `repo oxlint config is missing: ${configPath} (issue #1357)`);

const FIXTURE = 'zz-oxlint-fixture';
const SRC = 'src/components';
const DEMO = 'demo';

/**
 * One entry per rule. `ns` is the plugin prefix oxlint prints in the code
 * (`ns(rule)`); `dir` the scope the config enables the rule in; `bad` and
 * `good` are lists of source snippets (a snippet goes in its own file, so each
 * one must fire on its own). `file` overrides the fixture file path.
 */
const toolkit = (rule, bad, good, extra = {}) => ({ ns: 'toolcrib-internal', dir: SRC, rule, bad, good, ...extra });
const demo = (rule, bad, good, extra = {}) => ({ ns: 'toolcrib-internal', dir: DEMO, rule, bad, good, ...extra });

const RAW_STYLE_FORMS = [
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

const CASES = [
  // --- the 11 toolcrib-internal rules ---------------------------------
  toolkit(
    'no-unscaled-boxshadow',
    [
      `export const style = { boxShadow: '0 1px 2px rgba(0,0,0,0.2)' };`,
      `export const style = { boxShadow: '0 1px 2px var(--ai-made-up-one), 0 2px 4px var(--ai-made-up-two)' };`,
    ],
    [`export const style = { boxShadow: 'var(--ai-shadow-md)' };`]
  ),
  toolkit(
    'no-unexplained-zindex',
    [`export const style = { zIndex: 500 };`, `export const style = { zIndex: 3 };`],
    [`export const style = { zIndex: 2 };`, `export const style = {\n  // local stacking context\n  zIndex: 500,\n};`]
  ),
  toolkit(
    'no-unscaled-pill-radius',
    [`export const style = { borderRadius: '999px' };`],
    [`export const style = { borderRadius: 'var(--ai-radius-xl)' };`]
  ),
  toolkit(
    'no-computed-prop-before-spread',
    [
      `declare const Foo: any; declare const x: boolean;\nexport function A(props: { disabled?: boolean }) { return <Foo disabled={x || props.disabled} {...props} />; }`,
      `export function B(props: { value?: string }) { return <input value={props.value ?? 'a'} {...props} />; }`,
    ],
    [
      `declare const Foo: any; declare const x: boolean;\nexport function A(props: { disabled?: boolean }) { return <Foo {...props} disabled={x || props.disabled} />; }`,
      `export function B(props: { tabIndex?: number }) { return <div tabIndex={0} {...props} />; }`,
    ]
  ),
  toolkit(
    'no-frozen-controlled-prop',
    [
      `export function Popover({ open: externalOpen, defaultOpen }: { open?: boolean; defaultOpen?: boolean }) {
        const isOpen = externalOpen !== undefined ? externalOpen : defaultOpen;
        return <PopoverPrimitive.Root open={isOpen} />;
      }
      declare const PopoverPrimitive: any;`,
      `export function Field({ value: externalValue, defaultValue }: { value?: string; defaultValue?: string }) {
        return <input value={externalValue !== undefined ? externalValue : defaultValue} />;
      }`,
    ],
    [
      `import { useState } from 'react';
      export function ToggleGroup({ value: externalValue, defaultValue }: { value?: string; defaultValue?: string }) {
        const [internalValue] = useState(defaultValue);
        const currentValue = externalValue !== undefined ? externalValue : internalValue;
        return <Root value={currentValue} />;
      }
      declare const Root: any;`,
      `export function Field({ value: externalValue }: { value?: string }) { return <input value={externalValue} />; }`,
    ]
  ),
  toolkit(
    'no-missing-use-client',
    [
      `import { useState } from 'react';\nexport function useFoo() { return useState(0); }`,
      `import { createContext } from 'react';\nexport const Ctx = createContext<{ id: string } | null>(null);`,
      `export function helper() { return window.innerWidth; }`,
      `import { Component } from 'react';\nexport class Boundary extends Component {}`,
    ],
    [
      `'use client';\nimport { useState } from 'react';\nexport function useFoo() { return useState(0); }`,
      `// a leading comment\n'use client';\nimport { createContext } from 'react';\nexport const Ctx = createContext<{ id: string } | null>(null);`,
      `export function helper() { return 1; }`,
    ]
  ),
  demo(
    'prefer-toolcrib-component',
    [
      `export const a = <button onClick={go}>Save</button>;\ndeclare const go: () => void;`,
      `export const a = <input type="email" />;`,
      `export const a = <a href="/settings">Settings</a>;`,
      `export const a = <select><option>a</option></select>;`,
    ],
    [
      `import { Button } from '#toolcrib';\nexport const a = <Button onClick={go}>Save</Button>;\ndeclare const go: () => void;`,
      `export const a = <input type="hidden" name="csrf" value="t" />;`,
      `export const a = <div><span>x</span><p>y</p></div>;`,
    ]
  ),
  demo(
    'no-literal-style-values',
    [
      `export const a = <div style={{ color: '#fff' }} />;`,
      `export const a = <span style={{ color: 'red' }} />;`,
      `export const a = <div style={{ padding: '12px' }} />;`,
      `export const a = <div style={{ borderRadius: '8px' }} />;`,
    ],
    [
      `export const a = <div style={{ color: 'var(--ai-color-text-muted)', padding: 'var(--ai-padding-md)' }} />;`,
      `export const a = <div style={{ margin: '0 auto', padding: '0.5rem 1em', gap: '2%', color: 'inherit' }} />;`,
    ]
  ),
  demo(
    'no-manual-theme-vars',
    [
      `export const a = <div style={{ '--ai-color-primary': 'red' }} />;`,
      `export const s: React.CSSProperties = { '--ai-color-primary': 'red' };\ndeclare namespace React { type CSSProperties = any }`,
      `document.documentElement.style.setProperty('--ai-color-primary', 'red');`,
      `declare const el: HTMLElement;\nel.style.setProperty('--ai-padding-md', '2rem');`,
    ],
    [
      `export const a = <div style={{ color: 'var(--ai-color-text)' }} />;`,
      `export const a = <div style={{ '--my-gap': '1rem' }} />;`,
      `declare const el: HTMLElement;\nel.style.setProperty('--my-var', '1');`,
      `export const v = getComputedStyle(document.documentElement).getPropertyValue('--ai-color-primary');`,
    ]
  ),
  demo(
    'no-color-scheme-sniffing',
    [
      `window.matchMedia('(prefers-color-scheme: dark)');`,
      `export const QUERY = '(prefers-color-scheme: dark)';`,
      'export const q = `(prefers-color-scheme: ${scheme})`;\ndeclare const scheme: string;',
    ],
    [
      `window.matchMedia('(prefers-reduced-motion: reduce)');`,
      `export const q = '(min-width: 600px)';`,
    ]
  ),
  demo(
    'no-style-props-on-components',
    [
      `export interface CardProps { style?: React.CSSProperties }\ndeclare namespace React { type CSSProperties = any }`,
      `export interface CardProps { className?: string }`,
      `export type CardProps = { className?: string; title: string };`,
      `export interface PanelProps { title: string; className?: string; children?: unknown }`,
    ],
    [
      `export interface CardProps { title: string; onClose?: () => void }`,
      `export type CardProps = { title: string; overrides?: Record<string, string> };`,
      `export interface Styles { style?: object; className?: string }`,
    ]
  ),

  // --- the repo-local rule --------------------------------------------
  {
    ns: 'toolcrib-local',
    dir: SRC,
    rule: 'no-raw-style-writes',
    bad: RAW_STYLE_FORMS,
    good: [
      "export const a = (el: HTMLElement) => el.style.setProperty('--ai-h', '1');",
      "document.createElement('div');",
      "export const s = '<style></style>';",
      'export const a = <div style={{ color: "var(--ai-color-text)" }} />;',
      "export const v = document.documentElement.style.getPropertyValue('--a');",
      "document.querySelector('style');",
    ],
  },
  {
    // the writer module itself is exempt, here and as vendored
    ns: 'toolcrib-local',
    dir: SRC,
    file: 'styleWriter.tsx',
    rule: 'no-raw-style-writes',
    bad: [],
    good: RAW_STYLE_FORMS,
  },
  {
    // only the writer module is exempt, not a look-alike name
    ns: 'toolcrib-local',
    dir: SRC,
    file: 'myStyleWriter.tsx',
    rule: 'no-raw-style-writes',
    bad: ["document.createElement('style');"],
    good: [],
  },

  // --- built-in ESLint rules the config enables ------------------------
  {
    ns: 'eslint',
    dir: SRC,
    rule: 'no-restricted-globals',
    bad: ['export const mode = process.env.NODE_ENV;'],
    good: ["export const mode = (globalThis as { x?: string }).x;"],
  },
  {
    ns: 'eslint',
    dir: DEMO,
    rule: 'no-restricted-imports',
    bad: [
      "import { Button } from '../src/index';\nexport const b = Button;",
      "import { Button } from '../../src/components/Button';\nexport const b = Button;",
    ],
    good: ["import { Button } from '#toolcrib';\nexport const b = Button;"],
  },

  // --- React hooks and the React compiler rules ------------------------
  {
    ns: null,
    dir: SRC,
    rule: 'rules-of-hooks',
    bad: [
      "import { useState } from 'react';\nexport function C({ on }: { on: boolean }) {\n  if (on) { const [v] = useState(0); return v; }\n  return 0;\n}",
    ],
    good: [
      "import { useState } from 'react';\nexport function C({ on }: { on: boolean }) {\n  const [v] = useState(0);\n  return on ? v : 0;\n}",
    ],
  },
  {
    // the React compiler set, behind the `react-hooks-js` alias
    ns: 'react-hooks-js',
    dir: SRC,
    rule: 'immutability',
    bad: [
      "import { useState } from 'react';\nexport function C() {\n  const [n] = useState(0);\n  let total = 0;\n  const add = () => { total += n; };\n  return <p onClick={add}>{total}</p>;\n}",
      "import { useState } from 'react';\nexport function C() {\n  const [n] = useState(0);\n  const seen: number[] = [];\n  const add = () => { seen.push(n); };\n  return <p onClick={add}>{n}</p>;\n}",
    ],
    good: [
      "import { useState } from 'react';\nexport function C() {\n  const [n] = useState(0);\n  const seen: number[] = [];\n  seen.push(n);\n  return <p>{seen.length}</p>;\n}",
    ],
  },
];

// --- write fixtures -----------------------------------------------------
const fixtureDirs = [path.join(root, SRC, FIXTURE), path.join(root, DEMO, FIXTURE)];
const cleanup = () => {
  for (const d of fixtureDirs) fs.rmSync(d, { recursive: true, force: true });
};

const files = []; // { rel, kind, spec, index }
try {
  cleanup();
  let n = 0;
  for (const spec of CASES) {
    for (const kind of ['bad', 'good']) {
      spec[kind].forEach((code, index) => {
        n += 1;
        // Real-location cases (styleWriter.tsx) need an exact file name, so
        // they live in their own subdirectory of the fixture directory.
        const name = spec.file ?? `${kind}-${String(n).padStart(3, '0')}-${spec.rule}.tsx`;
        const rel = spec.file ? `${spec.dir}/${FIXTURE}/${kind}-${n}/theme/${name}` : `${spec.dir}/${FIXTURE}/${name}`;
        const abs = path.join(root, rel);
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, code);
        files.push({ rel, kind, spec, index });
      });
    }
  }
  assert.ok(files.length > 60, `expected a large fixture set, got ${files.length}`);

  // --- run oxlint with the repo config ----------------------------------
  const targets = [`${SRC}/${FIXTURE}`, `${DEMO}/${FIXTURE}`].filter((t) =>
    fs.existsSync(path.join(root, t))
  );
  const run = spawnSync(process.execPath, [oxlintBin, '-c', '.oxlintrc.json', '--no-ignore', '--format', 'json', ...targets], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  let report;
  try {
    report = JSON.parse(run.stdout);
  } catch {
    assert.fail(`oxlint did not print JSON (status ${run.status}):\n${run.stdout}\n${run.stderr}`);
  }
  const diagnostics = (report.diagnostics ?? []).map((d) => ({ ...d, filename: d.filename.replace(/\\/g, '/') }));

  // --- assertions -------------------------------------------------------
  const matches = (spec, d) => {
    const code = String(d.code ?? '');
    return code.endsWith(`(${spec.rule})`) && (spec.ns === null || code.startsWith(`${spec.ns}(`));
  };
  const failures = [];
  for (const { rel, kind, spec } of files) {
    const own = diagnostics.filter((d) => d.filename === rel || d.filename.endsWith(`/${rel}`));
    const parseErrors = own.filter((d) => /parse|syntax|expected/i.test(String(d.message ?? '')) && !d.code);
    if (parseErrors.length) failures.push(`${rel}: oxlint could not parse the fixture: ${parseErrors[0].message}`);
    const hits = own.filter((d) => matches(spec, d));
    if (kind === 'bad' && hits.length === 0)
      failures.push(`${spec.rule}: should report a seeded violation in ${rel} (got ${own.map((d) => d.code)})`);
    if (kind === 'good' && hits.length > 0) failures.push(`${spec.rule}: should pass the clean case ${rel} (got ${hits.map((d) => d.message)})`);
  }
  assert.deepEqual(failures, [], `\n${failures.join('\n')}`);
} finally {
  cleanup();
}

console.log('oxlint-repo-config.rule-check: all assertions passed');
