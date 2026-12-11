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
import tseslint from 'typescript-eslint';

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
assert.equal(plugin.configs.recommended.length, 1);
assert.ok(recommended.ignores.includes('toolcrib/**'));
assert.equal(recommended.plugins.toolcrib, plugin);
for (const name of RULES) assert.equal(recommended.rules[`toolcrib/${name}`], 'error', name);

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
  const ids = async (filePath) => {
    const [result] = await eslint.lintText(JSX, { filePath: path.join(tmp, filePath) });
    return new Set(result.messages.map((m) => m.ruleId).filter(Boolean));
  };
  const eslintApp = await ids('src/App.jsx');
  // no-style-props-on-components is TS-only (a no-op under espree); it is checked below.
  for (const name of RULES.filter((n) => n !== 'no-style-props-on-components'))
    assert.ok(eslintApp.has(`toolcrib/${name}`), `ESLint: ${name} should fire in app code (got ${[...eslintApp]})`);
  assert.ok(!eslintApp.has('toolcrib/no-style-props-on-components'), 'ESLint+espree: no-style-props-on-components is a no-op');
  const tsEslint = new ESLint({
    cwd: tmp,
    overrideConfigFile: true,
    overrideConfig: [
      { languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } },
      ...plugin.configs.recommended,
    ],
  });
  const [tsResult] = await tsEslint.lintText(TSX, { filePath: path.join(tmp, 'src/App.tsx') });
  assert.ok(
    tsResult.messages.some((m) => m.ruleId === 'toolcrib/no-style-props-on-components'),
    'ESLint+typescript-eslint: no-style-props-on-components should fire on a CardProps type'
  );
  const eslintVendored = await ids('toolcrib/x/Comp.jsx');
  assert.deepEqual([...eslintVendored].filter((id) => id.startsWith('toolcrib/')), [], 'ESLint: nothing fires under toolcrib/**');

  // --- (b) oxlint ------------------------------------------------------
  const oxlintBin = path.resolve(here, '..', 'node_modules', 'oxlint', 'bin', 'oxlint');
  const pluginSpecifier = path.relative(tmp, path.join(rulesDir, 'index.js')).split(path.sep).join('/');
  const config = {
    jsPlugins: [pluginSpecifier],
    rules: Object.fromEntries(RULES.map((n) => [`toolcrib/${n}`, 'error'])),
    overrides: [{ files: ['toolcrib/**'], rules: Object.fromEntries(RULES.map((n) => [`toolcrib/${n}`, 'off'])) }],
  };
  fs.writeFileSync(path.join(tmp, '.oxlintrc.json'), JSON.stringify(config, null, 2));
  for (const rel of ['src/App.tsx', 'toolcrib/x/Comp.tsx']) {
    fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
    fs.writeFileSync(path.join(tmp, rel), TSX);
  }
  const run = spawnSync(process.execPath, [oxlintBin, '-c', '.oxlintrc.json', '--format', 'json', 'src', 'toolcrib'], {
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
  const oxApp = codes('src/');
  for (const name of RULES) assert.ok(oxApp.has(`toolcrib(${name})`), `oxlint: ${name} should fire in app code (got ${[...oxApp]})`);
  assert.deepEqual([...codes('toolcrib/')], [], 'oxlint: nothing fires under toolcrib/**');
  assert.ok(
    !diagnostics.some((d) => /parse|syntax/i.test(String(d.code ?? '') + String(d.message ?? ''))),
    'oxlint parsed the TypeScript fixture without errors'
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('plugin.rule-check: all assertions passed');
