/**
 * Law X39 (#1275; step-0b rulings C5-C11): the `summarize` counts equal the counts of a
 * reference implementation written from the definitions.
 *
 * The reference below is written from the ruling text only, never from the implementation:
 *  - C5  ids are compared as String(x);
 *  - C6  re-runs of one review run id collapse to the greatest run_attempt, ties to the
 *        latest source.created_at, then the later array position; model is review.model
 *        or "unknown-model"; a resolution's author_model is never used;
 *  - C7  a chain is every review-resolution with one review_run_id; the latest wins
 *        (greatest source.created_at, then the later position; no source: position only),
 *        and replaces earlier replies completely;
 *  - C8  reviewAccuracy = {byModel, unjoined, unresolved}; per finding of each chain's
 *        winning reply; a joined reply with `findings: []` still creates its model key
 *        with {}; unresolved counts reviews with no resolution; an unmatched resolution
 *        counts only under `unjoined`;
 *  - C9  refuted = winning-reply findings with verdict false-positive or not-applicable
 *        (joined or not, overturned included); overturned = those with overturned: true;
 *  - C10 misreadings from pr-metrics blocks only: a value counts when it is a non-negative
 *        integer number, anything else adds 1 to missing.<field> for that field only;
 *  - C11 parseErrors counts {error, raw} records; other kinds are ignored.
 *
 * Record shape (an API assumption, flagged in the report): `{kind, schema, data, source?}`,
 * i.e. an `extractBlocks` record plus the collector's `source`; the block fields are in `data`.
 * Generated chains are either wholly with or wholly without `source.created_at`; a chain
 * mixing the two is not defined by the rulings and is not generated.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { summarize } from './metadataBlocks.js';

fc.configureGlobal({ seed: 1275, numRuns: 300 });

const REFUTED = new Set(['false-positive', 'not-applicable']);
const FIELDS = [
  ['listed', ['step0b', 'misreadings_listed']],
  ['caught', ['step0b', 'misreadings_caught']],
  ['probed', ['review_misreadings', 'probed']],
  ['caughtByContractTest', ['review_misreadings', 'caught_by_contract_test']],
];

const createdAt = (r) => {
  const t = r?.source?.created_at;
  return t === undefined ? undefined : Date.parse(t);
};

/** Reference implementation, from C5-C11. */
function reference(records) {
  const indexed = records.map((r, i) => ({ r, i }));
  const ofKind = (k) => indexed.filter(({ r }) => r.kind === k);

  // C6: collapse re-runs
  const reviewsById = new Map();
  for (const x of ofKind('gemini-review')) {
    const id = String(x.r.data.run_id);
    const cur = reviewsById.get(id);
    if (!cur) { reviewsById.set(id, x); continue; }
    const a = cur.r.data.run_attempt;
    const b = x.r.data.run_attempt;
    let takeNew;
    if (b !== a) takeNew = b > a;
    else if (createdAt(x.r) !== createdAt(cur.r)) takeNew = createdAt(x.r) > createdAt(cur.r);
    else takeNew = x.i > cur.i;
    if (takeNew) reviewsById.set(id, x);
  }

  // C7: winning reply per chain
  const chains = new Map();
  for (const x of ofKind('review-resolution')) {
    const id = String(x.r.data.review_run_id);
    const cur = chains.get(id);
    if (!cur) { chains.set(id, x); continue; }
    const ca = createdAt(cur.r);
    const cb = createdAt(x.r);
    let takeNew;
    if (ca !== undefined && cb !== undefined && ca !== cb) takeNew = cb > ca;
    else takeNew = x.i > cur.i;
    if (takeNew) chains.set(id, x);
  }

  // C8, C9
  const byModel = {};
  const unjoined = {};
  let refuted = 0;
  let overturned = 0;
  for (const [id, win] of chains) {
    const review = reviewsById.get(id);
    const findings = win.r.data.findings;
    let bucket;
    if (review) {
      const model = review.r.data.model ?? 'unknown-model';
      bucket = byModel[model] ?? (byModel[model] = {});
    } else bucket = unjoined;
    for (const f of findings) {
      bucket[f.verdict] = (bucket[f.verdict] ?? 0) + 1;
      if (REFUTED.has(f.verdict)) {
        refuted++;
        if (f.overturned === true) overturned++;
      }
    }
  }
  let unresolved = 0;
  for (const id of reviewsById.keys()) if (!chains.has(id)) unresolved++;

  // C10
  const misreadings = { listed: 0, caught: 0, probed: 0, caughtByContractTest: 0, missing: { listed: 0, caught: 0, probed: 0, caughtByContractTest: 0 } };
  for (const { r } of ofKind('pr-metrics')) {
    for (const [name, [a, b]] of FIELDS) {
      const v = r.data?.[a]?.[b];
      if (typeof v === 'number' && Number.isInteger(v) && v >= 0) misreadings[name] += v;
      else misreadings.missing[name]++;
    }
  }

  // C11
  const parseErrors = records.filter((r) => typeof r.error === 'string').length;

  return { reviewAccuracy: { byModel, unjoined, unresolved }, overturn: { refuted, overturned }, misreadings, parseErrors };
}

