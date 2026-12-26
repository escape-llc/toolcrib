// A RuleTester-shaped harness that runs each case through oxlint (issue #1357).
//
// The per-rule *.rule-check.mjs files used ESLint's RuleTester with
// typescript-eslint's parser. typescript-eslint cannot load under TypeScript 7,
// and the repo lints with oxlint, so the same tables now run through the real
// linter: `new RuleTester(config).run(name, rule, { valid, invalid })` keeps the
// ESLint call shape, so a case table is unchanged (code, options, filename,
// errors with a message string or RegExp, optional line and column).
//
// How a case runs: the rule is located by identity in the rule modules below,
// wrapped in a generated oxlint JS plugin, and each case is written to its own
// file in a temp directory; one oxlint process lints a whole `run()` table.
// A case with `options` gets a per-file rule override. A valid case must produce
// no diagnostic at all (a parse error counts); an invalid case must produce
// exactly the listed errors, in source order.
//
// Parser choice: no `languageOptions.parser` means a `.jsx` file (what espree
// with JSX accepted); `parser: typescriptParser` means `.tsx`.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const oxlintBin = path.resolve(here, '..', 'node_modules', 'oxlint', 'bin', 'oxlint');

/** Marker for `languageOptions.parser`: parse the case as TypeScript with JSX. */
export const typescriptParser = Object.freeze({ name: 'oxlint-typescript' });

const MODULE_DIRS = [path.resolve(here, '..', '..', 'eslint-rules'), here, path.join(here, 'local')];

/** Finds where a rule object is exported (a module export, or a plugin's `rules`). */
async function locateRule(rule) {
  for (const dir of MODULE_DIRS) {
    for (const file of fs.readdirSync(dir).filter((f) => /\.(js|mjs)$/.test(f) && !/rule-check/.test(f))) {
      let mod;
      try {
        mod = await import(pathToFileURL(path.join(dir, file)).href);
      } catch {
        continue;
      }
      for (const [exportName, value] of Object.entries(mod)) {
        if (value === rule) return { url: pathToFileURL(path.join(dir, file)).href, access: `mod[${JSON.stringify(exportName)}]` };
        const rules = value && typeof value === 'object' ? value.rules : undefined;
        for (const [ruleName, r] of Object.entries(rules ?? {})) {
          if (r === rule) {
            return { url: pathToFileURL(path.join(dir, file)).href, access: `mod[${JSON.stringify(exportName)}].rules[${JSON.stringify(ruleName)}]` };
          }
        }
      }
      const def = mod.default;
      for (const [ruleName, r] of Object.entries(def?.rules ?? {})) {
        if (r === rule) return { url: pathToFileURL(path.join(dir, file)).href, access: `mod.default.rules[${JSON.stringify(ruleName)}]` };
      }
    }
  }
  throw new Error('oxlintRuleTester: rule object not found in eslint-rules/, scripts/eslint-rules/ or scripts/eslint-rules/local/');
}

const PLUGIN = 'rt';
const RULE = 'rule';
const toPosix = (p) => p.split(path.sep).join('/');

/** Writes the generated plugin and returns the oxlint config skeleton. */
function writePlugin(tmp, located) {
  const pluginFile = path.join(tmp, 'plugin.mjs');
  fs.writeFileSync(
    pluginFile,
    `import * as mod from ${JSON.stringify(located.url)};\n` +
      `export default { meta: { name: ${JSON.stringify(PLUGIN)} }, rules: { ${RULE}: ${located.access} } };\n`
  );
  return { jsPlugins: ['./plugin.mjs'], categories: { correctness: 'off' }, rules: {}, overrides: [] };
}

