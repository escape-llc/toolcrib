/**
 * Issue #1204 (campaign #1202, phase 1a) scale core, example-based laws.
 * The oracle is the issue's "Contract (arbiter ruling)" text, not the code.
 *
 * Sources outside the code, per law (numbers are the issue's Laws list):
 *  - 1: the formulas in the ruling's `resolveSize` bullets, written out literally here.
 *  - 2: the ruling's table (xs 0.5, sm 0.75, md 1, lg 1.5, xl 2; SIZE3 subset of SIZE5).
 *  - 4: the ruling's `normalizeSize` bullet.
 *  - 5: the ruling's `scaleVariables` bullet (exact name set; bad scale = default).
 *  - 6: the ruling's `scaleInitialValuesCSS` bullet (CSS Properties and Values API:
 *       `@property` needs syntax/inherits/initial-value; `<number>`/`<length>` are CSS syntax names).
 * The laws that need generated inputs (3) live in scale.law.property.test.ts.
 */
import { describe, it, expect } from 'vitest';
import {
  SIZE5_STEPS,
  SIZE3_STEPS,
  STEP_MULTIPLIERS,
  SCALE_DOMAINS,
  SCALE_UNITS,
  normalizeSize,
  resolveSize,
  scaleVariables,
  scaleInitialValuesCSS,
} from '../theme/scale';
import { defaultParameters } from '../theme/defaultParameters';

const FACTORS = [1, 2, 0.5, 0.25, 3, 1.5];

describe('scale tables (law 2)', () => {
  it('lists the five and three steps ascending, exactly as ruled', () => {
    expect([...SIZE5_STEPS]).toEqual(['xs', 'sm', 'md', 'lg', 'xl']);
    expect([...SIZE3_STEPS]).toEqual(['sm', 'md', 'lg']);
  });

  it('SIZE3_STEPS is a subset of SIZE5_STEPS', () => {
    for (const s of SIZE3_STEPS) expect(SIZE5_STEPS).toContain(s);
  });

  it('STEP_MULTIPLIERS equals the ruled table', () => {
    expect(STEP_MULTIPLIERS).toEqual({ xs: 0.5, sm: 0.75, md: 1, lg: 1.5, xl: 2 });
  });

  it('is strictly increasing in ladder order and md is exactly 1', () => {
    const values = SIZE5_STEPS.map((s) => STEP_MULTIPLIERS[s]);
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThan(values[i - 1]);
    expect(STEP_MULTIPLIERS.md).toBe(1);
  });

  it('SCALE_DOMAINS is the ruled six, and each has a unit', () => {
    expect([...SCALE_DOMAINS]).toEqual(['space', 'control', 'thickness', 'blur', 'alpha', 'radius']);
    for (const d of SCALE_DOMAINS) expect(typeof SCALE_UNITS[d]).toBe('string');
  });

  it('every length unit is a positive rem value and the alpha unit is in (0, 1]', () => {
    for (const d of SCALE_DOMAINS) {
      if (d === 'alpha') continue;
      const m = /^(\d*\.?\d+)rem$/.exec(SCALE_UNITS[d]);
      expect(m, `${d} unit ${SCALE_UNITS[d]}`).not.toBeNull();
      expect(parseFloat(m![1])).toBeGreaterThan(0);
    }
    const a = Number(SCALE_UNITS.alpha);
    expect(Number.isFinite(a)).toBe(true);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThanOrEqual(1);
  });
});

