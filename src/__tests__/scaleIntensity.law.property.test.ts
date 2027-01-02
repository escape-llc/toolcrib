/**
 * Issue #1212 (phase 2C), property laws over generated inputs, fixed seed 20261211.
 * Oracles: the issue's formulas (length = blur unit x scale x step x factor; alpha =
 * min(1, alpha unit x step x factor), no global scale) and its rulings (3: unknown ->
 * default step, never throw, sparse overrides emit only touched variables), LAWS.md
 * T33 (CSS Syntax 3 / HTML raw-text), and the old default values of
 * testUtils/intensityFields.ts, which fix each field's factor at md.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { getSparseVariables } from '../theme/slice';
import { STEP_MULTIPLIERS, type Size5 } from '../theme/scale';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { FIELDS, SLICE_IDS, STEPS, OTHER_UNITS, validValues, sliceOf, varsFor, patchWith, parseVar, parseChecked, evalFree, scaledUnits, REM_LITERAL } from './testUtils/intensityFields';

const SEED = 20261211;
const cfg = { seed: SEED, numRuns: 200 } as const;

const fieldArb = fc.constantFrom(...FIELDS);
const scaleArb = fc.double({ min: 0.1, max: 4, noNaN: true, noDefaultInfinity: true });
const unitArb = fc.double({ min: 0.01, max: 1e6, noNaN: true, noDefaultInfinity: true });
const pairs = FIELDS.flatMap((f) => Object.entries(f.old).filter(([, v]) => v.kind !== 'unitless').map(([name, v]) => ({ f, name, v })));
const pairArb = fc.constantFrom(...pairs);

describe('property: value = old default x step multiplier (the formula with the factor fixed at md)', () => {
  it('lengths scale with the step and --ai-scale, alphas with the step only', async () => {
    await fc.assert(
      fc.property(pairArb, fc.nat(), scaleArb, ({ f, name, v }, pick, scale) => {
        const values = validValues(f);
        const step = values[pick % values.length];
        if (step === 'none') {
          expect(parseVar(varsFor(f, step)[name], scale)).toEqual({ lengths: [], alphas: [] });
          return;
        }
        const got = parseChecked(varsFor(f, step)[name], v, scale);
        const m = STEP_MULTIPLIERS[step as Size5];
        expect(got.lengths).toHaveLength(v.lengths.length);
        expect(got.alphas).toHaveLength(v.alphas.length);
        got.lengths.forEach((n, i) => expect(n, `${f.name}=${step} ${name} length[${i}] @${scale}`).toBeCloseTo(v.lengths[i] * m * scale, 7));
        got.alphas.forEach((n, i) => expect(n, `${f.name}=${step} ${name} alpha[${i}] @${scale}`).toBeCloseTo(v.alphas[i] * m, 7));
      }),
      cfg,
    );
  });

  it('the blur unit is the length multiplicand, the alpha unit the alpha multiplicand, every other unit is irrelevant', async () => {
    await fc.assert(
      fc.property(pairArb, fc.nat(), fc.double({ min: 0.25, max: 8, noNaN: true, noDefaultInfinity: true }), ({ f, name, v }, pick, u) => {
        const step = STEPS[pick % STEPS.length];
        const value = varsFor(f, step)[name];
        const base = parseChecked(value, v);
        const blur = parseChecked(value, v, 1, scaledUnits(['blur'], u));
        blur.lengths.forEach((n, i) => expect(n).toBeCloseTo(base.lengths[i] * u, 7));
        blur.alphas.forEach((n, i) => expect(n).toBeCloseTo(base.alphas[i], 9));
        // a unit that keeps the largest alpha (0.75) under the clamp
        const k = Math.min(u, 1.3);
        const alpha = parseChecked(value, v, 1, scaledUnits(['alpha'], k));
        alpha.lengths.forEach((n, i) => expect(n).toBeCloseTo(base.lengths[i], 9));
        alpha.alphas.forEach((n, i) => expect(n).toBeCloseTo(base.alphas[i] * k, 7));
        const others = parseChecked(value, v, 1, scaledUnits(OTHER_UNITS, u));
        others.lengths.forEach((n, i) => expect(n).toBeCloseTo(base.lengths[i], 9));
        others.alphas.forEach((n, i) => expect(n).toBeCloseTo(base.alphas[i], 9));
      }),
      cfg,
    );
  });

  it('an alpha is in [0, 1] and unchanged by --ai-scale, for any positive scale and any alpha unit', async () => {
    await fc.assert(
      fc.property(pairArb, fc.nat(), scaleArb, unitArb, ({ f, name, v }, pick, scale, unit) => {
        const step = STEPS[pick % STEPS.length];
        const value = varsFor(f, step)[name];
        const at1 = parseChecked(value, v, 1, { '--ai-unit-alpha': String(unit) });
        const atK = parseChecked(value, v, scale, { '--ai-unit-alpha': String(unit) });
        expect(atK.alphas).toEqual(at1.alphas);
        for (const a of atK.alphas) {
          expect(a).toBeGreaterThanOrEqual(0);
          expect(a).toBeLessThanOrEqual(1);
        }
      }),
      cfg,
    );
  });

  it('unitless values (recede step, hover brightness): offset + old part x step multiplier, ignoring --ai-scale and the blur unit', async () => {
    const us = FIELDS.flatMap((f) => Object.entries(f.old).filter(([, v]) => v.kind === 'unitless').map(([name, v]) => ({ f, name, v })));
    await fc.assert(
      fc.property(fc.constantFrom(...us), fc.nat(), scaleArb, unitArb, ({ f, name, v }, pick, scale, u) => {
        const values = validValues(f);
        const step = values[pick % values.length];
        const value = varsFor(f, step)[name];
        const got = evalFree(value, scale, scaledUnits(['blur'], u));
        if (step === 'none') {
          expect(value).toBe('0');
          return;
        }
        expect(value).not.toMatch(REM_LITERAL);
        expect(got).toBeCloseTo(v.offset! + (v.free! - v.offset!) * STEP_MULTIPLIERS[step as Size5], 9);
      }),
      cfg,
    );
  });

  it('monotonic: along the ladder no magnitude ever shrinks, at any scale', async () => {
    await fc.assert(
      fc.property(fieldArb, scaleArb, (f, scale) => {
        for (const [name, v] of Object.entries(f.old)) {
          if (v.kind === 'unitless') {
            const nums = STEPS.map((s) => evalFree(varsFor(f, s)[name], scale));
            for (let i = 1; i < nums.length; i++) expect(nums[i]).toBeGreaterThan(nums[i - 1]);
            continue;
          }
          const seq = STEPS.map((s) => parseChecked(varsFor(f, s)[name], v, scale));
          for (let i = 1; i < seq.length; i++) {
            seq[i].lengths.forEach((n, t) => expect(Math.abs(n)).toBeGreaterThanOrEqual(Math.abs(seq[i - 1].lengths[t]) - 1e-12));
            seq[i].alphas.forEach((n, t) => expect(n).toBeGreaterThanOrEqual(seq[i - 1].alphas[t] - 1e-12));
          }
        }
      }),
      cfg,
    );
  });

  it('no emitted value of any step contains a rem literal', async () => {
    await fc.assert(
      fc.property(fieldArb, fc.nat(), (f, pick) => {
        const values = validValues(f);
        const vars = varsFor(f, values[pick % values.length]);
        for (const name of Object.keys(f.old)) expect(vars[name], name).not.toMatch(REM_LITERAL);
      }),
      cfg,
    );
  });
});

describe('property: arbitrary stored values resolve to the field default step and never throw', () => {
  const junk = fc.oneof(
    fc.string(),
    fc.string({ unit: 'binary' }),
    fc.constantFrom('subtle', 'elevated', 'heavy', 'strong', 'bold', 'light', 'normal', 'dark', 'none', 'xs', 'xl', 'MD', ' md', 'constructor', '__proto__', 'toString', 'hasOwnProperty'),
    fc.integer(), fc.double(), fc.boolean(), fc.constant(null), fc.constant(undefined),
    fc.array(fc.string(), { maxLength: 2 }), fc.dictionary(fc.string(), fc.string(), { maxKeys: 2 }),
  );

  it("any value that is not on the field's ladder equals the default-step output", async () => {
    await fc.assert(
      fc.property(fieldArb, junk, (f, bad) => {
        fc.pre(!(typeof bad === 'string' && validValues(f).includes(bad)));
        expect(varsFor(f, bad)).toEqual(varsFor(f, 'md'));
      }),
      cfg,
    );
  });

  it('a prototype-chain key is not mistaken for a step (inherited names like "constructor")', () => {
    for (const f of FIELDS) {
      for (const name of ['constructor', '__proto__', 'toString', 'valueOf', 'hasOwnProperty']) {
        expect(varsFor(f, name), `${f.name} ${name}`).toEqual(varsFor(f, 'md'));
      }
    }
  });
});

describe('property: a sparse override emits only the touched variables', () => {
  it('for any field and valid value: keys are the variables that field changes, values are the merged ones', async () => {
    await fc.assert(
      fc.property(fieldArb, fc.nat(), (f, pick) => {
        const values = validValues(f);
        const v = values[pick % values.length];
        const outs = values.map((x) => varsFor(f, x));
        const touched = new Set<string>();
        for (const k of Object.keys(outs[0])) if (outs.some((o) => o[k] !== outs[0][k])) touched.add(k);
        const sparse = getSparseVariables(sliceOf(f.slice), patchWith(f, v));
        expect(Object.keys(sparse).sort()).toEqual([...touched].sort());
        const full = varsFor(f, v);
        for (const [k, val] of Object.entries(sparse)) expect(val).toBe(full[k]);
        // every valid value other than md changes every variable of the field relative to the default
        if (v !== 'md') for (const name of Object.keys(f.old)) expect(sparse[name], `${name} at ${v}`).not.toBe(varsFor(f, 'md')[name]);
      }),
      cfg,
    );
  });
});

describe('property: LAWS.md T33 holds with the new slice values (SSR output)', () => {
  const NAME_RE = /^--[\w-]+$/;
  const BAD_VALUE_RE = /[<>{};]/;
  const keyed = (id: string) => FIELDS.filter((f) => f.slice === id);
  const valueArb = (f: (typeof FIELDS)[number]) => fc.oneof(
    fc.constantFrom(...validValues(f)),
    fc.string(),
    fc.constantFrom('</style><script>x</script>', 'a; --zz-inject: 1', 'a } b { c', '<', '{', 'subtle', 'heavy'),
  );
  // A grouped slice nests its fields in their group (#1307): slice -> group -> field.
  const sliceArb = (id: string) => {
    const fields = keyed(id);
    const groups = [...new Set(fields.filter((f) => f.group).map((f) => f.group!))];
    return fc.record({
      ...Object.fromEntries(fields.filter((f) => !f.group).map((f) => [f.key, valueArb(f)])),
      ...Object.fromEntries(groups.map((g) => [g, fc.record(Object.fromEntries(fields.filter((f) => f.group === g).map((f) => [f.key, valueArb(f)])))])),
    });
  };
  const state = fc.record(Object.fromEntries(SLICE_IDS.map((id) => [id, sliceArb(id)])));

  it('every output declaration has a legal name and an inert value; no rem literal appears for these fields', async () => {
    await fc.assert(
      fc.property(state, (states) => {
        const css = computeServerThemeCSS({}, states as never).rootVariablesCSS;
        expect(css.toLowerCase()).not.toContain('</style');
        const decls = new Map<string, string>();
        for (const m of css.matchAll(/\{([^{}]*)\}/g)) {
          for (const d of m[1].split(';')) {
            const t = d.trim();
            if (!t) continue;
            const i = t.indexOf(':');
            expect(i, t).toBeGreaterThan(0);
            const name = t.slice(0, i).trim();
            const value = t.slice(i + 1);
            expect(name).toMatch(NAME_RE);
            expect(value).not.toMatch(BAD_VALUE_RE);
            expect(name).not.toBe('--zz-inject');
            decls.set(name, value.trim());
          }
        }
        for (const f of FIELDS) {
          for (const name of Object.keys(f.old)) {
            expect(decls.has(name), `${name} is emitted`).toBe(true);
            expect(decls.get(name)!, name).not.toMatch(REM_LITERAL);
          }
        }
      }),
      cfg,
    );
  });

  it("server output for a valid value equals the slice's own variable, and an unknown value equals the default", async () => {
    await fc.assert(
      fc.property(fieldArb, fc.nat(), fc.string(), (f, pick, bad) => {
        const values = validValues(f);
        const v = values[pick % values.length];
        const asDecl = (r: ReturnType<typeof computeServerThemeCSS>) => {
          const m = new Map<string, string>();
          for (const x of r.rootVariablesCSS.matchAll(/(--[\w-]+)\s*:\s*([^;}]+);/g)) m.set(x[1], x[2].trim());
          return m;
        };
        const good = asDecl(computeServerThemeCSS({}, { [f.slice]: patchWith(f, v) } as never));
        const want = varsFor(f, v);
        for (const name of Object.keys(f.old)) expect(good.get(name), name).toBe(want[name]);
        fc.pre(!values.includes(bad));
        const unk = asDecl(computeServerThemeCSS({}, { [f.slice]: patchWith(f, bad) } as never));
        const def = varsFor(f, 'md');
        for (const name of Object.keys(f.old)) expect(unk.get(name), name).toBe(def[name]);
      }),
      cfg,
    );
  });
});
