// Real, AST-based ESLint rules replacing scripts/check-theme-tokens.js's
// regex-based version -- same three defect shapes, found by a real
// self-audit of Toolcrib's own components against ai-docs/CORE.md's
// Anti-Patterns section.
// Wired into the root .oxlintrc.json through scripts/lint-plugins/internal-plugin.js
// as a local plugin (no npm package needed) so `npm run lint`
// catches these in-editor, not just at CI/pre-commit time -- the standalone
// script duplicated this logic and is retired now that these exist.
//
// no-unexplained-zindex, no-computed-prop-before-spread,
// no-missing-use-client, and no-frozen-controlled-prop are imported from
// ../../eslint-rules/, not reimplemented here -- that directory is the
// single canonical implementation, vendored as-is to consumers (the same
// way ai-docs/ is) so real apps can catch the identical bug shapes in their
// own code. This repo runs the exact same rules against its own source
// rather than a hand-maintained duplicate that could drift out of sync with
// them. no-unscaled-boxshadow and no-unscaled-pill-radius stay here: both
// need cross-file awareness of Toolcrib's own *Slice.tsx files, which has
// no consumer-facing equivalent.
import { noUnexplainedZindex } from '../../eslint-rules/no-unexplained-zindex.js';
import { noComputedPropBeforeSpread } from '../../eslint-rules/no-computed-prop-before-spread.js';
import { noMissingUseClient } from '../../eslint-rules/no-missing-use-client.js';
import { noFrozenControlledProp } from '../../eslint-rules/no-frozen-controlled-prop.js';
import { preferToolcribComponent } from '../../eslint-rules/prefer-toolcrib-component.js';
import { noLiteralStyleValues } from '../../eslint-rules/no-literal-style-values.js';
import { noManualThemeVars } from '../../eslint-rules/no-manual-theme-vars.js';
import { noColorSchemeSniffing } from '../../eslint-rules/no-color-scheme-sniffing.js';
import { noStylePropsOnComponents } from '../../eslint-rules/no-style-props-on-components.js';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const COMPONENTS_DIR = join(ROOT, 'src', 'components');
const THEME_DIR = join(ROOT, 'src', 'theme');

function walk(dir, predicate, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, predicate, files);
    } else if (predicate(entry)) {
      files.push(full);
    }
  }
  return files;
}

