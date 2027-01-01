import { describe, it, expect } from 'vitest';

import { RULE_NAMES, proposeOxlintConfig } from '../src/lib/lintConfig.js';

// LAWS.md X24 (issue #1425): wiring twice equals wiring once, and a
// consumer's own severity is kept. For every .oxlintrc.json in the domain
// below, proposing against the output of proposeOxlintConfig reports
// `changed: false` with byte-identical text; no severity present before is
// changed; and the test-file override is never duplicated: exactly one
// override holds `**/e2e/**` (the managed one, or the consumer's own match),
// and a consumer override without `**/e2e/**` is kept untouched.
//
// Exhaustive over a small domain (no property library in cli/), after
// zipSlipLaw.test.js. Sources outside the code: the issue #1425 contract
// and amendments A3-A6, A12 (the override-match rule and the domain).

const KEY = 'toolcrib/no-missing-use-client';
const OTHER = 'toolcrib/no-raw-observer';
const TEST_GLOBS = ['**/e2e/**', '**/*.spec.*', '**/*.test.*'];
const SEVERITIES = ['error', 'off', 'warn'];
const allOff = () => Object.fromEntries(RULE_NAMES.map((n) => [`toolcrib/${n}`, 'off']));

/** The enumerated domain: every combination of the three axes. */
function enumerateCases() {
  const topLevel = [
    { label: 'top-level rules absent', rules: undefined },
    ...SEVERITIES.map((s) => ({ label: `top-level ${KEY} ${s}`, rules: { [KEY]: s } })),
  ];
  const vendored = [
    { label: 'toolcrib/** absent', override: undefined },
    { label: 'toolcrib/** present, no keys', override: { files: ['toolcrib/**'], rules: {} } },
    { label: 'toolcrib/** present, all off', override: { files: ['toolcrib/**'], rules: allOff() } },
  ];
  const testOverride = [
    { label: 'test override absent', override: undefined, kept: false },
    { label: 'test override matched, key absent', override: { files: TEST_GLOBS, rules: { [OTHER]: 'warn' } }, kept: true },
    ...SEVERITIES.map((s) => ({
      label: `test override matched, key ${s}`,
      override: { files: TEST_GLOBS, rules: { [KEY]: s } },
      kept: true,
    })),
    {
      label: 'test override partial globs (no **/e2e/**)',
      override: { files: ['**/*.spec.*', '**/*.test.*'], rules: {} },
      kept: false,
      partial: true,
    },
  ];
  const cases = [];
  for (const t of topLevel)
    for (const v of vendored)
      for (const o of testOverride) {
        const obj = {};
        if (t.rules) obj.rules = structuredClone(t.rules);
        const overrides = [v.override, o.override].filter(Boolean).map((x) => structuredClone(x));
        if (overrides.length) obj.overrides = overrides;
        cases.push({ name: [t.label, v.label, o.label].join(' | '), input: obj, expect: o });
      }
  if (cases.length === 0) throw new Error('X24 enumerator produced zero cases: the law would be vacuous');
  return cases;
}

const severityOf = (obj, file) => obj.overrides?.find((o) => o.files.includes(file))?.rules?.[KEY];

describe('proposeOxlintConfig idempotence and kept severities (LAWS.md X24)', () => {
  const cases = enumerateCases();

  it('enumerates a non-empty domain', () => {
    expect(cases.length).toBe(4 * 3 * 6);
  });

  for (const c of cases) {
    it(c.name, () => {
      const first = proposeOxlintConfig(JSON.stringify(c.input));
      expect(first.unparseable).toBeUndefined();
      const out = JSON.parse(first.proposed);

      // wiring twice equals wiring once
      const second = proposeOxlintConfig(first.proposed);
      expect(second.changed).toBe(false);
      expect(second.proposed).toBe(first.proposed);

      // every pre-existing severity is unchanged
      if (c.input.rules) for (const [k, v] of Object.entries(c.input.rules)) expect(out.rules[k]).toBe(v);
      for (const before of c.input.overrides ?? []) {
        const after = out.overrides.find((o) => JSON.stringify(o.files) === JSON.stringify(before.files));
        expect(after).toBeDefined();
        for (const [k, v] of Object.entries(before.rules)) expect(after.rules[k]).toBe(v);
      }

      // exactly one override holds **/e2e/**
      expect(out.overrides.filter((o) => o.files.includes('**/e2e/**'))).toHaveLength(1);
      // a matched consumer severity is kept; otherwise the rule is off there
      const pre = c.input.overrides?.find((o) => o.files.includes('**/e2e/**'))?.rules?.[KEY];
      expect(severityOf(out, '**/e2e/**')).toBe(pre ?? 'off');
      // a partial-glob override is kept as written
      if (c.expect.partial) expect(out.overrides).toContainEqual(c.expect.override);
    });
  }
});