/** Runs oxlint from `cwd` with the config at `configFile`; returns its parsed report. */
function runOxlint(cwd, configFile, args) {
  const run = spawnSync(process.execPath, [oxlintBin, '-c', configFile, '--format', 'json', ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  try {
    return JSON.parse(run.stdout);
  } catch {
    assert.fail(`oxlint did not print JSON (status ${run.status}):\n${run.stdout}\n${run.stderr}`);
  }
}

const labelOf = (d) => d.labels?.[0]?.span ?? { line: 0, column: 0 };
const bySource = (a, b) => labelOf(a).line - labelOf(b).line || labelOf(a).column - labelOf(b).column;

function matches(expected, actual) {
  return expected instanceof RegExp ? expected.test(actual) : expected === actual;
}

/**
 * Lints `files` (relative paths under `cwd`) with the located rule enabled and
 * returns the rule's own diagnostics per file, plus any parse or other errors.
 */
export async function lintWithRule(rule, cwd, files, optionsByFile = {}) {
  const located = await locateRule(rule);
  fs.mkdirSync(cwd, { recursive: true });
  const config = writePlugin(cwd, located);
  config.rules[`${PLUGIN}/${RULE}`] = 'error';
  for (const [file, options] of Object.entries(optionsByFile)) {
    config.overrides.push({ files: [toPosix(file)], rules: { [`${PLUGIN}/${RULE}`]: ['error', ...options] } });
  }
  fs.writeFileSync(path.join(cwd, '.oxlintrc.json'), JSON.stringify(config, null, 2));
  const diagnostics = runOxlint(cwd, '.oxlintrc.json', files.map(toPosix)).diagnostics ?? [];
  const norm = (f) => f.replace(/\\/g, '/');
  const result = new Map(files.map((f) => [toPosix(f), { rule: [], other: [] }]));
  for (const d of diagnostics) {
    const entry = result.get(norm(d.filename));
    if (!entry) continue;
    (d.code === `${PLUGIN}(${RULE})` ? entry.rule : entry.other).push(d);
  }
  for (const entry of result.values()) entry.rule.sort(bySource);
  return result;
}

/**
 * Lints existing paths (files or directories) under `cwd` with only the located
 * rule enabled, the config living in a throwaway directory so nothing in `cwd`
 * is touched. Returns { numberOfFiles, ruleDiagnostics, otherDiagnostics }.
 */
export async function lintTree(rule, cwd, targets) {
  const located = await locateRule(rule);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-rt-'));
  try {
    const config = writePlugin(tmp, located);
    config.rules[`${PLUGIN}/${RULE}`] = 'error';
    const configFile = path.join(tmp, '.oxlintrc.json');
    fs.writeFileSync(configFile, JSON.stringify(config, null, 2));
    const report = runOxlint(cwd, configFile, targets.map(toPosix));
    const diagnostics = report.diagnostics ?? [];
    return {
      numberOfFiles: report.number_of_files,
      ruleDiagnostics: diagnostics.filter((d) => d.code === `${PLUGIN}(${RULE})`),
      otherDiagnostics: diagnostics.filter((d) => d.code !== `${PLUGIN}(${RULE})`),
    };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export class RuleTester {
  #config;

  constructor(config = {}) {
    this.#config = config;
  }

  async run(name, rule, { valid = [], invalid = [] }) {
    const ts = this.#config.languageOptions?.parser === typescriptParser;
    const ext = ts ? 'tsx' : 'jsx';
    const cases = [
      ...valid.map((c, i) => ({ kind: 'valid', index: i, c: typeof c === 'string' ? { code: c } : c })),
      ...invalid.map((c, i) => ({ kind: 'invalid', index: i, c })),
    ];
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-rt-'));
    try {
      const files = [];
      const optionsByFile = {};
      cases.forEach((entry, n) => {
        const given = entry.c.filename ? entry.c.filename.replace(/^[A-Za-z]:/, '').replace(/^[\\/]+/, '') : `file.${ext}`;
        entry.file = toPosix(path.join(`case-${n}`, given));
        const abs = path.join(tmp, entry.file);
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, entry.c.code);
        files.push(entry.file);
        if (entry.c.options) optionsByFile[entry.file] = entry.c.options;
      });
      const results = await lintWithRule(rule, tmp, files, optionsByFile);
      for (const entry of cases) {
        const { rule: found, other } = results.get(entry.file);
        const label = `${name} [${entry.kind} #${entry.index}]: ${JSON.stringify(entry.c.code)}`;
        assert.deepEqual(
          other.map((d) => d.message),
          [],
          `${label}: oxlint reported a parse or config problem`
        );
        if (entry.kind === 'valid') {
          assert.deepEqual(
            found.map((d) => d.message),
            [],
            `${label}: expected no errors`
          );
          continue;
        }
        const expected = entry.c.errors;
        assert.ok(Array.isArray(expected), `${label}: an invalid case lists its errors`);
        assert.equal(
          found.length,
          expected.length,
          `${label}: expected ${expected.length} error(s), got ${found.length}: ${JSON.stringify(found.map((d) => d.message))}`
        );
        expected.forEach((wanted, i) => {
          // ESLint lets an expected error be a bare string or RegExp (a message match).
          const want = typeof wanted === 'string' || wanted instanceof RegExp ? { message: wanted } : wanted;
          const got = found[i];
          if (want.message !== undefined) {
            assert.ok(matches(want.message, got.message), `${label}: error ${i} message ${JSON.stringify(got.message)} does not match ${want.message}`);
          }
          const span = labelOf(got);
          if (want.line !== undefined) assert.equal(span.line, want.line, `${label}: error ${i} line`);
          if (want.column !== undefined) assert.equal(span.column, want.column, `${label}: error ${i} column`);
        });
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
}