/* ---------- generators ---------- */

const IDS = [1, 2, 3, 4];
const idArb = fc.constantFrom(...IDS).chain((n) => fc.constantFrom(n, String(n)));
const MODELS = ['gemini-3-flash', 'gemini-3-pro', 'm-x'];
const VERDICTS = ['confirmed', 'false-positive', 'not-applicable', 'accepted', 'duplicate'];
const dateArb = fc.constantFrom('2026-12-01T00:00:00.000Z', '2026-12-02T00:00:00.000Z', '2026-12-03T00:00:00.000Z');

const reviewArb = fc.record({
  id: idArb,
  attempt: fc.integer({ min: 1, max: 3 }),
  model: fc.option(fc.constantFrom(...MODELS), { nil: undefined }),
  at: dateArb,
}).map(({ id, attempt, model, at }) => ({
  kind: 'gemini-review', schema: 1,
  data: { run_id: id, run_attempt: attempt, ...(model === undefined ? {} : { model }) },
  source: { type: 'pr-comment', created_at: at },
}));

const findingArb = fc.record({
  verdict: fc.constantFrom(...VERDICTS),
  overturned: fc.option(fc.boolean(), { nil: undefined }),
}).map(({ verdict, overturned }) => (overturned === undefined ? { verdict } : { verdict, overturned }));

const resolutionArb = fc.record({
  id: idArb,
  findings: fc.array(findingArb, { maxLength: 4 }),
  at: dateArb,
  author: fc.constantFrom('claude-x', 'gemini-3-flash', 'm-x'),
}).map(({ id, findings, at, author }) => {
  const rec = { kind: 'review-resolution', schema: 2, data: { review_run_id: id, author_model: author, findings } };
  // a chain is wholly with or wholly without a date, decided by its id (see header)
  return Number(id) % 2 === 0 ? { ...rec, source: { type: 'pr-comment', created_at: at } } : rec;
});

const nonNegInt = fc.integer({ min: 0, max: 9 });
const badValue = fc.constantFrom(undefined, null, '3', -1, 1.5, true, [], {}, Number.NaN);
const countArb = fc.oneof(nonNegInt, nonNegInt, badValue);
const metricsArb = fc.record({
  listed: countArb, caught: countArb, probed: countArb, ctc: countArb,
  hasStep: fc.boolean(), hasRev: fc.boolean(), pr: idArb,
}).map(({ listed, caught, probed, ctc, hasStep, hasRev, pr }) => {
  const data = { pr };
  const put = (obj, k, v) => { if (v !== undefined) obj[k] = v; };
  if (hasStep) { data.step0b = {}; put(data.step0b, 'misreadings_listed', listed); put(data.step0b, 'misreadings_caught', caught); }
  if (hasRev) { data.review_misreadings = {}; put(data.review_misreadings, 'probed', probed); put(data.review_misreadings, 'caught_by_contract_test', ctc); }
  return { kind: 'pr-metrics', schema: 1, data };
});

