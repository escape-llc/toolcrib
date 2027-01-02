/**
 * Issue #1208 (phase 2A), property laws over generated inputs, fixed seed 20261209.
 * Oracles: the issue's formula value = unit x scale x step x factor and its rulings
 * (3: unknown -> default step, never throw; 4: sparse overrides emit only touched
 * variables), LAWS.md T33 (CSS Syntax 3 / HTML raw-text), the pre-change `normal`
 * rem values (testUtils/spacingFields.ts) fixing each field's factor at md.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { getSparseVariables } from '../theme/slice';
import { STEP_MULTIPLIERS, scaleVariables, type Size5 } from '../theme/scale';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { FIELDS, stepsOf, validValues, sliceOf, varsFor, evalTokens, REM_LITERAL, patchWith } from './testUtils/spacingFields';

const SEED = 20261209;
const cfg = { seed: SEED, numRuns: 200 } as const;

const fieldArb = fc.constantFrom(...FIELDS);
const scaleArb = fc.double({ min: 0.1, max: 4, noNaN: true, noDefaultInfinity: true });

describe('property: value = old md x step multiplier x scale (the formula with the factor fixed at md)', () => {
  it('every variable of every field, any valid step, any positive scale', async () => {
    await fc.assert(
      fc.property(fieldArb, fc.nat(), scaleArb, (f, pick, scale) => {
        const values = validValues(f);
        const step = values[pick % values.length];
        const vars = varsFor(f, step);
        for (const [name, old] of Object.entries(f.old)) {
          if (f.noRatio?.includes(name)) continue;
          const got = evalTokens(vars[name], scale);
          expect(got).toHaveLength(old.length);
          got.forEach((n, i) => {
            const want = step === 'none' ? 0 : old[i] * STEP_MULTIPLIERS[step as Size5] * scale;
            if (step === 'none' && f.noneNonZero?.includes(name)) return;
            expect(n, `${f.slice}.${f.key}=${step} ${name}[${i}] @${scale}`).toBeCloseTo(want, 7);
          });
        }
      }),
      cfg,
    );
  });

  it('the space unit is the multiplicand: scaling --ai-unit-space by u scales every length by u', async () => {
    await fc.assert(
      fc.property(fieldArb, fc.double({ min: 0.25, max: 8, noNaN: true, noDefaultInfinity: true }), fc.nat(), (f, u, pick) => {
        const steps = stepsOf(f);
        const step = steps[pick % steps.length];
        const vars = varsFor(f, step);
        for (const name of Object.keys(f.old)) {
          if (f.slice === 'table') continue; // may reuse the global padding token, which is its own domain-scaled value
          const base = evalTokens(vars[name], 1);
          const scaled = evalTokens(vars[name], 1, { '--ai-unit-space': `calc(${scaleVariables()['--ai-unit-space']} * ${u})` });
          scaled.forEach((n, i) => expect(n).toBeCloseTo(base[i] * u, 7));
        }
      }),
      cfg,
    );
  });

  it('monotonic: along the ladder no token ever shrinks, at any scale', async () => {
    await fc.assert(
      fc.property(fieldArb, scaleArb, (f, scale) => {
        for (const name of Object.keys(f.old)) {
          const seq = stepsOf(f).map((s) => evalTokens(varsFor(f, s)[name], scale));
          for (let i = 1; i < seq.length; i++) {
            seq[i].forEach((n, t) => expect(n, `${f.slice} ${name}[${t}]`).toBeGreaterThanOrEqual(seq[i - 1][t] - 1e-12));
          }
        }
      }),
      cfg,
    );
  });
});

describe('property: ruling 3, arbitrary stored values resolve to the field default step and never throw', () => {
  const junk = fc.oneof(
    fc.string(),
    fc.string({ unit: 'binary' }),
    fc.constantFrom('compact', 'normal', 'spacious', 'detached', 'none', 'xs', 'xl', 'MD', ' md', 'constructor', '__proto__', 'toString', 'hasOwnProperty'),
    fc.integer(), fc.double(), fc.boolean(), fc.constant(null), fc.constant(undefined),
    fc.array(fc.string(), { maxLength: 2 }), fc.dictionary(fc.string(), fc.string(), { maxKeys: 2 }),
  );

  it('any value that is not on the field\'s ladder equals the default-step output', async () => {
    await fc.assert(
      fc.property(fieldArb, junk, (f, bad) => {
        fc.pre(!(typeof bad === 'string' && validValues(f).includes(bad)));
        const want = varsFor(f, f.def);
        expect(varsFor(f, bad)).toEqual(want);
      }),
      cfg,
    );
  });

  it('a prototype-chain key is not mistaken for a step (inherited names like "constructor")', () => {
    for (const f of FIELDS) {
      for (const name of ['constructor', '__proto__', 'toString', 'valueOf', 'hasOwnProperty']) {
        expect(varsFor(f, name), `${f.slice} ${name}`).toEqual(varsFor(f, f.def));
      }
    }
  });
});

describe('property: ruling 4, a sparse override emits only the touched variables', () => {
  it('for any field and valid value: keys are the variables that field changes, values are the merged ones', async () => {
    await fc.assert(
      fc.property(fieldArb, fc.nat(), (f, pick) => {
        const values = validValues(f);
        const v = values[pick % values.length];
        const outs = values.map((x) => varsFor(f, x));
        const touched = new Set<string>();
        for (const k of Object.keys(outs[0])) if (outs.some((o) => o[k] !== outs[0][k])) touched.add(k);
        const sparse = getSparseVariables(sliceOf(f.slice), patchWith(f, v));
        // A group is the unit of override (#1307): variables the group owns but this field never changes ride along.
        expect(Object.keys(sparse).sort()).toEqual([...touched, ...(f.groupVars ?? [])].sort());
        const full = varsFor(f, v);
        for (const [k, val] of Object.entries(sparse)) expect(val).toBe(full[k]);
      }),
      cfg,
    );
  });
});

describe('property: ruling 7, LAWS.md T33 holds with the new slice values (SSR output)', () => {
  const NAME_RE = /^--[\w-]+$/;
  const BAD_VALUE_RE = /[<>{};]/;
  const valueArb = (f: (typeof FIELDS)[number]) => fc.oneof(
    fc.constantFrom(...validValues(f)),
    fc.string(),
    fc.constantFrom('</style><script>x</script>', 'a; --zz-inject: 1', 'a } b { c', '<', '{', 'compact', 'detached'),
  );
  // A grouped slice nests its fields in their group (#1307): slice -> group -> field.
  const sliceArb = (id: string) => {
    const fields = FIELDS.filter((f) => f.slice === id);
    const flat = fields.filter((f) => !f.group);
    const groups = [...new Set(fields.filter((f) => f.group).map((f) => f.group!))];
    return fc.record({
      ...Object.fromEntries(flat.map((f) => [f.key, valueArb(f)])),
      ...Object.fromEntries(groups.map((g) => [g, fc.record(Object.fromEntries(fields.filter((f) => f.group === g).map((f) => [f.key, valueArb(f)])))])),
    });
  };
  const state = fc.record(Object.fromEntries([...new Set(FIELDS.map((f) => f.slice))].map((id) => [id, sliceArb(id)])));

  it('every output declaration has a legal name and an inert value; no new rem literal appears for these fields', async () => {
    await fc.assert(
      fc.property(state, (states) => {
        const out = computeServerThemeCSS({}, states as never);
        const css = out.rootVariablesCSS;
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

  it('server output for a valid value equals the slice\'s own variable, and an unknown value equals the default', async () => {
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
        const def = varsFor(f, f.def);
        for (const name of Object.keys(f.old)) expect(unk.get(name), name).toBe(def[name]);
      }),
      cfg,
    );
  });
});