describe('resolveSize formulas (law 1)', () => {
  it("'none' returns exactly '0' for every domain and factor", () => {
    for (const d of SCALE_DOMAINS) {
      expect(resolveSize(d, 'none')).toBe('0');
      for (const f of FACTORS) expect(resolveSize(d, 'none', f)).toBe('0');
    }
  });

  it('non-alpha domains follow the calc formula exactly (default factor 1)', () => {
    for (const d of SCALE_DOMAINS) {
      if (d === 'alpha') continue;
      for (const s of SIZE5_STEPS) {
        expect(resolveSize(d, s)).toBe(
          `calc(var(--ai-unit-${d}) * var(--ai-scale) * var(--ai-scale-${s}) * 1)`,
        );
      }
    }
  });

  it('non-alpha domains print an explicit factor as a plain number', () => {
    for (const d of SCALE_DOMAINS) {
      if (d === 'alpha') continue;
      for (const s of SIZE5_STEPS) {
        for (const f of FACTORS) {
          expect(resolveSize(d, s, f)).toBe(
            `calc(var(--ai-unit-${d}) * var(--ai-scale) * var(--ai-scale-${s}) * ${f})`,
          );
        }
      }
    }
  });

  it('alpha is clamped with min(1, ...) and has no global scale term', () => {
    for (const s of SIZE5_STEPS) {
      expect(resolveSize('alpha', s)).toBe(
        `min(1, calc(var(--ai-unit-alpha) * var(--ai-scale-${s}) * 1))`,
      );
      for (const f of FACTORS) {
        const out = resolveSize('alpha', s, f);
        expect(out).toBe(`min(1, calc(var(--ai-unit-alpha) * var(--ai-scale-${s}) * ${f}))`);
        expect(out).not.toContain('var(--ai-scale)');
      }
    }
  });

  it('an unknown step falls back to md and never throws or returns a literal rem', () => {
    for (const d of SCALE_DOMAINS) {
      const bad = resolveSize(d, 'huge' as never);
      expect(bad).toBe(resolveSize(d, 'md'));
      expect(bad).not.toMatch(/\d\s*rem/);
    }
    expect(() => resolveSize('space', undefined as never)).not.toThrow();
    expect(resolveSize('space', undefined as never)).toBe(resolveSize('space', 'md'));
  });
});

describe('normalizeSize (law 4)', () => {
  it('returns a value that is in the ladder unchanged', () => {
    for (const s of SIZE5_STEPS) expect(normalizeSize(s, SIZE5_STEPS)).toBe(s);
    for (const s of SIZE3_STEPS) expect(normalizeSize(s, SIZE3_STEPS)).toBe(s);
  });

  it("falls back to 'md' outside the ladder", () => {
    expect(normalizeSize('xs', SIZE3_STEPS)).toBe('md');
    expect(normalizeSize('xl', SIZE3_STEPS)).toBe('md');
    for (const junk of ['', 'huge', 'MD', ' md', undefined, null, 3, {}, [], true]) {
      expect(normalizeSize(junk, SIZE5_STEPS)).toBe('md');
    }
  });

  it("'none' is accepted only when opted in", () => {
    expect(normalizeSize('none', SIZE5_STEPS)).toBe('md');
    expect(normalizeSize('none', SIZE5_STEPS, {})).toBe('md');
    expect(normalizeSize('none', SIZE5_STEPS, { none: false })).toBe('md');
    expect(normalizeSize('none', SIZE5_STEPS, { none: true })).toBe('none');
    expect(normalizeSize('none', SIZE3_STEPS, { none: true })).toBe('none');
  });

  it('opting in to none does not widen anything else', () => {
    expect(normalizeSize('huge', SIZE5_STEPS, { none: true })).toBe('md');
    expect(normalizeSize(undefined, SIZE5_STEPS, { none: true })).toBe('md');
    expect(normalizeSize('xs', SIZE3_STEPS, { none: true })).toBe('md');
  });
});