const otherArb = fc.oneof(
  fc.constantFrom('step-report', 'session-summary', 'other').map((kind) => ({ kind, schema: 1, data: { kind, run_id: 1, review_run_id: 1, findings: [{ verdict: 'confirmed' }], step0b: { misreadings_listed: 99 } } })),
  fc.constant({ error: 'boom', raw: 'a: [x' }),
);

const recordsArb = fc.array(fc.oneof({ weight: 3, arbitrary: reviewArb }, { weight: 4, arbitrary: resolutionArb }, { weight: 2, arbitrary: metricsArb }, { weight: 1, arbitrary: otherArb }), { maxLength: 18 });

describe('X39: summarize equals the reference implementation', () => {
  it('X39 property: any array of generated records (seed 1275)', async () => {
    await fc.assert(fc.property(recordsArb, (records) => {
      const copy = structuredClone(records);
      expect(summarize(records)).toEqual(reference(records));
      expect(records).toEqual(copy); // summarize is pure
    }));
  });

  it('X39 the reference is not trivially zero over the generator (guards against a vacuous property)', async () => {
    let nonTrivial = 0;
    await fc.assert(fc.property(recordsArb, (records) => {
      const r = reference(records);
      if (Object.keys(r.reviewAccuracy.byModel).length > 0 && r.overturn.refuted > 0) nonTrivial++;
      return true;
    }));
    expect(nonTrivial).toBeGreaterThan(10);
  });
});

/* ---------- explicit boundary examples (hand-computed expectations) ---------- */

const review = (run_id, extra = {}, source = { created_at: '2026-12-01T00:00:00Z' }) => ({ kind: 'gemini-review', schema: 1, data: { run_id, run_attempt: 1, model: 'A', ...extra }, ...(source ? { source } : {}) });
const resolution = (review_run_id, findings, source) => ({ kind: 'review-resolution', schema: 2, data: { review_run_id, author_model: 'R', findings }, ...(source ? { source } : {}) });
const metrics = (data) => ({ kind: 'pr-metrics', schema: 1, data });
const at = (d) => ({ created_at: `2026-12-0${d}T00:00:00Z` });
const ZERO_MIS = { listed: 0, caught: 0, probed: 0, caughtByContractTest: 0, missing: { listed: 0, caught: 0, probed: 0, caughtByContractTest: 0 } };

