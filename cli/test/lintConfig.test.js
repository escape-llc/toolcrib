import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { useTmpDir } from './helpers/tree.js';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  RULE_NAMES,
  PLUGIN_SPECIFIER,
  OXLINT_RANGE,
  detectLintSetup,
  proposeOxlintConfig,
  newOxlintConfig,
  proposePackageJsonLint,
  checkOxlintDependency,
  eslintSnippet,
  eslintLegacyNote,
  planLintWiring,
  isLintWired,
  oxlintManualSnippet,
} from '../src/lib/lintConfig.js';

// Issue #1425 contract (amended): test files are exempt from this one rule only.
const USE_CLIENT = 'toolcrib/no-missing-use-client';
const TEST_GLOBS = ['**/e2e/**', '**/*.spec.*', '**/*.test.*'];
const testOverrides = (obj) => (obj.overrides ?? []).filter((o) => o.files.includes('**/e2e/**'));

const REPO_ESLINT_RULES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'eslint-rules');

// LAWS.md X24: `RULE_NAMES` equals the rule files (the law half of the row; idempotence below is an example).
describe('RULE_NAMES (LAWS.md X24)', () => {
  it('matches the rule files in the repo-root eslint-rules/ directory and the plugin entry point', async () => {
    const files = fs
      .readdirSync(REPO_ESLINT_RULES)
      .filter((f) => f.endsWith('.js') && f !== 'index.js')
      .map((f) => f.replace(/\.js$/, ''))
      .sort();
    expect([...RULE_NAMES].sort()).toEqual(files);

    const plugin = (await import(pathToFileURL(path.join(REPO_ESLINT_RULES, 'index.js')).href)).default;
    expect(Object.keys(plugin.rules).sort()).toEqual([...RULE_NAMES].sort());
  });
});

