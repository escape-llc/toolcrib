// Pure helpers for the anti-pattern "detect" field (issue #1178). No file or
// import.meta.url access, so it loads under Vitest. The vendored lint rule
// names are passed in by the caller (generate-docs.js reads them from
// eslint-rules/index.js).

const LINT_PREFIX = 'lint:';

function ruleSet(ruleNames) {
  return ruleNames instanceof Set ? ruleNames : new Set(ruleNames);
}

/**
 * Renders a `detect` value for the AUDIT_APP.md table. `lint:<rule>` names a
 * vendored lint rule that covers the row; anything else is free text (a grep
 * or read to run) and passes through verbatim.
 */
export function renderDetect(detect, ruleNames) {
  if (typeof detect !== 'string' || detect.trim() === '') {
    throw new Error('anti-pattern detect must be a non-empty string');
  }
  if (detect.startsWith(LINT_PREFIX)) {
    const rule = detect.slice(LINT_PREFIX.length).trim();
    if (!ruleSet(ruleNames).has(rule)) {
      throw new Error(`anti-pattern detect names unknown lint rule '${rule}' (not in eslint-rules/index.js)`);
    }
    return `Covered by lint rule \`${rule}\``;
  }
  return detect;
}

/**
 * Every component carrying @manifestAntiPatternAvoid/Instead must also carry a
 * valid @manifestAntiPatternDetect. Throws naming the first offending component.
 */
export function validateAntiPatternComponents(components, ruleNames) {
  for (const c of components) {
    if (!c.antiPatternAvoid && !c.antiPatternInstead) continue;
    if (!c.antiPatternDetect) {
      throw new Error(`Component '${c.name}' has @manifestAntiPatternAvoid/Instead but no @manifestAntiPatternDetect`);
    }
    try {
      renderDetect(c.antiPatternDetect, ruleNames);
    } catch (err) {
      throw new Error(`Component '${c.name}': ${err.message}`);
    }
  }
}