describe('X39: boundaries', () => {
  it('X39 an empty input gives all-zero counts', () => {
    expect(summarize([])).toEqual({
      reviewAccuracy: { byModel: {}, unjoined: {}, unresolved: 0 },
      overturn: { refuted: 0, overturned: 0 },
      misreadings: ZERO_MIS,
      parseErrors: 0,
    });
  });

  it('X39 a joined chain counts per finding under the review model; ids join as strings (number vs string)', () => {
    const out = summarize([review(7), resolution('7', [{ verdict: 'confirmed' }, { verdict: 'confirmed' }, { verdict: 'false-positive' }], at(2))]);
    expect(out.reviewAccuracy).toEqual({ byModel: { A: { confirmed: 2, 'false-positive': 1 } }, unjoined: {}, unresolved: 0 });
    expect(out.overturn).toEqual({ refuted: 1, overturned: 0 });
  });

  it('X39 latest reply wins by created_at regardless of array position, and replaces earlier ones completely', () => {
    const late = resolution(1, [{ verdict: 'confirmed' }], at(3));
    const early = resolution(1, [{ verdict: 'false-positive' }, { verdict: 'false-positive' }], at(2));
    for (const order of [[late, early], [early, late]]) {
      const out = summarize([review(1), ...order]);
      expect(out.reviewAccuracy.byModel).toEqual({ A: { confirmed: 1 } });
      expect(out.overturn).toEqual({ refuted: 0, overturned: 0 });
    }
  });

  it('X39 equal created_at: the later array position wins', () => {
    const x = resolution(1, [{ verdict: 'confirmed' }], at(2));
    const y = resolution(1, [{ verdict: 'accepted' }], at(2));
    expect(summarize([review(1), x, y]).reviewAccuracy.byModel).toEqual({ A: { accepted: 1 } });
    expect(summarize([review(1), y, x]).reviewAccuracy.byModel).toEqual({ A: { confirmed: 1 } });
  });

  it('X39 (C7) equal source.created_at on three replies: the last array position wins', () => {
    const mk = (v) => resolution(1, [{ verdict: v }], at(2));
    const out = summarize([review(1), mk('confirmed'), mk('accepted'), mk('duplicate')]);
    expect(out.reviewAccuracy.byModel).toEqual({ A: { duplicate: 1 } });
  });

  it('X39 (C6) equal run_attempt and equal created_at: the later array position wins', () => {
    const mk = (model) => ({ kind: 'gemini-review', schema: 1, data: { run_id: 1, run_attempt: 2, model }, source: at(2) });
    const res = resolution(1, [{ verdict: 'confirmed' }], at(5));
    expect(summarize([mk('A'), mk('B'), res]).reviewAccuracy.byModel).toEqual({ B: { confirmed: 1 } });
    expect(summarize([mk('B'), mk('A'), res]).reviewAccuracy.byModel).toEqual({ A: { confirmed: 1 } });
  });

  it('X39 records without source order by position only', () => {
    const x = resolution(1, [{ verdict: 'confirmed' }]);
    const y = resolution(1, [{ verdict: 'accepted' }]);
    expect(summarize([review(1), x, y]).reviewAccuracy.byModel).toEqual({ A: { accepted: 1 } });
    expect(summarize([review(1), y, x]).reviewAccuracy.byModel).toEqual({ A: { confirmed: 1 } });
  });

  it('X39 a joined reply with findings: [] still creates its model key with {}', () => {
    const out = summarize([review(1), resolution(1, [], at(2))]);
    expect(out.reviewAccuracy).toEqual({ byModel: { A: {} }, unjoined: {}, unresolved: 0 });
  });

  it('X39 an unjoined resolution counts only under unjoined, never under a model (its own or unknown)', () => {
    const out = summarize([resolution(9, [{ verdict: 'confirmed' }, { verdict: 'not-applicable' }], at(2))]);
    expect(out.reviewAccuracy).toEqual({ byModel: {}, unjoined: { confirmed: 1, 'not-applicable': 1 }, unresolved: 0 });
    expect(out.overturn).toEqual({ refuted: 1, overturned: 0 });
  });

  it('X39 an unjoined resolution with findings: [] creates no model key', () => {
    expect(summarize([resolution(9, [], at(2))]).reviewAccuracy).toEqual({ byModel: {}, unjoined: {}, unresolved: 0 });
  });

  it('X39 unresolved counts reviews with no resolution; re-runs of one run id count once', () => {
    const out = summarize([review(1), { ...review(1), data: { run_id: '1', run_attempt: 2, model: 'B' } }, review(2), review(3), resolution(3, [], at(2))]);
    expect(out.reviewAccuracy.unresolved).toBe(2);
    expect(out.reviewAccuracy.byModel).toEqual({ A: {} });
  });

  it('X39 re-runs collapse to the greatest run_attempt (its model is the reviewer)', () => {
    const r1 = { ...review(1), data: { run_id: 1, run_attempt: 1, model: 'A' } };
    const r2 = { ...review(1), data: { run_id: 1, run_attempt: 2, model: 'B' } };
    for (const order of [[r1, r2], [r2, r1]]) {
      expect(summarize([...order, resolution(1, [{ verdict: 'confirmed' }], at(2))]).reviewAccuracy.byModel).toEqual({ B: { confirmed: 1 } });
    }
  });

  it('X39 equal run_attempt ties go to the later created_at, then the later position', () => {
    const mk = (model, d) => ({ kind: 'gemini-review', schema: 1, data: { run_id: 1, run_attempt: 1, model }, source: at(d) });
    const res = resolution(1, [{ verdict: 'confirmed' }], at(5));
    expect(summarize([mk('A', 3), mk('B', 2), res]).reviewAccuracy.byModel).toEqual({ A: { confirmed: 1 } });
    expect(summarize([mk('B', 2), mk('A', 3), res]).reviewAccuracy.byModel).toEqual({ A: { confirmed: 1 } });
    expect(summarize([mk('A', 2), mk('B', 2), res]).reviewAccuracy.byModel).toEqual({ B: { confirmed: 1 } });
  });

  it('X39 a review with no model goes under unknown-model, and the resolver author_model is not used', () => {
    const out = summarize([{ kind: 'gemini-review', schema: 1, data: { run_id: 1, run_attempt: 1 }, source: at(1) }, resolution(1, [{ verdict: 'confirmed' }], at(2))]);
    expect(out.reviewAccuracy.byModel).toEqual({ 'unknown-model': { confirmed: 1 } });
  });

  it('X39 refuted counts false-positive and not-applicable (overturned included); overturned counts the flagged ones', () => {
    const out = summarize([
      review(1),
      resolution(1, [
        { verdict: 'false-positive' },
        { verdict: 'not-applicable', overturned: true },
        { verdict: 'false-positive', overturned: true },
        { verdict: 'confirmed', overturned: true },
        { verdict: 'accepted', overturned: false },
      ], at(2)),
    ]);
    expect(out.overturn).toEqual({ refuted: 3, overturned: 2 });
  });

  it('X39 misreadings sum the four paths; a missing or invalid field adds 1 to that field only', () => {
    const out = summarize([
      metrics({ step0b: { misreadings_listed: 12, misreadings_caught: 9 }, review_misreadings: { probed: 4, caught_by_contract_test: 3 } }),
      metrics({ step0b: { misreadings_listed: 5 }, review_misreadings: { probed: 2 } }),
      metrics({}),
      metrics({ step0b: { misreadings_listed: -1, misreadings_caught: 1.5 }, review_misreadings: { probed: null, caught_by_contract_test: '2' } }),
    ]);
    expect(out.misreadings).toEqual({
      listed: 17, caught: 9, probed: 6, caughtByContractTest: 3,
      missing: { listed: 2, caught: 3, probed: 2, caughtByContractTest: 3 },
    });
  });

  it('X39 a block with probed but no caught_by_contract_test adds exactly 1 to missing (not 0, not 2)', () => {
    const out = summarize([metrics({ step0b: { misreadings_listed: 1, misreadings_caught: 1 }, review_misreadings: { probed: 4 } })]);
    expect(out.misreadings).toEqual({ listed: 1, caught: 1, probed: 4, caughtByContractTest: 0, missing: { listed: 0, caught: 0, probed: 0, caughtByContractTest: 1 } });
  });

  it('X39 zero is a valid count, not missing', () => {
    const out = summarize([metrics({ step0b: { misreadings_listed: 0, misreadings_caught: 0 }, review_misreadings: { probed: 0, caught_by_contract_test: 0 } })]);
    expect(out.misreadings).toEqual(ZERO_MIS);
  });

  it('X39 only pr-metrics feed misreadings; step-report blocks and other kinds are ignored', () => {
    const out = summarize([
      { kind: 'step-report', schema: 1, data: { step0b: { misreadings_listed: 50 } } },
      { kind: 'something', data: { step0b: { misreadings_listed: 50 } } },
    ]);
    expect(out.misreadings).toEqual(ZERO_MIS);
  });

  it('X39 parseErrors counts {error, raw} records only', () => {
    const out = summarize([{ error: 'x', raw: 'a' }, { kind: 'step-report', schema: 1, data: {} }, { error: 'y', raw: 'b' }]);
    expect(out.parseErrors).toBe(2);
    expect(out.reviewAccuracy).toEqual({ byModel: {}, unjoined: {}, unresolved: 0 });
  });
});
