// End-to-end check of ../../eslint-rules/index.js, the plugin entry point
// toolcrib's CLI wires into a consumer's lint config. The per-rule
// *.rule-check.mjs files prove each rule in isolation; this one proves the
// packaged plugin: (a) loaded as an ESLint flat-config plugin through
// configs.recommended, and (b) loaded as an oxlint JS plugin through the same
// .oxlintrc.json shape `toolcrib init` writes, on TypeScript syntax. In both,
// all eleven rules fire in app code and none fire under toolcrib/**.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ESLint } from 'eslint';

const here = path.dirname(fileURLToPath(import.meta.url));
const rulesDir = path.resolve(here, '..', '..', 'eslint-rules');
const plugin = (await import(pathToFileURL(path.join(rulesDir, 'index.js')).href)).default;

const RULES = [
  'no-unexplained-zindex',
  'no-computed-prop-before-spread',
  'no-missing-use-client',
  'no-frozen-controlled-prop',
  'prefer-toolcrib-component',
  'no-literal-style-values',
  'no-manual-theme-vars',
  'no-color-scheme-sniffing',
  'no-style-props-on-components',
  'manifest-constraints',
  'no-raw-observer',
];

// --- shape -------------------------------------------------------------
assert.equal(plugin.meta.name, 'toolcrib');
assert.deepEqual(Object.keys(plugin.rules).sort(), [...RULES].sort());
assert.ok(Array.isArray(plugin.configs.recommended), 'configs.recommended is a flat config array');
const recommended = plugin.configs.recommended[0];
assert.equal(plugin.configs.recommended.length, 2);
assert.ok(recommended.ignores.includes('toolcrib/**'));
assert.equal(recommended.plugins.toolcrib, plugin);
for (const name of RULES) assert.equal(recommended.rules[`toolcrib/${name}`], 'error', name);
// Issue #1425 (A1, A2): test files are exempt from no-missing-use-client only; no second plugin registration.
const TEST_GLOBS = ['**/e2e/**', '**/*.spec.*', '**/*.test.*'];
assert.deepEqual(plugin.configs.recommended[1], {
  files: TEST_GLOBS,
  rules: { 'toolcrib/no-missing-use-client': 'off' },
});

// A test-file-shaped source: a hook and a `document` read in a callback, no 'use client'.
const TEST_SRC = `import { useState } from 'react';
export const probe = () => { useState(0); return [1].map(() => document.title); };
`;
const USE_CLIENT_ID = 'toolcrib/no-missing-use-client';