describe('lintConfig', () => {
  const tmp = useTmpDir('toolcrib-lint-test-');
  let tmpDir;

  const write = (name, content = '{}') => fs.writeFileSync(path.join(tmpDir, name), content);

  beforeEach(() => {
    tmpDir = tmp.dir;
  });

  describe('detectLintSetup', () => {
    it('reports none when there is no lint config', () => {
      expect(detectLintSetup(tmpDir, {})).toEqual({ kind: 'none' });
    });

    it('detects .oxlintrc.json, and it wins over an ESLint config', () => {
      write('eslint.config.js', 'export default [];');
      write('.oxlintrc.json');
      expect(detectLintSetup(tmpDir, {})).toEqual({ kind: 'oxlint', file: '.oxlintrc.json' });
    });

    it('detects a flat ESLint config', () => {
      write('eslint.config.mjs', 'export default [];');
      expect(detectLintSetup(tmpDir, {})).toEqual({ kind: 'eslint', file: 'eslint.config.mjs' });
    });

    it('detects legacy .eslintrc files and package.json eslintConfig', () => {
      write('.eslintrc.json');
      expect(detectLintSetup(tmpDir, {})).toEqual({ kind: 'eslint-legacy', file: '.eslintrc.json' });
      fs.rmSync(path.join(tmpDir, '.eslintrc.json'));
      expect(detectLintSetup(tmpDir, { eslintConfig: { extends: 'x' } })).toEqual({ kind: 'eslint-legacy', file: 'package.json' });
    });

    it('prefers flat config over a legacy file', () => {
      write('.eslintrc.json');
      write('eslint.config.js', 'export default [];');
      expect(detectLintSetup(tmpDir, {}).kind).toBe('eslint');
    });
  });

  describe('proposeOxlintConfig', () => {
    const ruleKeys = RULE_NAMES.map((n) => `toolcrib/${n}`);

    it('adds the plugin, every rule and the toolcrib/** override', () => {
      const result = proposeOxlintConfig('{ "plugins": ["react"] }\n');
      expect(result.changed).toBe(true);
      const obj = JSON.parse(result.proposed);
      expect(obj.plugins).toEqual(['react']);
      expect(obj.jsPlugins).toEqual([PLUGIN_SPECIFIER]);
      for (const key of ruleKeys) expect(obj.rules[key]).toBe('error');
      const override = obj.overrides.find((o) => o.files.includes('toolcrib/**'));
      for (const key of ruleKeys) expect(override.rules[key]).toBe('off');
      expect(result.proposed.endsWith('\n')).toBe(true);
    });

    it('is idempotent: a second run changes nothing', () => {
      const first = proposeOxlintConfig('{}');
      const second = proposeOxlintConfig(first.proposed);
      expect(second.changed).toBe(false);
    });

    it('keeps a consumer\'s own severity, including "off"', () => {
      const result = proposeOxlintConfig(
        JSON.stringify({ rules: { 'toolcrib/no-literal-style-values': 'off', 'toolcrib/no-unexplained-zindex': 'warn' } })
      );
      const obj = JSON.parse(result.proposed);
      expect(obj.rules['toolcrib/no-literal-style-values']).toBe('off');
      expect(obj.rules['toolcrib/no-unexplained-zindex']).toBe('warn');
      expect(obj.rules['toolcrib/no-missing-use-client']).toBe('error');
    });

    it('keeps an existing { name, specifier } plugin entry instead of adding a second one', () => {
      const result = proposeOxlintConfig(
        JSON.stringify({ jsPlugins: [{ name: 'tc', specifier: './toolcrib/eslint-rules/index.js' }, 'other-plugin'] })
      );
      const obj = JSON.parse(result.proposed);
      expect(obj.jsPlugins).toEqual([{ name: 'tc', specifier: './toolcrib/eslint-rules/index.js' }, 'other-plugin']);
    });

    it('adds any missing rule to an existing toolcrib/** override as off', () => {
      const result = proposeOxlintConfig(
        JSON.stringify({ overrides: [{ files: ['toolcrib/**'], rules: { 'toolcrib/no-unexplained-zindex': 'off' } }] })
      );
      const obj = JSON.parse(result.proposed);
      const vendored = obj.overrides.filter((o) => o.files.includes('toolcrib/**'));
      expect(vendored).toHaveLength(1);
      for (const key of ruleKeys) expect(vendored[0].rules[key]).toBe('off');
    });

    it('reports JSONC (comments) as unparseable', () => {
      expect(proposeOxlintConfig('{\n // comment\n "rules": {}\n}')).toEqual({ unparseable: true });
    });

    it.each([
      ['a string rules', '{"rules":"x"}'],
      ['an array rules', '{"rules":[]}'],
      ['an object overrides', '{"overrides":{}}'],
      ['a matching override with string rules', '{"overrides":[{"files":["toolcrib/**"],"rules":"x"}]}'],
    ])('reports %s as unparseable instead of throwing', (_name, text) => {
      expect(proposeOxlintConfig(text)).toEqual({ unparseable: true });
    });

    it('adds the test-file override, exempting only no-missing-use-client (A1)', () => {
      const obj = JSON.parse(proposeOxlintConfig('{}').proposed);
      expect(obj.overrides).toEqual([
        { files: ['toolcrib/**'], rules: Object.fromEntries(RULE_NAMES.map((n) => [`toolcrib/${n}`, 'off'])) },
        { files: TEST_GLOBS, rules: { [USE_CLIENT]: 'off' } },
      ]);
      expect(obj.rules[USE_CLIENT]).toBe('error'); // app code keeps error (A11)
    });

    it('adds the rule as off to a matched test override that lacks it, leaving its other rules alone (A3, A5)', () => {
      const result = proposeOxlintConfig(
        JSON.stringify({ overrides: [{ files: ['**/e2e/**', 'custom/**'], rules: { 'toolcrib/no-raw-observer': 'warn' } }] })
      );
      const obj = JSON.parse(result.proposed);
      const matches = testOverrides(obj);
      expect(matches).toHaveLength(1);
      expect(matches[0].files).toEqual(['**/e2e/**', 'custom/**']);
      expect(matches[0].rules[USE_CLIENT]).toBe('off');
      expect(matches[0].rules['toolcrib/no-raw-observer']).toBe('warn');
    });

    it('keeps an existing severity in a matched test override, including "error" (A3)', () => {
      const text = JSON.stringify({ overrides: [{ files: TEST_GLOBS, rules: { [USE_CLIENT]: 'error' } }] });
      const obj = JSON.parse(proposeOxlintConfig(text).proposed);
      expect(testOverrides(obj)).toHaveLength(1);
      expect(testOverrides(obj)[0].rules[USE_CLIENT]).toBe('error');
    });

    it('does not treat an override lacking **/e2e/** as the match: it is untouched and the managed entry is appended (A3)', () => {
      const partial = { files: ['**/*.spec.*', '**/*.test.*'], rules: {} };
      const obj = JSON.parse(proposeOxlintConfig(JSON.stringify({ overrides: [partial] })).proposed);
      expect(obj.overrides).toContainEqual(partial);
      expect(testOverrides(obj)).toEqual([{ files: TEST_GLOBS, rules: { [USE_CLIENT]: 'off' } }]);
    });

    it('reports a matched test override with non-object rules as unparseable (A4)', () => {
      expect(proposeOxlintConfig('{"overrides":[{"files":["**/e2e/**"],"rules":"x"}]}')).toEqual({ unparseable: true });
      expect(proposeOxlintConfig('{"overrides":[{"files":["**/e2e/**"],"rules":[]}]}')).toEqual({ unparseable: true });
    });

    it('adds the test override at most once and a second run is byte-identical (A6)', () => {
      const first = proposeOxlintConfig('{}');
      const second = proposeOxlintConfig(first.proposed);
      expect(second.changed).toBe(false);
      expect(second.proposed).toBe(first.proposed);
      expect(testOverrides(JSON.parse(second.proposed))).toHaveLength(1);
    });

    it('parses text with a UTF-8 BOM', () => {
      const result = proposeOxlintConfig('﻿{ "rules": {} }');
      expect(result.unparseable).toBeUndefined();
      expect(result.changed).toBe(true);
    });
  });

  describe('newOxlintConfig', () => {
    it('has the schema, plugin, eleven error rules and the off override', () => {
      const obj = JSON.parse(newOxlintConfig());
      expect(obj.$schema).toBe('./node_modules/oxlint/configuration_schema.json');
      expect(obj.jsPlugins).toEqual([PLUGIN_SPECIFIER]);
      expect(obj.plugins).toBeUndefined();
      expect(Object.keys(obj.rules)).toHaveLength(11);
      expect(Object.values(obj.rules).every((v) => v === 'error')).toBe(true);
      expect(obj.overrides).toEqual([
        { files: ['toolcrib/**'], rules: Object.fromEntries(RULE_NAMES.map((n) => [`toolcrib/${n}`, 'off'])) },
        { files: TEST_GLOBS, rules: { [USE_CLIENT]: 'off' } },
      ]);
    });

    it('is already complete: proposing against it changes nothing', () => {
      expect(proposeOxlintConfig(newOxlintConfig()).changed).toBe(false);
    });
  });

  describe('oxlintManualSnippet', () => {
    it('shows the three test globs and the no-missing-use-client exemption (A9)', () => {
      const text = oxlintManualSnippet();
      for (const glob of TEST_GLOBS) expect(text).toContain(glob);
      expect(text).toContain('"toolcrib/no-missing-use-client": "off"');
    });
  });

  describe('proposePackageJsonLint', () => {
    it('adds the oxlint devDependency and a lint script', () => {
      const result = proposePackageJsonLint({ name: 'x', scripts: { dev: 'vite' } });
      expect(result.changed).toBe(true);
      expect(result.pkg.devDependencies.oxlint).toBe(OXLINT_RANGE);
      expect(result.pkg.scripts).toEqual({ dev: 'vite', lint: 'oxlint' });
      expect(result.conflicts).toEqual([]);
    });

    it('keeps an existing lint script', () => {
      const result = proposePackageJsonLint({ name: 'x', scripts: { lint: 'custom' } });
      expect(result.pkg.scripts.lint).toBe('custom');
      expect(result.pkg.devDependencies.oxlint).toBe(OXLINT_RANGE);
    });

    it('reports an incompatible existing oxlint as a conflict and does not overwrite it', () => {
      const result = proposePackageJsonLint({ name: 'x', devDependencies: { oxlint: '^0.9.0' } });
      expect(result.conflicts).toHaveLength(1);
      expect(result.conflicts[0]).toMatchObject({ name: 'oxlint', userRange: '^0.9.0', requiredRange: OXLINT_RANGE });
      expect(result.pkg.devDependencies.oxlint).toBe('^0.9.0');
    });

    it('raises an older overlapping oxlint to OXLINT_RANGE and reports the change (#1412)', () => {
      const result = proposePackageJsonLint({ name: 'x', scripts: { lint: 'oxlint' }, devDependencies: { oxlint: '>=1.0.0' } });
      expect(result.pkg.devDependencies.oxlint).toBe(OXLINT_RANGE);
      expect(result.changed).toBe(true); // the raise alone is a change; the lint script already exists
      expect(result.conflicts).toEqual([]);
    });

    it('leaves an oxlint range that is already a subset of OXLINT_RANGE alone (#1412)', () => {
      const pkg = { name: 'x', scripts: { lint: 'oxlint' }, devDependencies: { oxlint: '^1.96.0' } };
      const result = proposePackageJsonLint(pkg);
      expect(result.pkg.devDependencies.oxlint).toBe('^1.96.0');
      expect(result.changed).toBe(false);
    });

    it('does not mutate the input package when raising (#1412)', () => {
      const pkg = { name: 'x', scripts: { lint: 'oxlint' }, devDependencies: { oxlint: '>=1.0.0' } };
      const before = structuredClone(pkg);
      proposePackageJsonLint(pkg);
      expect(pkg).toEqual(before);
    });

    it('checkOxlintDependency reports an older overlapping oxlint as a toRaise entry with a reason (#1412)', () => {
      const entries = checkOxlintDependency({ devDependencies: { oxlint: '>=1.0.0' } });
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ name: 'oxlint', userRange: '>=1.0.0', requiredRange: OXLINT_RANGE });
      expect(typeof entries[0].reason).toBe('string');
      expect(entries[0].reason.length).toBeGreaterThan(0);
    });

    it('checkOxlintDependency reports a conflict only for an incompatible range', () => {
      expect(checkOxlintDependency({})).toEqual([]);
      expect(checkOxlintDependency({ devDependencies: { oxlint: '^1.96.0' } })).toEqual([]);
      expect(checkOxlintDependency({ devDependencies: { oxlint: '^0.9.0' } })).toHaveLength(1);
    });
  });

  describe('messages', () => {
    it('the ESLint snippet names the two lines and the TypeScript caveat', () => {
      const text = eslintSnippet();
      expect(text).toContain("import toolcrib from './toolcrib/eslint-rules/index.js';");
      expect(text).toContain('...toolcrib.configs.recommended');
      expect(text).toContain('below 6.1');
      expect(eslintLegacyNote()).toContain('legacy');
    });
  });

  describe('planLintWiring', () => {
    it('kind none: stages a new .oxlintrc.json and the package.json additions', () => {
      const plan = planLintWiring(tmpDir, { name: 'x' });
      expect(plan.setup.kind).toBe('none');
      expect(plan.configChange.relPath).toBe('.oxlintrc.json');
      expect(plan.configChange.current).toBe('');
      expect(plan.pkgChanged).toBe(true);
      expect(plan.pkg.scripts.lint).toBe('oxlint');
    });

    it('kind oxlint: edits the file, leaves package.json alone, and does not add the dependency', () => {
      write('.oxlintrc.json', '{}');
      const plan = planLintWiring(tmpDir, { name: 'x' });
      expect(plan.configChange.current).toBe('{}');
      expect(plan.pkgChanged).toBe(false);
      expect(plan.pkg.devDependencies).toBeUndefined();
    });

    it('kind oxlint, unparseable: no change, a hand-edit note', () => {
      write('.oxlintrc.json', '{ // hi\n}');
      const plan = planLintWiring(tmpDir, { name: 'x' });
      expect(plan.configChange).toBeNull();
      expect(plan.notes).toHaveLength(1);
    });

    it('kind eslint: prints the snippet, changes nothing; none once wired', () => {
      write('eslint.config.js', 'export default [];');
      const plan = planLintWiring(tmpDir, { name: 'x' });
      expect(plan.configChange).toBeNull();
      expect(plan.pkgChanged).toBe(false);
      expect(plan.notes[0]).toContain('configs.recommended');
      write('eslint.config.js', "import t from './toolcrib/eslint-rules/index.js';");
      expect(planLintWiring(tmpDir, { name: 'x' }).notes).toEqual([]);
    });

    it('kind eslint-legacy: prints the legacy note', () => {
      write('.eslintrc.json');
      expect(planLintWiring(tmpDir, { name: 'x' }).notes[0]).toContain('legacy');
    });
  });

  describe('isLintWired', () => {
    it('is not wired with no config', () => {
      write('package.json', '{}');
      expect(isLintWired(tmpDir)).toEqual({ kind: 'none', wired: false });
    });

    it('is wired when the config references the plugin, and not when it does not', () => {
      write('package.json', '{}');
      write('.oxlintrc.json', '{}');
      expect(isLintWired(tmpDir)).toEqual({ kind: 'oxlint', file: '.oxlintrc.json', wired: false });
      write('.oxlintrc.json', newOxlintConfig());
      expect(isLintWired(tmpDir)).toEqual({ kind: 'oxlint', file: '.oxlintrc.json', wired: true });
    });

    it('reads package.json eslintConfig for the legacy case', () => {
      write('package.json', JSON.stringify({ eslintConfig: { extends: 'x' } }));
      expect(isLintWired(tmpDir)).toEqual({ kind: 'eslint-legacy', file: 'package.json', wired: false });
    });
  });
});
