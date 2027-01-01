// Entry point for toolcrib's lint rules, loadable as an ESLint flat-config
// plugin or as an oxlint JS plugin (`jsPlugins`). Plain ESM, no dependency on
// anything outside this directory.
import { noUnexplainedZindex } from './no-unexplained-zindex.js';
import { noComputedPropBeforeSpread } from './no-computed-prop-before-spread.js';
import { noMissingUseClient } from './no-missing-use-client.js';
import { noFrozenControlledProp } from './no-frozen-controlled-prop.js';
import { preferToolcribComponent } from './prefer-toolcrib-component.js';
import { noLiteralStyleValues } from './no-literal-style-values.js';
import { noManualThemeVars } from './no-manual-theme-vars.js';
import { noColorSchemeSniffing } from './no-color-scheme-sniffing.js';
import { noStylePropsOnComponents } from './no-style-props-on-components.js';
import { manifestConstraints } from './manifest-constraints.js';
import { noRawObserver } from './no-raw-observer.js';

const plugin = {
  // oxlint takes the rule prefix from meta.name; ESLint uses the key the
  // consumer registers the plugin under (`toolcrib` in configs.recommended).
  meta: { name: 'toolcrib' },
  rules: {
    'no-unexplained-zindex': noUnexplainedZindex,
    'no-computed-prop-before-spread': noComputedPropBeforeSpread,
    'no-missing-use-client': noMissingUseClient,
    'no-frozen-controlled-prop': noFrozenControlledProp,
    'prefer-toolcrib-component': preferToolcribComponent,
    'no-literal-style-values': noLiteralStyleValues,
    'no-manual-theme-vars': noManualThemeVars,
    'no-color-scheme-sniffing': noColorSchemeSniffing,
    'no-style-props-on-components': noStylePropsOnComponents,
    'manifest-constraints': manifestConstraints,
    'no-raw-observer': noRawObserver,
  },
  configs: {},
};

// ESLint flat config. No parser is set here: the consumer's own config
// supplies one for TS/TSX. Vendored source (toolcrib/**) is ignored: it is
// linted in toolcrib's own repo, and carries disable comments under a
// different rule prefix.
plugin.configs.recommended = [
  {
    files: ['**/*.{js,jsx,ts,tsx,mjs,cjs,mts,cts}'],
    ignores: ['toolcrib/**'],
    plugins: { toolcrib: plugin },
    rules: Object.fromEntries(Object.keys(plugin.rules).map((name) => [`toolcrib/${name}`, 'error'])),
  },
  {
    // Test files are never React Server Component modules, so the 'use client'
    // boundary rule does not apply; every other rule stays on. No `plugins`
    // key: the first object already registers `toolcrib`.
    files: ['**/e2e/**', '**/*.spec.*', '**/*.test.*'],
    rules: { 'toolcrib/no-missing-use-client': 'off' },
  },
];

export default plugin;