// Exported as a named constant (not just an inline literal) so
// theme-tokens.rule-check.mjs can assert its exact matching behavior
// directly against plain strings, without needing to inject a fixture
// file into getDefinedCSSVariables()'s own real src/components|theme walk.
export const CSS_VARIABLE_KEY_PATTERN = /['"](--ai-[\w-]+)['"]:/g;
// A grouped slice names the variable a step group owns as `var: '--ai-x'` (stepGroup, shadowGroup, blurGroup), not as an object key.
export const CSS_VARIABLE_GROUP_PATTERN = /\bvar:\s*['"](--ai-[\w-]+)['"]/g;

// Computed once per lint run (module-level cache), not once per file --
// scanning the whole tree per file would make a large lint run needlessly
// slow. Rule `create()` functions are called once per file, but this
// module itself is only imported/evaluated once for the whole run.
let cachedDefinedVars = null;
function getDefinedCSSVariables() {
  if (cachedDefinedVars) return cachedDefinedVars;
  cachedDefinedVars = new Set();
  const sliceFiles = walk(COMPONENTS_DIR, (name) => name.endsWith('Slice.tsx'));
  const themeFiles = walk(THEME_DIR, (name) => name.endsWith('.ts') || name.endsWith('.tsx'));
  for (const file of [...sliceFiles, ...themeFiles]) {
    const text = readFileSync(file, 'utf8');
    // Single- OR double-quoted keys -- a Gemini codebase audit (issue
    // #435) correctly flagged the single-quote-only version as fragile:
    // nothing in this codebase currently writes '--ai-foo':  with double
    // quotes (confirmed directly, not assumed), but a future autoformatter
    // or a different contributor's editor settings converting quote style
    // would silently make this scan miss a real, valid variable
    // definition -- a false positive in no-unscaled-boxshadow's own
    // "not a real, defined Slice variable" check below.
    for (const m of text.matchAll(CSS_VARIABLE_KEY_PATTERN)) {
      cachedDefinedVars.add(m[1]);
    }
    for (const m of text.matchAll(CSS_VARIABLE_GROUP_PATTERN)) {
      cachedDefinedVars.add(m[1]);
    }
  }
  return cachedDefinedVars;
}

function isStringLiteral(node) {
  return node && node.type === 'Literal' && typeof node.value === 'string';
}

/** @type {import('eslint').Rule.RuleModule} */
const noUnscaledBoxshadow = {
  meta: {
    type: 'problem',
    docs: {
      description: 'boxShadow must reference the real elevation scale (var(--ai-shadow-sm|md|lg)) or a defined per-component Slice shadow variable, not a bare literal.',
    },
    schema: [],
  },
  create(context) {
    return {
      Property(node) {
        if (node.key.type !== 'Identifier' || node.key.name !== 'boxShadow') return;
        if (!isStringLiteral(node.value)) return;

        const value = node.value.value;
        const usesGlobalScale = /var\(--ai-shadow-(sm|md|lg)\b/.test(value);
        // A real, multi-layer boxShadow (`'0 1px 2px var(--a), 0 2px 4px
        // var(--b)'`) can reference more than one CSS variable -- a
        // Gemini codebase audit (issue #435) correctly flagged the
        // previous single, non-global `.match()` here as only ever
        // checking the FIRST layer's variable, silently ignoring every
        // other layer. Concretely: a genuinely unscaled first layer with a
        // valid, defined variable in a LATER layer used to false-positive
        // (flagged as invalid, even though the shadow IS at least
        // partially theme-responsive). The rule's own bar is "at least one
        // defined/scaled reference" (not "every layer must be"), so the
        // reverse case Gemini also named -- a valid first layer, invalid
        // later one -- was already correctly left unflagged before this
        // fix too; checking every var() reference via matchAll + some()
        // only changes behavior for the genuine false-positive direction.
        const definedVars = getDefinedCSSVariables();
        const usesDefinedSliceVar = [...value.matchAll(/var\((--ai-[\w-]+)/g)].some((m) => definedVars.has(m[1]));

        if (!usesGlobalScale && !usesDefinedSliceVar) {
          context.report({
            node,
            message:
              `boxShadow value '${value}' references neither var(--ai-shadow-sm|md|lg) nor a real, defined per-component Slice shadow variable -- nothing in the theme system can change this element's shadow. ` +
              `Either use the global scale directly (var(--ai-shadow-<sm|md|lg>)) or add a shadowDepth field to this component's own *Slice.tsx, matching Popup/Toast/DropdownMenu's pattern.`,
          });
        }
      },
    };
  },
};

/** @type {import('eslint').Rule.RuleModule} */
const noUnscaledPillRadius = {
  meta: {
    type: 'problem',
    docs: {
      description: "A bare large-px borderRadius (the 'guaranteed fully round' trick) should reference var(--ai-radius-xl) so it responds to the user's chosen cornerRadiusMode.",
    },
    schema: [],
  },
  create(context) {
    return {
      Property(node) {
        if (node.key.type !== 'Identifier' || node.key.name !== 'borderRadius') return;
        if (!isStringLiteral(node.value)) return;

        const match = node.value.value.match(/^(\d{3,}px)$/);
        if (match) {
          context.report({
            node,
            message: `borderRadius: '${match[1]}' doesn't reference var(--ai-radius-xl) -- this element won't respond to the user's chosen cornerRadiusMode. Use: var(--ai-radius-xl)`,
          });
        }
      },
    };
  },
};

export const themeTokensPlugin = {
  rules: {
    'no-unscaled-boxshadow': noUnscaledBoxshadow,
    'no-unexplained-zindex': noUnexplainedZindex,
    'no-unscaled-pill-radius': noUnscaledPillRadius,
    'no-computed-prop-before-spread': noComputedPropBeforeSpread,
    'no-missing-use-client': noMissingUseClient,
    'no-frozen-controlled-prop': noFrozenControlledProp,
    'prefer-toolcrib-component': preferToolcribComponent,
    'no-literal-style-values': noLiteralStyleValues,
    'no-manual-theme-vars': noManualThemeVars,
    'no-color-scheme-sniffing': noColorSchemeSniffing,
    'no-style-props-on-components': noStylePropsOnComponents,
  },
};
