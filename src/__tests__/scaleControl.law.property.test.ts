/**
 * Issue #1210 (phase 2B), property laws over generated inputs, fixed seed 20261210.
 * Oracles: the issue's formula value = unit x scale x step x factor and its rulings
 * (2: unknown -> default step, never throw, sparse overrides emit only touched
 * variables), LAWS.md T33 (CSS Syntax 3 / HTML raw-text), the pre-change `md`
 * rem values (testUtils/controlFields.ts) fixing each field's factor at md.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { getSparseVariables } from '../theme/slice';
import { STEP_MULTIPLIERS, scaleVariables, type Size5 } from '../theme/scale';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import {
  FIELDS, SLICE_IDS, UNIT_VAR, OTHER_DOMAINS, doubleUnits, stepsOf, validValues, sliceOf, varsFor, evalVar, REM_LITERAL,
} from './testUtils/controlFields';
import { patchWith } from './testUtils/spacingFields';

const SEED = 20261210;
const cfg = { seed: SEED, numRuns: 200 } as const;

const fieldArb = fc.constantFrom(...FIELDS);
const boxArb = fc.constantFrom(...FIELDS.filter((f) => f.domain !== null));
const plainArb = fc.constantFrom(...FIELDS.filter((f) => !f.base));
const scaleArb = fc.double({ min: 0.1, max: 4, noNaN: true, noDefaultInfinity: true });

describe('property: value = old md x step multiplier x scale (the formula with the factor fixed at md)', () => {
  it('every variable of every box field, any valid step, any positive scale', async () => {
    await fc.assert(
      fc.property(boxArb, fc.nat(), scaleArb, (f, pick, scale) => {
        const values = validValues(f);
        const step = values[pick % values.length];
        const vars = varsFor(f, step);
        for (const [name, old] of Object.entries(f.old)) {
          const got = evalVar(f, vars, name, scale);
          expect(got).toHaveLength(old.length);
          got.forEach((n, i) => {
            const want = step === 'none' ? 0 : old[i] * STEP_MULTIPLIERS[step as Size5] * scale;
            expect(n, `${f.name}=${step} ${name}[${i}] @${scale}`).toBeCloseTo(want, 7);
          });
        }
      }),
      cfg,
    );
  });

  it('the field\'s own domain unit is the multiplicand; any other domain unit is irrelevant', async () => {
    await fc.assert(
      fc.property(boxArb, fc.double({ min: 0.25, max: 8, noNaN: true, noDefaultInfinity: true }), fc.nat(), (f, u, pick) => {
        const steps = stepsOf(f);
        const step = steps[pick % steps.length];
        const vars = varsFor(f, step);
        const unit = UNIT_VAR[f.domain!];
        for (const name of Object.keys(f.old)) {
          const base = evalVar(f, vars, name, 1);
          evalVar(f, vars, name, 1, { [unit]: `calc(${scaleVariables()[unit]} * ${u})` }).forEach((n, i) => expect(n).toBeCloseTo(base[i] * u, 7));
          evalVar(f, vars, name, 1, doubleUnits(OTHER_DOMAINS(f.domain!))).forEach((n, i) => expect(n).toBeCloseTo(base[i], 7));
        }
      }),
      cfg,
    );
  });

  it('monotonic: along the ladder no magnitude ever shrinks, at any scale (text ramp included)', async () => {
    await fc.assert(
      fc.property(fieldArb, scaleArb, (f, scale) => {
        for (const name of Object.keys(f.old)) {
          const seq = stepsOf(f).map((s) => evalVar(f, varsFor(f, s), name, scale).map(Math.abs));
          for (let i = 1; i < seq.length; i++) {
            seq[i].forEach((n, t) => expect(n, `${f.name} ${name}[${t}]`).toBeGreaterThanOrEqual(seq[i - 1][t] - 1e-12));
          }
        }
      }),
      cfg,
    );
  });

  it('every emitted value of a box field is finite and has the sign of its pre-change value, at any scale', async () => {
    await fc.assert(
      fc.property(boxArb, fc.nat(), scaleArb, (f, pick, scale) => {
        const values = validValues(f);
        const vars = varsFor(f, values[pick % values.length]);
        for (const [name, old] of Object.entries(f.old)) {
          evalVar(f, vars, name, scale).forEach((n, i) => {
            expect(Number.isFinite(n)).toBe(true);
            if (old[i] < 0) expect(n).toBeLessThanOrEqual(0);
            else expect(n).toBeGreaterThanOrEqual(0);
          });
        }
      }),
      cfg,
    );
  });
});

describe('property: arbitrary stored values resolve to the field default step and never throw', () => {
  const junk = fc.oneof(
    fc.string(),
    fc.string({ unit: 'binary' }),
    fc.constantFrom('compact', 'normal', 'spacious', 'thin', 'thick', 'large', 'none', 'xs', 'xl', 'MD', ' md', 'constructor', '__proto__', 'toString', 'hasOwnProperty'),
    fc.integer(), fc.double(), fc.boolean(), fc.constant(null), fc.constant(undefined),
    fc.array(fc.string(), { maxLength: 2 }), fc.dictionary(fc.string(), fc.string(), { maxKeys: 2 }),
  );

  it("any value that is not on the field's ladder equals the default-step output", async () => {
    await fc.assert(
      fc.property(fieldArb, junk, (f, bad) => {
        fc.pre(!(typeof bad === 'string' && validValues(f).includes(bad)));
        expect(varsFor(f, bad)).toEqual(varsFor(f, f.def));
      }),
      cfg,
    );
  });

  it('a prototype-chain key is not mistaken for a step (inherited names like "constructor")', () => {
    for (const f of FIELDS) {
      for (const name of ['constructor', '__proto__', 'toString', 'valueOf', 'hasOwnProperty']) {
        expect(varsFor(f, name), `${f.name} ${name}`).toEqual(varsFor(f, f.def));
      }
    }
  });
});

describe('property: a sparse override emits only the touched variables', () => {
  it('for any field and valid value: keys are the variables that field changes, values are the merged ones', async () => {
    await fc.assert(
      fc.property(plainArb, fc.nat(), (f, pick) => {
        const values = validValues(f);
        const v = values[pick % values.length];
        const outs = values.map((x) => varsFor(f, x));
        const touched = new Set<string>();
        for (const k of Object.keys(outs[0])) if (outs.some((o) => o[k] !== outs[0][k])) touched.add(k);
        const sparse = getSparseVariables(sliceOf(f.slice), patchWith(f, v));
        // a sum group (the slider thumb) emits every variable it owns (`groupVars`)
        expect(Object.keys(sparse).sort()).toEqual([...touched, ...(f.groupVars ?? [])].sort());
        const full = varsFor(f, v);
        for (const [k, val] of Object.entries(sparse)) expect(val).toBe(full[k]);
      }),
      cfg,
    );
  });
});

describe('property: LAWS.md T33 holds with the new slice values (SSR output)', () => {
  const NAME_RE = /^--[\w-]+$/;
  const BAD_VALUE_RE = /[<>{};]/;
  const keyed = (id: string) => FIELDS.filter((f) => f.slice === id && !f.base);
  const valueArb = (f: (typeof FIELDS)[number]) => fc.oneof(
    fc.constantFrom(...validValues(f)),
    fc.string(),
    fc.constantFrom('</style><script>x</script>', 'a; --zz-inject: 1', 'a } b { c', '<', '{', 'compact', 'thin'),
  );
  // a grouped slice nests the field in its group
  const state = fc.record(Object.fromEntries(
    SLICE_IDS.map((id) => [id, fc.record(
      Object.fromEntries(keyed(id).map((f) => [f.group ?? f.key, f.group ? fc.record({ [f.key]: valueArb(f) }) : valueArb(f)])),
    )]),
  ));

  it('every output declaration has a legal name and an inert value; no rem literal appears for the box fields', async () => {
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
            if (f.domain !== null) expect(decls.get(name)!, name).not.toMatch(REM_LITERAL);
          }
        }
      }),
      cfg,
    );
  });

  it("server output for a valid value equals the slice's own variable, and an unknown value equals the default", async () => {
    await fc.assert(
      fc.property(plainArb, fc.nat(), fc.string(), (f, pick, bad) => {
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
        const def = varsFor(f, f.def);
        for (const name of Object.keys(f.old)) expect(unk.get(name), name).toBe(def[name]);
      }),
      cfg,
    );
  });
});