describe('scaleVariables (law 5)', () => {
  const EXPECTED_NAMES = [
    '--ai-scale',
    '--ai-scale-xs',
    '--ai-scale-sm',
    '--ai-scale-md',
    '--ai-scale-lg',
    '--ai-scale-xl',
    ...['space', 'control', 'thickness', 'blur', 'alpha', 'radius'].map((d) => `--ai-unit-${d}`),
    '--ai-space-x-ratio',
  ];

  it('covers exactly the listed variable names', () => {
    expect(Object.keys(scaleVariables(1)).sort()).toEqual([...EXPECTED_NAMES].sort());
    expect(Object.keys(scaleVariables()).sort()).toEqual([...EXPECTED_NAMES].sort());
  });

  it('emits the scale as a string, the steps from STEP_MULTIPLIERS and the units from SCALE_UNITS', () => {
    const v = scaleVariables(1.25);
    expect(v['--ai-scale']).toBe('1.25');
    for (const s of SIZE5_STEPS) expect(v[`--ai-scale-${s}`]).toBe(String(STEP_MULTIPLIERS[s]));
    for (const d of SCALE_DOMAINS) expect(v[`--ai-unit-${d}`]).toBe(SCALE_UNITS[d]);
  });

  it('a missing, non-finite or non-positive scale equals the default', () => {
    const def = scaleVariables(defaultParameters.scale);
    expect(def['--ai-scale']).toBe(String(defaultParameters.scale));
    expect(scaleVariables()).toEqual(def);
    for (const bad of [NaN, Infinity, -Infinity, 0, -1, -0.5]) {
      expect(scaleVariables(bad)).toEqual(def);
    }
  });

  it('defaultParameters.scale is 1 (ruling)', () => {
    expect(defaultParameters.scale).toBe(1);
  });
});

describe('scaleInitialValuesCSS (law 6)', () => {
  interface Rule { name: string; syntax: string; inherits: string; initial: string }
  function parseRules(css: string): Rule[] {
    const rules: Rule[] = [];
    for (const m of css.matchAll(/@property\s+(--[\w-]+)\s*\{([^}]*)\}/g)) {
      const body = m[2];
      const get = (k: string) => new RegExp(`${k}\\s*:\\s*([^;]+);?`).exec(body)?.[1].trim() ?? '';
      rules.push({ name: m[1], syntax: get('syntax'), inherits: get('inherits'), initial: get('initial-value') });
    }
    return rules;
  }

  it('has one @property rule per emitted variable, with initial-value equal to the default emission', () => {
    const vars = scaleVariables();
    // #1238: the same injection also carries one rule per font-size variable (scaleFontSize.law.test.ts).
    // #1240: and one per extent variable, which come from the extent table (extent.law.test.ts), not scaleVariables.
    const all = parseRules(scaleInitialValuesCSS());
    expect(all.filter((r) => r.name.startsWith('--ai-unit-extent')).map((r) => r.name).sort()).toEqual(['--ai-unit-extent', '--ai-unit-extent-block']);
    const rules = all.filter((r) => !r.name.startsWith('--ai-font-size-') && !r.name.startsWith('--ai-unit-extent'));
    expect(rules.map((r) => r.name).sort()).toEqual(Object.keys(vars).sort());
    for (const r of rules) expect(r.initial, r.name).toBe(vars[r.name]);
  });

  it('every rule inherits', () => {
    for (const r of parseRules(scaleInitialValuesCSS())) expect(r.inherits, r.name).toBe('true');
  });

  // Owner ruling on #1308: a typed syntax rejects a rem initial value (Properties and Values API 3.3, computational
  // independence), so the rem units are registered as '*'.
  it("uses '<number>' for the scale, the steps, the alpha unit and the x ratio, '*' for the rem units and '<length>' for the rest", () => {
    for (const r of parseRules(scaleInitialValuesCSS())) {
      const numeric =
        r.name === '--ai-scale' ||
        /^--ai-scale-(xs|sm|md|lg|xl)$/.test(r.name) ||
        r.name === '--ai-unit-alpha' ||
        r.name === '--ai-space-x-ratio';
      const rem = /^--ai-unit-(space|control|thickness|blur|radius)$/.test(r.name);
      expect(r.syntax.replace(/['"]/g, ''), r.name).toBe(numeric ? '<number>' : rem ? '*' : '<length>');
    }
  });

  it('is stable across calls', () => {
    expect(scaleInitialValuesCSS()).toBe(scaleInitialValuesCSS());
  });
});
