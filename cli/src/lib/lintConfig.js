import path from 'node:path';
import { readTextIfExists, fileExists } from './project.js';
import { resolveDependencyDecisions, buildProposedPackageJson } from './deps.js';

// Must match init.js's TOOLKIT_DIR ('./toolcrib'). The CLI can't import from
// eslint-rules/ (a separate package that ships in the release zip), so the
// rule names are mirrored here; cli/test/lintConfig.test.js checks the list
// against the real files in the repo's eslint-rules/ directory.
export const PLUGIN_SPECIFIER = './toolcrib/eslint-rules/index.js';
export const PLUGIN_MARKER = 'toolcrib/eslint-rules';
export const OXLINT_FILE = '.oxlintrc.json';
export const OXLINT_RANGE = '^1.95.0';
export const RULE_NAMES = [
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
const OVERRIDE_GLOB = 'toolcrib/**';
// Test files are never RSC modules, so only no-missing-use-client is off there.
// Mirrored in eslint-rules/index.js (configs.recommended[1]).
const TEST_GLOBS = ['**/e2e/**', '**/*.spec.*', '**/*.test.*'];
const USE_CLIENT_KEY = 'toolcrib/no-missing-use-client';
const OXLINT_SCHEMA = './node_modules/oxlint/configuration_schema.json';
const ESLINT_FLAT_FILES = ['js', 'mjs', 'cjs', 'ts', 'mts', 'cts'].map((ext) => `eslint.config.${ext}`);
const ESLINT_LEGACY_FILES = ['.eslintrc', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.json', '.eslintrc.yaml', '.eslintrc.yml'];

/**
 * Which lint setup the project already has. `.oxlintrc.json` wins over an
 * ESLint config when both exist (oxlint is what Vite's template ships).
 */
export function detectLintSetup(projectRoot, userPkg) {
  if (fileExists(path.join(projectRoot, OXLINT_FILE))) return { kind: 'oxlint', file: OXLINT_FILE };
  for (const file of ESLINT_FLAT_FILES) {
    if (fileExists(path.join(projectRoot, file))) return { kind: 'eslint', file };
  }
  for (const file of ESLINT_LEGACY_FILES) {
    if (fileExists(path.join(projectRoot, file))) return { kind: 'eslint-legacy', file };
  }
  if (userPkg && userPkg.eslintConfig) return { kind: 'eslint-legacy', file: 'package.json' };
  return { kind: 'none' };
}

function pluginEntrySpecifier(entry) {
  if (typeof entry === 'string') return entry;
  if (entry && typeof entry === 'object') return entry.specifier;
  return undefined;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function ruleKey(name) {
  return `toolcrib/${name}`;
}

/**
 * Add toolcrib's plugin, rules and the `toolcrib/**` override to an existing
 * .oxlintrc.json's text. Never overwrites something the consumer set: an
 * existing severity (including "off", the documented opt-out) is kept.
 * Returns `{ unparseable: true }` for text JSON.parse rejects (JSONC
 * comments, say), otherwise `{ changed, proposed }`.
 */
export function proposeOxlintConfig(currentText) {
  let obj;
  try {
    const text = currentText.charCodeAt(0) === 0xfeff ? currentText.slice(1) : currentText;
    obj = JSON.parse(text);
  } catch {
    return { unparseable: true };
  }
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return { unparseable: true };

  let changed = false;

  if (obj.jsPlugins !== undefined && !Array.isArray(obj.jsPlugins)) return { unparseable: true };
  const jsPlugins = obj.jsPlugins ?? [];
  const hasPlugin = jsPlugins.some((entry) => (pluginEntrySpecifier(entry) ?? '').includes(PLUGIN_MARKER));
  if (!hasPlugin) {
    jsPlugins.push(PLUGIN_SPECIFIER);
    changed = true;
  }
  obj.jsPlugins = jsPlugins;

  // Any shape we can't safely edit goes back to the caller as a hand-edit note.
  if (obj.rules !== undefined && !isPlainObject(obj.rules)) return { unparseable: true };
  if (obj.overrides !== undefined && !Array.isArray(obj.overrides)) return { unparseable: true };
  const match = (o) => Array.isArray(o?.files) && o.files.includes(OVERRIDE_GLOB);
  const matching = obj.overrides?.find(match);
  if (matching && matching.rules !== undefined && !isPlainObject(matching.rules)) return { unparseable: true };
  const matchTest = (o) => Array.isArray(o?.files) && o.files.includes(TEST_GLOBS[0]);
  const matchingTest = obj.overrides?.find(matchTest);
  if (matchingTest && matchingTest.rules !== undefined && !isPlainObject(matchingTest.rules)) return { unparseable: true };

  obj.rules ??= {};
  for (const name of RULE_NAMES) {
    if (!(ruleKey(name) in obj.rules)) {
      obj.rules[ruleKey(name)] = 'error';
      changed = true;
    }
  }

  obj.overrides ??= [];
  const existing = obj.overrides.find(match);
  if (existing) {
    existing.rules ??= {};
    for (const name of RULE_NAMES) {
      if (!(ruleKey(name) in existing.rules)) {
        existing.rules[ruleKey(name)] = 'off';
        changed = true;
      }
    }
  } else {
    obj.overrides.push({ files: [OVERRIDE_GLOB], rules: offRules() });
    changed = true;
  }

  if (matchingTest) {
    matchingTest.rules ??= {};
    if (!(USE_CLIENT_KEY in matchingTest.rules)) {
      matchingTest.rules[USE_CLIENT_KEY] = 'off';
      changed = true;
    }
  } else {
    obj.overrides.push(testOverride());
    changed = true;
  }

  return { changed, proposed: changed ? JSON.stringify(obj, null, 2) + '\n' : currentText };
}

function offRules() {
  return Object.fromEntries(RULE_NAMES.map((name) => [ruleKey(name), 'off']));
}

function testOverride() {
  return { files: [...TEST_GLOBS], rules: { [USE_CLIENT_KEY]: 'off' } };
}

/** Full .oxlintrc.json text for a project with no lint config. */
export function newOxlintConfig() {
  const config = {
    $schema: OXLINT_SCHEMA,
    jsPlugins: [PLUGIN_SPECIFIER],
    rules: Object.fromEntries(RULE_NAMES.map((name) => [ruleKey(name), 'error'])),
    overrides: [{ files: [OVERRIDE_GLOB], rules: offRules() }, testOverride()],
  };
  return JSON.stringify(config, null, 2) + '\n';
}

/**
 * For a project with no lint setup: add the oxlint devDependency and a
 * `lint` script (only when absent). An existing oxlint range that overlaps
 * but admits older versions is raised to OXLINT_RANGE; an existing
 * incompatible oxlint (no overlap) is reported as a conflict, never
 * overwritten. Returns `{ pkg, changed, conflicts, raises }`.
 */
export function proposePackageJsonLint(pkg) {
  const decisions = resolveDependencyDecisions(pkg, { oxlint: OXLINT_RANGE });
  const depsChanged = decisions.toAdd.length > 0 || decisions.toRaise.length > 0;
  let proposed = depsChanged
    ? buildProposedPackageJson(pkg, decisions.toAdd, 'devDependencies', decisions.toRaise)
    : pkg;
  let changed = depsChanged;
  if (!proposed.scripts?.lint) {
    proposed = structuredClone(proposed);
    proposed.scripts = { ...(proposed.scripts || {}), lint: 'oxlint' };
    changed = true;
  }
  return { pkg: proposed, changed, conflicts: decisions.conflicts, raises: decisions.toRaise };
}

/**
 * For kind `oxlint`: only reports an oxlint version the rules can't run on,
 * i.e. its conflicts followed by its toRaise entries (each with a `reason`).
 */
export function checkOxlintDependency(pkg) {
  const userRange = pkg.dependencies?.oxlint ?? pkg.devDependencies?.oxlint;
  if (!userRange) return [];
  const decisions = resolveDependencyDecisions(pkg, { oxlint: OXLINT_RANGE });
  const raises = decisions.toRaise.map((r) => ({
    ...r,
    reason: 'range admits oxlint versions the rules cannot run on — raise it',
  }));
  return [...decisions.conflicts, ...raises];
}

/** Text printed for an ESLint flat-config project (nothing is changed). */
export function eslintSnippet() {
  return (
    `Add toolcrib's lint rules to your ESLint flat config:\n` +
    `  import toolcrib from './toolcrib/eslint-rules/index.js';\n` +
    `  ...toolcrib.configs.recommended   // append to the exported array\n` +
    `The rules need a parser for TS/TSX, which your config already supplies. typescript-eslint currently ` +
    `requires TypeScript below 6.1, so on TypeScript 7 use oxlint instead (see toolcrib/eslint-rules/README.md).`
  );
}

/** Text printed for a legacy .eslintrc project (nothing is changed). */
export function eslintLegacyNote() {
  return (
    `Your ESLint config is the legacy .eslintrc format, which can't load local rule files. Migrate to flat ` +
    `config (then add toolcrib.configs.recommended) or use oxlint; see toolcrib/eslint-rules/README.md.`
  );
}

/** Text printed when an existing .oxlintrc.json can't be edited automatically. */
export function oxlintManualSnippet() {
  return (
    `Couldn't edit ${OXLINT_FILE} automatically (it isn't plain JSON, e.g. it has comments). Add this by hand:\n` +
    `  "jsPlugins": ["${PLUGIN_SPECIFIER}"],\n` +
    `  "rules": { ${RULE_NAMES.map((n) => `"${ruleKey(n)}": "error"`).join(', ')} },\n` +
    `  "overrides": [{ "files": ["${OVERRIDE_GLOB}"], "rules": { ${RULE_NAMES.map((n) => `"${ruleKey(n)}": "off"`).join(', ')} } },\n` +
    `                {"files": [${TEST_GLOBS.map((g) => `"${g}"`).join(', ')}], "rules": { "${USE_CLIENT_KEY}": "off" } }]`
  );
}

/**
 * Everything init/merge need to wire the lint rules, in one place so the two
 * commands behave identically. `pkg` is the package.json object so far (deps
 * already merged); the returned `pkg` builds on it, so the caller folds it
 * into its single package.json patch.
 *
 * Returns `{ setup, pkg, pkgChanged, configChange, conflicts, raises, notes }`
 * (`raises` are the oxlint raises staged by the no-lint-setup path):
 * `configChange` is `{ relPath, current, proposed }` or null; `notes` are
 * messages to print (hand-edit instructions) when nothing can be staged.
 */
export function planLintWiring(projectRoot, pkg) {
  const setup = detectLintSetup(projectRoot, pkg);
  const plan = { setup, pkg, pkgChanged: false, configChange: null, conflicts: [], raises: [], notes: [] };

  if (setup.kind === 'none') {
    const lint = proposePackageJsonLint(pkg);
    plan.pkg = lint.pkg;
    plan.pkgChanged = lint.changed;
    plan.conflicts = lint.conflicts;
    plan.raises = lint.raises;
    plan.configChange = { relPath: OXLINT_FILE, current: '', proposed: newOxlintConfig() };
  } else if (setup.kind === 'oxlint') {
    plan.conflicts = checkOxlintDependency(pkg);
    const current = readTextIfExists(path.join(projectRoot, OXLINT_FILE));
    const result = proposeOxlintConfig(current);
    if (result.unparseable) plan.notes.push(oxlintManualSnippet());
    else if (result.changed) plan.configChange = { relPath: OXLINT_FILE, current, proposed: result.proposed };
  } else if (!readTextIfExists(path.join(projectRoot, setup.file)).includes(PLUGIN_MARKER)) {
    // An ESLint project that already references the plugin needs no hint.
    plan.notes.push(setup.kind === 'eslint' ? eslintSnippet() : eslintLegacyNote());
  }
  return plan;
}

/** For doctor: is toolcrib's plugin referenced from the detected config? */
export function isLintWired(projectRoot) {
  const pkgText = readTextIfExists(path.join(projectRoot, 'package.json'));
  let pkg = null;
  try {
    pkg = pkgText ? JSON.parse(pkgText.charCodeAt(0) === 0xfeff ? pkgText.slice(1) : pkgText) : null;
  } catch {
    pkg = null;
  }
  const setup = detectLintSetup(projectRoot, pkg);
  if (setup.kind === 'none') return { ...setup, wired: false };
  const text = readTextIfExists(path.join(projectRoot, setup.file)) ?? '';
  return { ...setup, wired: text.includes(PLUGIN_MARKER) };
}