// Triggers all eleven rules (TS syntax for oxlint; the JS variant strips it,
// and no-style-props-on-components needs TS nodes so it has its own check).
const TSX = `import { useState } from 'react';
type P = { disabled?: boolean; value?: string; defaultValue?: string };
export type CardProps = { className?: string };
export function A(props: P) {
  const [x] = useState<boolean>(false);
  const ro = new ResizeObserver(() => {});
  ro.disconnect();
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  if (dark.matches) return null;
  return (<div style={{ '--ai-color-primary': 'red' }}><button style={{ zIndex: 500, color: '#ff0000' }}>b</button><Foo disabled={x || props.disabled} {...props} /></div>);
}
export function B({ value, defaultValue }: P) { return <Bar value={value !== undefined ? value : defaultValue} />; }
declare const Foo: (p: P) => null;
declare const Bar: (p: P) => null;
declare const Modal: any;
declare const Card: any;
export function C() { return <Modal><Card.Header /></Modal>; }
`;
const JSX = `import { useState } from 'react';
export function A(props) {
  const [x] = useState(false);
  const ro = new ResizeObserver(() => {});
  ro.disconnect();
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  if (dark.matches) return null;
  return (<div style={{ '--ai-color-primary': 'red' }}><button style={{ zIndex: 500, color: '#ff0000' }}>b</button><Foo disabled={x || props.disabled} {...props} /></div>);
}
export function B({ value, defaultValue }) { return <Bar value={value !== undefined ? value : defaultValue} />; }
export function C() { return <Modal><Card.Header /></Modal>; }
`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-plugin-check-'));
try {
  // --- (a) ESLint ------------------------------------------------------
  const eslint = new ESLint({
    cwd: tmp,
    overrideConfigFile: true,
    overrideConfig: [
      { languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } } },
      ...plugin.configs.recommended,
    ],
  });
  const ids = async (filePath, text = JSX) => {
    const [result] = await eslint.lintText(text, { filePath: path.join(tmp, filePath) });
    return new Set(result.messages.map((m) => m.ruleId).filter(Boolean));
  };
  const eslintApp = await ids('src/App.jsx');
  // no-style-props-on-components is TS-only (a no-op under ESLint's default parser); it is checked below.
  for (const name of RULES.filter((n) => n !== 'no-style-props-on-components'))
    assert.ok(eslintApp.has(`toolcrib/${name}`), `ESLint: ${name} should fire in app code (got ${[...eslintApp]})`);
  assert.ok(!eslintApp.has('toolcrib/no-style-props-on-components'), 'ESLint+espree: no-style-props-on-components is a no-op');
  // The TypeScript-only rule (no-style-props-on-components) is proved on TSX under oxlint in (b).
  const eslintVendored = await ids('toolcrib/x/Comp.jsx');
  assert.deepEqual([...eslintVendored].filter((id) => id.startsWith('toolcrib/')), [], 'ESLint: nothing fires under toolcrib/**');

  // Test files (root e2e/, *.test.*, and a nested app's e2e/) are exempt; the same source in app code is not.
  assert.ok((await ids('src/probe.jsx', TEST_SRC)).has(USE_CLIENT_ID), 'ESLint: control source fires in app code');
  for (const rel of ['e2e/x.spec.js', 'src/a.test.jsx', 'app/e2e/y.spec.js'])
    assert.ok(!(await ids(rel, TEST_SRC)).has(USE_CLIENT_ID), `ESLint: no-missing-use-client must not fire in ${rel}`);

  // --- (b) oxlint ------------------------------------------------------
  const oxlintBin = path.resolve(here, '..', 'node_modules', 'oxlint', 'bin', 'oxlint');
  const pluginSpecifier = path.relative(tmp, path.join(rulesDir, 'index.js')).split(path.sep).join('/');
  // The config is exactly what `toolcrib init` writes (newOxlintConfig), with only the plugin path rebased to this tmp dir.
  const { newOxlintConfig } = await import(pathToFileURL(path.resolve(here, '..', '..', 'cli', 'src', 'lib', 'lintConfig.js')).href);
  const config = { ...JSON.parse(newOxlintConfig()), jsPlugins: [pluginSpecifier] };
  fs.writeFileSync(path.join(tmp, '.oxlintrc.json'), JSON.stringify(config, null, 2));
  for (const rel of ['src/App.tsx', 'toolcrib/x/Comp.tsx']) {
    fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
    fs.writeFileSync(path.join(tmp, rel), TSX);
  }
  for (const rel of ['src/probe.tsx', 'e2e/x.spec.ts', 'src/a.test.tsx', 'app/e2e/y.spec.ts']) {
    fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
    fs.writeFileSync(path.join(tmp, rel), TEST_SRC);
  }
  const run = spawnSync(process.execPath, [oxlintBin, '-c', '.oxlintrc.json', '--format', 'json', 'src', 'toolcrib', 'e2e', 'app'], {
    cwd: tmp,
    encoding: 'utf8',
  });
  let report;
  try {
    report = JSON.parse(run.stdout);
  } catch {
    assert.fail(`oxlint did not print JSON (status ${run.status}):\n${run.stdout}\n${run.stderr}`);
  }
  const diagnostics = report.diagnostics ?? [];
  const norm = (f) => f.replace(/\\/g, '/');
  const codes = (prefix) =>
    new Set(diagnostics.filter((d) => norm(d.filename).startsWith(prefix)).map((d) => d.code));
  const oxApp = codes('src/App.tsx');
  for (const name of RULES) assert.ok(oxApp.has(`toolcrib(${name})`), `oxlint: ${name} should fire in app code (got ${[...oxApp]})`);
  assert.ok(codes('src/probe.tsx').has('toolcrib(no-missing-use-client)'), 'oxlint: control source fires in app code');
  for (const rel of ['e2e/x.spec.ts', 'src/a.test.tsx', 'app/e2e/y.spec.ts'])
    assert.ok(!codes(rel).has('toolcrib(no-missing-use-client)'), `oxlint: no-missing-use-client must not fire in ${rel}`);
  assert.deepEqual([...codes('toolcrib/')], [], 'oxlint: nothing fires under toolcrib/**');
  assert.ok(
    !diagnostics.some((d) => /parse|syntax/i.test(String(d.code ?? '') + String(d.message ?? ''))),
    'oxlint parsed the TypeScript fixture without errors'
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('plugin.rule-check: all assertions passed');
