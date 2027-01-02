/**
 * Laws X41 and X42 (#1324, contract v2) for `report(records)`.
 *
 *  - X41: `report` equals a reference written from the contract. A missing value is never zero,
 *    and every total states its coverage.
 *  - X42: reordering records whose `source.created_at` are all distinct changes nothing but the
 *    order of `violations`.
 *
 * The reference below is written from the contract (rules R4-R14 and "Values"), never from the
 * implementation. `summary` is `summarize(records)` by R5 (X39 covers it). Reviews and their
 * winning resolution are matched as X39's rulings C5-C7 define (ids as strings; re-runs collapse
 * to the greatest run_attempt, then created_at, then position; the latest resolution wins).
 *
 * Generated records never mix dated and undated `pr-metrics` within one item, or dated and undated
 * resolutions within one review run id: the contract does not order such a mix.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { summarize } from './metadataBlocks.js';
import { report } from './metadataReport.js';

fc.configureGlobal({ seed: 1324, numRuns: 400 });

/* ---------- reference, from the contract ---------- */

const COUNT_FIELDS = ['tokens', 'cache_read_tokens', 'tool_uses', 'duration_ms'];
const known = (v) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);
const sumOf = (xs) => xs.reduce((a, b) => a + b, 0);

function total(values) {
  const got = values.map(known).filter((v) => v !== null).sort((a, b) => a - b);
  const n = got.length;
  return {
    sum: n ? sumOf(got) : null,
    median: n ? (got[Math.floor((n - 1) / 2)] + got[Math.ceil((n - 1) / 2)]) / 2 : null,
    covered: n,
    missing: values.length - n,
  };
}

const itemOf = (r) => {
  if (r.kind !== 'step-report' && r.kind !== 'pr-metrics') return null;
  const issue = r.data?.issue;
  return Number.isInteger(issue) && issue > 0 ? issue : null;
};
const named = (v) => (typeof v === 'string' && v !== '' ? v : 'unknown');
const processOf = (r) => (typeof r.data?.process === 'string' && /^[0-9a-f]{7,40}$/i.test(r.data.process) ? r.data.process : 'unknown');
const dateOf = (r) => (r.source?.created_at === undefined ? null : Date.parse(r.source.created_at));
/** true when `b`, later in the array than `a`, replaces it: greatest created_at; ties or no date, position. */
const replaces = (a, b) => !(dateOf(a) !== null && dateOf(b) !== null && dateOf(b) < dateOf(a));

function groupBy(records, key) {
  const out = new Map();
  for (const r of records) {
    const k = key(r);
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(r);
  }
  return out;
}

function costOf(steps) {
  const by = (key) => Object.fromEntries([...groupBy(steps, key)].map(([k, rs]) => [k, {
    reports: rs.length,
    ...Object.fromEntries(COUNT_FIELDS.map((f) => [f, total(rs.map((r) => r.data[f]))])),
  }]));
  return {
    byIssue: by((r) => (itemOf(r) === null ? 'unknown' : String(itemOf(r)))),
    byStep: by((r) => named(r.data.step)),
    byRole: by((r) => named(r.data.role)),
    byModel: by((r) => named(r.data.model)),
  };
}

function arbiterShareOf(steps) {
  const arbiter = total(steps.filter((r) => r.data.role === 'arbiter').map((r) => r.data.tokens));
  const agents = total(steps.filter((r) => r.data.role !== 'arbiter').map((r) => r.data.tokens));
  const ratio = arbiter.sum === null || agents.sum === null || agents.sum === 0 ? null : arbiter.sum / agents.sum;
  return { arbiter, agents, ratio };
}

function coverageOf(steps, unattributed) {
  const count = (pred) => {
    const c = steps.filter(pred).length;
    return { count: c, share: steps.length ? c / steps.length : null };
  };
  return {
    stepReports: steps.length,
    unattributed,
    missing: {
      tokens: count((r) => known(r.data.tokens) === null),
      tool_uses: count((r) => known(r.data.tool_uses) === null),
      duration_ms: count((r) => known(r.data.duration_ms) === null),
      process: count((r) => processOf(r) === 'unknown'),
    },
  };
}

/** every item with all its records and the facts the per-item rules need */
function itemsOf(records) {
  const items = new Map();
  for (const r of records) {
    const issue = itemOf(r);
    if (issue === null) continue;
    if (!items.has(issue)) items.set(issue, { steps: [], metrics: [], latest: null });
    const item = items.get(issue);
    if (r.kind === 'step-report') item.steps.push(r);
    else {
      item.metrics.push(r);
      if (item.latest === null || replaces(item.latest, r)) item.latest = r;
    }
  }
  return items;
}

function reviewsOf(records) {
  const reviews = new Map();
  const winners = new Map();
  for (const r of records) {
    if (r.kind === 'gemini-review') {
      const id = String(r.data.run_id);
      const cur = reviews.get(id);
      const takes = !cur
        || r.data.run_attempt > cur.data.run_attempt
        || (r.data.run_attempt === cur.data.run_attempt && replaces(cur, r));
      if (takes) reviews.set(id, r);
    } else if (r.kind === 'review-resolution') {
      const id = String(r.data.review_run_id);
      if (!winners.has(id) || replaces(winners.get(id), r)) winners.set(id, r);
    }
  }
  return [...reviews].map(([id, review]) => ({ review, resolution: winners.get(id) }));
}

function reworkFacts(item) {
  const repeatedRuns = item.steps.length === 0
    ? null
    : item.steps.length - new Set(item.steps.map((r) => JSON.stringify([named(r.data.step), named(r.data.role)]))).size;
  const d = item.latest?.data;
  return {
    repeatedRuns,
    disputesRaised: known(d?.disputes?.raised),
    disputesUpheld: known(d?.disputes?.upheld),
    testsCorrected: known(d?.tests_corrected_after_implementation_began),
  };
}

function reworkOf(items) {
  const rows = [...items].map(([issue, item]) => [String(issue), reworkFacts(item)]);
  const column = (f) => total(rows.map(([, row]) => row[f]));
  return {
    items: Object.fromEntries(rows),
    repeatedRuns: column('repeatedRuns'),
    disputesRaised: column('disputesRaised'),
    disputesUpheld: column('disputesUpheld'),
    testsCorrected: column('testsCorrected'),
  };
}

const isDefectFinding = (f) => f.verdict === 'confirmed' || f.verdict === 'missed';
const isFixed = (f) => typeof f.fixed_in === 'number' || (typeof f.fixed_in === 'string' && f.fixed_in !== '');

function verdictOf(item, reviews) {
  const facts = reworkFacts(item);
  const prs = new Set(item.metrics.map((r) => r.source?.number).filter((n) => n !== undefined));
  const mine = reviews.filter(({ review }) => prs.has(review.source?.number));
  const findings = mine.flatMap(({ resolution }) => resolution?.data.findings ?? []).filter(isDefectFinding);
  if (facts.repeatedRuns > 0 || facts.disputesRaised > 0 || facts.testsCorrected > 0 || findings.some(isFixed)) return 'no';
  const clean = item.steps.some((r) => r.data.step === '1')
    && item.steps.some((r) => r.data.step === '3')
    && facts.disputesRaised === 0
    && facts.testsCorrected === 0
    && mine.length > 0
    && mine.every(({ resolution }) => resolution !== undefined)
    && findings.every(isFixed);
  return clean ? 'yes' : 'unknown';
}

function firstTimeThroughOf(items, reviews) {
  const verdicts = Object.fromEntries([...items].map(([issue, item]) => [String(issue), verdictOf(item, reviews)]));
  const n = (v) => Object.values(verdicts).filter((x) => x === v).length;
  const yes = n('yes');
  const no = n('no');
  return { yes, no, unknown: n('unknown'), share: yes + no ? yes / (yes + no) : null, items: verdicts };
}

function yieldOf(items) {
  const all = [...items.values()];
  const listOf = (item) => (Array.isArray(item.latest?.data.defects_after_step0) ? item.latest.data.defects_after_step0 : null);
  const withList = all.filter((item) => listOf(item) !== null);
  const byStage = {};
  for (const item of withList) {
    for (const d of listOf(item)) {
      const a = d.introduced ?? 'unknown';
      const b = d.caught ?? 'unknown';
      byStage[a] ??= {};
      byStage[a][b] = (byStage[a][b] ?? 0) + 1;
    }
  }
  const priced = withList.filter((item) => item.steps.length > 0 && item.steps.every((r) => known(r.data.tokens) !== null));
  const tokens = sumOf(priced.flatMap((item) => item.steps.map((r) => r.data.tokens)));
  const defects = sumOf(priced.map((item) => listOf(item).length));
  return {
    defects: {
      total: sumOf(withList.map((item) => listOf(item).length)),
      byStage,
      covered: withList.length,
      missing: all.length - withList.length,
    },
    tokensPerDefect: {
      value: priced.length && defects ? tokens / defects : null,
      tokens,
      defects,
      covered: priced.length,
      missing: all.length - priced.length,
    },
    mutationProofs: {
      applied: total(all.map((item) => item.latest?.data.mutation_proofs?.applied)),
      killed: total(all.map((item) => item.latest?.data.mutation_proofs?.killed)),
    },
  };
}

function violationsOf(records) {
  const out = [];
  for (const r of records) {
    const missing = [];
    const need = (name, ok) => { if (!ok) missing.push(name); };
    if (r.kind === 'step-report') {
      need('tokens', known(r.data.tokens) !== null);
      if (r.data.role === 'arbiter') need('cache_read_tokens', known(r.data.cache_read_tokens) !== null);
      else {
        need('tool_uses', known(r.data.tool_uses) !== null);
        need('duration_ms', known(r.data.duration_ms) !== null);
      }
      need('process', processOf(r) !== 'unknown');
    } else if (r.kind === 'pr-metrics') {
      need('disputes.raised', known(r.data.disputes?.raised) !== null);
      need('tests_corrected_after_implementation_began', known(r.data.tests_corrected_after_implementation_began) !== null);
      need('defects_after_step0', Array.isArray(r.data.defects_after_step0));
      need('process', processOf(r) !== 'unknown');
    }
    if (missing.length) out.push({ url: r.source?.url ?? null, kind: r.kind, issue: itemOf(r), fields: missing });
  }
  return out;
}

const pairOf = (r) => JSON.stringify([r ? processOf(r) : 'unknown', r ? named(r.data.condition) : 'unknown']);
const byString = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function reference(records) {
  const steps = records.filter((r) => r.kind === 'step-report');
  const items = itemsOf(records);
  const reviews = reviewsOf(records);
  const unattributed = records.filter((r) => (r.kind === 'step-report' || r.kind === 'pr-metrics') && itemOf(r) === null).length;

  const pairs = new Set([...steps.map(pairOf), ...[...items.values()].map((item) => pairOf(item.latest))]);
  const groups = [...pairs].map((pair) => {
    const [process, condition] = JSON.parse(pair);
    const mySteps = steps.filter((r) => pairOf(r) === pair);
    const myItems = new Map([...items].filter(([, item]) => pairOf(item.latest) === pair));
    return {
      process,
      condition,
      cost: costOf(mySteps),
      arbiterShare: arbiterShareOf(mySteps),
      rework: reworkOf(myItems),
      firstTimeThrough: firstTimeThroughOf(myItems, reviews),
      yield: yieldOf(myItems),
      coverage: coverageOf(mySteps, mySteps.filter((r) => itemOf(r) === null).length),
    };
  }).sort((a, b) => byString(a.process, b.process) || byString(a.condition, b.condition));

  return {
    summary: summarize(records),
    cost: costOf(steps),
    arbiterShare: arbiterShareOf(steps),
    rework: reworkOf(items),
    firstTimeThrough: firstTimeThroughOf(items, reviews),
    yield: yieldOf(items),
    coverage: coverageOf(steps, unattributed),
    violations: violationsOf(records),
    groups,
  };
}

/* ---------- generators ---------- */

const DATES = ['2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z', '2026-12-03T00:00:00Z'];
const opt = (arb) => fc.oneof({ weight: 5, arbitrary: arb }, { weight: 1, arbitrary: fc.constant(undefined) });
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const countArb = fc.oneof(
  { weight: 4, arbitrary: fc.constant(0) },
  { weight: 4, arbitrary: fc.integer({ min: 1, max: 200 }) },
  { weight: 2, arbitrary: fc.constantFrom(undefined, null, '3', -1, 1.5, true, Number.NaN) },
);
const issueArb = fc.oneof(
  { weight: 8, arbitrary: fc.constantFrom(1, 2, 3, 40) },
  { weight: 1, arbitrary: fc.constantFrom(undefined, 0, -1, 1.5, '2') },
);
const processArb = fc.constantFrom('1b3c057', '076b202', 'e82d815abc', 'abc123', 'not-a-sha', 'a'.repeat(41), '', undefined);
const conditionArb = fc.constantFrom('baseline', 'baseline', 'Baseline', 'arm-b', '', undefined);
const dateArb = fc.constantFrom(...DATES);
const prArb = fc.constantFrom(10, 11, 12);

const stepArb = fc.record({
  issue: issueArb,
  step: fc.constantFrom('1', '1', '3', '3', '0b-audit', '', 1, undefined),
  role: fc.constantFrom('arbiter', 'test-author', 'implementer', '', undefined),
  model: fc.constantFrom('claude-a', 'claude-b', '', undefined),
  process: processArb,
  condition: conditionArb,
  tokens: countArb,
  cache_read_tokens: countArb,
  tool_uses: countArb,
  duration_ms: countArb,
  hasSource: fc.boolean(),
  at: dateArb,
}).map(({ hasSource, at, ...data }) => ({
  kind: 'step-report',
  schema: 1,
  data: clean(data),
  ...(hasSource ? { source: { url: `u/step/${at}`, number: 1, created_at: at } } : {}),
}));

const defectArb = fc.record({
  introduced: fc.constantFrom('step0', 'step3', undefined),
  caught: fc.constantFrom('step0b', 'step7', undefined),
}).map(clean);

/** pr-metrics of an even issue carry no created_at, so one item is never a dated/undated mix */
const metricsOf = ({ issue, number, at, hasSource, data }) => {
  const dated = !(issue % 2 === 0);
  const source = { url: `u/pr/${number}`, ...(number === undefined ? {} : { number }), ...(dated ? { created_at: at } : {}) };
  return {
    kind: 'pr-metrics',
    schema: 1,
    data: clean({ issue, ...data }),
    ...(dated || hasSource ? { source } : {}),
  };
};
const metricsArb = fc.record({
  issue: issueArb,
  number: opt(prArb),
  at: dateArb,
  hasSource: fc.boolean(),
  data: fc.record({
    process: processArb,
    condition: conditionArb,
    disputes: opt(fc.record({ raised: countArb, upheld: countArb }).map(clean)),
    tests_corrected_after_implementation_began: countArb,
    defects_after_step0: fc.oneof(
      { weight: 4, arbitrary: fc.array(defectArb, { maxLength: 3 }) },
      { weight: 1, arbitrary: fc.constantFrom(undefined, null, 2, 'none') },
    ),
    mutation_proofs: opt(fc.record({ applied: countArb, killed: countArb }).map(clean)),
  }).map(clean),
}).map(metricsOf);

const reviewArb = fc.record({
  run: fc.constantFrom(1, 2, '3', 4),
  attempt: fc.integer({ min: 1, max: 2 }),
  number: prArb,
  at: dateArb,
}).map(({ run, attempt, number, at }) => ({
  kind: 'gemini-review',
  schema: 1,
  data: { run_id: run, run_attempt: attempt, model: 'gemini-x' },
  source: { url: `u/review/${run}`, number, created_at: at },
}));

const findingArb = fc.record({
  verdict: fc.constantFrom('confirmed', 'missed', 'false-positive', 'not-applicable', 'duplicate'),
  fixed_in: fc.constantFrom('64cb68e', 1234567, '', null, undefined),
}).map(clean);

/** a chain is wholly dated or wholly undated, by its run id; the resolution's own number is unrelated */
const resolutionOf = ({ run, findings, at, number }) => ({
  kind: 'review-resolution',
  schema: 2,
  data: { review_run_id: String(run), findings },
  source: { url: `u/res/${run}`, number, ...(Number(run) % 2 === 0 ? {} : { created_at: at }) },
});
const resolutionArb = fc.record({
  run: fc.constantFrom(1, 2, 3, 4, 9),
  findings: fc.array(findingArb, { maxLength: 2 }),
  at: dateArb,
  number: prArb,
}).map(resolutionOf);

/** one complete, mostly clean item, so "yes" and priced items are common */
const cleanItemArb = fc.record({
  issue: fc.constantFrom(1, 2, 3, 40),
  number: prArb,
  run: fc.constantFrom(1, 2, 3, 4),
  process: fc.constantFrom('1b3c057', '076b202'),
  findings: fc.array(findingArb, { maxLength: 1 }),
  resolved: fc.boolean(),
  raised: fc.constantFrom(0, 0, 0, 1),
  defects: fc.array(defectArb, { maxLength: 2 }),
  tokens: fc.integer({ min: 0, max: 500 }),
}).map(({ issue, number, run, process, findings, resolved, raised, defects, tokens }) => {
  const step = (s, role) => ({
    kind: 'step-report',
    schema: 1,
    data: { issue, step: s, role, model: 'claude-a', process, condition: 'baseline', tokens, tool_uses: 2, duration_ms: 3 },
    source: { url: `u/clean/${issue}/${s}`, number: issue, created_at: DATES[0] },
  });
  const review = { kind: 'gemini-review', schema: 1, data: { run_id: run, run_attempt: 1, model: 'gemini-x' }, source: { url: 'u/r', number, created_at: DATES[1] } };
  const metrics = metricsOf({
    issue,
    number,
    at: DATES[1],
    hasSource: true,
    data: { process, condition: 'baseline', disputes: { raised, upheld: 0 }, tests_corrected_after_implementation_began: 0, defects_after_step0: defects },
  });
  return [step('1', 'test-author'), step('3', 'implementer'), metrics, review, ...(resolved ? [resolutionOf({ run, findings, at: DATES[2], number })] : [])];
});

const otherArb = fc.constantFrom(
  { kind: 'session-summary', schema: 1, data: { issue: 77, tokens: 5 } },
  { error: 'bad yaml', raw: 'a: [x', source: { url: 'u/err' } },
);

const chunkArb = fc.oneof(
  { weight: 5, arbitrary: stepArb.map((r) => [r]) },
  { weight: 3, arbitrary: metricsArb.map((r) => [r]) },
  { weight: 2, arbitrary: reviewArb.map((r) => [r]) },
  { weight: 2, arbitrary: resolutionArb.map((r) => [r]) },
  { weight: 2, arbitrary: cleanItemArb },
  { weight: 1, arbitrary: otherArb.map((r) => [r]) },
);
const recordsArb = fc.array(chunkArb, { maxLength: 10 }).map((chunks) => chunks.flat());

/** every record gets its own created_at; array order and date order are independent */
const distinctArb = recordsArb.chain((records) => fc.record({
  stamps: fc.shuffledSubarray(records.map((_, i) => i), { minLength: records.length }),
  order: fc.shuffledSubarray(records.map((_, i) => i), { minLength: records.length }),
}).map(({ stamps, order }) => {
  const dated = records.map((r, i) => ({
    ...r,
    source: { url: `u/${i}`, ...r.source, created_at: new Date(Date.UTC(2026, 0, 1) + stamps[i] * 60000).toISOString() },
  }));
  return { original: dated, permuted: order.map((i) => dated[i]) };
}));

/* ---------- laws ---------- */

describe('X41: report equals the reference written from the contract', () => {
  it('X41 property: any array of generated records (seed 1324)', async () => {
    await fc.assert(fc.property(recordsArb, (records) => {
      const copy = structuredClone(records);
      expect(report(records)).toEqual(reference(records));
      expect(records).toEqual(copy); // R4: the input is not mutated
    }));
  });

  it('X41 the generator reaches every outcome (guards against a vacuous property)', async () => {
    const seen = { yes: 0, no: 0, unknown: 0, priced: 0, violations: 0, groups: 0 };
    await fc.assert(fc.property(recordsArb, (records) => {
      const r = reference(records);
      for (const v of ['yes', 'no', 'unknown']) if (r.firstTimeThrough[v] > 0) seen[v]++;
      if (r.yield.tokensPerDefect.value !== null) seen.priced++;
      if (r.violations.length > 0) seen.violations++;
      if (r.groups.length > 1) seen.groups++;
    }));
    for (const count of Object.values(seen)) expect(count).toBeGreaterThan(15);
  });
});

const violationKeys = (violations) => violations.map((v) => JSON.stringify([v.url, v.kind, v.issue, v.fields])).sort();

describe('X42: order independence when created_at are distinct', () => {
  it('X42 property: a permutation changes only the order of violations (seed 1324)', async () => {
    await fc.assert(fc.property(distinctArb, ({ original, permuted }) => {
      const { violations: a, ...restA } = report(original);
      const { violations: b, ...restB } = report(permuted);
      expect(restB).toEqual(restA);
      expect(violationKeys(b)).toEqual(violationKeys(a));
    }));
  });
});

/* ---------- boundary examples, expectations computed by hand from the contract ---------- */

const SHA = '1b3c057';
const at = (d) => `2026-12-0${d}T00:00:00Z`;
const step = (data = {}, source) => ({
  kind: 'step-report',
  schema: 1,
  data: { issue: 1, step: '1', role: 'test-author', model: 'm', process: SHA, condition: 'baseline', tokens: 100, tool_uses: 4, duration_ms: 1000, ...data },
  ...(source ? { source } : {}),
});
const metrics = (data = {}, source = { url: 'u/pr', number: 10, created_at: at(1) }) => ({
  kind: 'pr-metrics',
  schema: 1,
  data: { issue: 1, process: SHA, condition: 'baseline', disputes: { raised: 0, upheld: 0 }, tests_corrected_after_implementation_began: 0, defects_after_step0: [], ...data },
  ...(source ? { source } : {}),
});
const review = (run_id = 5, number = 10, attempt = 1) => ({ kind: 'gemini-review', schema: 1, data: { run_id, run_attempt: attempt, model: 'g' }, source: { url: 'u/review', number, created_at: at(2) } });
const resolution = (findings = [], run = 5, d = 3) => ({ kind: 'review-resolution', schema: 2, data: { review_run_id: String(run), findings }, source: { url: 'u/res', number: 10, created_at: at(d) } });
/** an item that satisfies every "yes" condition of R9 */
const yesItem = () => [step(), step({ step: '3', role: 'implementer' }), metrics(), review(), resolution()];
const NONE = { sum: null, median: null, covered: 0, missing: 0 };

describe('X41: totals and missing values', () => {
  it('X41 (M1, M2) a missing count is left out of sum and median and counted as missing', () => {
    const out = report([step({ tokens: 10 }), step({ tokens: undefined }), step({ tokens: undefined }), step({ tokens: 30 })]);
    expect(out.cost.byIssue['1'].tokens).toEqual({ sum: 40, median: 20, covered: 2, missing: 2 });
    expect(out.cost.byIssue['1'].reports).toBe(4);
  });

  it('X41 (M1) only a non-negative integer number is a count; 0 is one', () => {
    const bad = [null, '3', -1, 1.5, true, Number.NaN, Infinity, []].map((v) => step({ tool_uses: v }));
    expect(report([step({ tool_uses: 0 }), ...bad]).cost.byRole['test-author'].tool_uses).toEqual({ sum: 0, median: 0, covered: 1, missing: 8 });
    expect(report(bad).cost.byRole['test-author'].tool_uses).toEqual({ sum: null, median: null, covered: 0, missing: 8 });
  });

  it('X41 (M2) the median is numeric; an even count takes the mean of the middle two', () => {
    const tokens = (list) => report(list.map((n) => step({ tokens: n }))).cost.byStep['1'].tokens.median;
    expect(tokens([100, 9, 10])).toBe(10);
    expect(tokens([100, 9, 10, 13])).toBe(11.5);
  });

  it('X41 unnamed step, role and model, and a non-item issue, fall under "unknown"', () => {
    const out = report([step({ issue: '7', step: 1, role: '', model: undefined }), step({ issue: 0, step: '01', role: 'r', model: 'M ' })]);
    expect(Object.keys(out.cost.byIssue)).toEqual(['unknown']);
    expect(Object.keys(out.cost.byStep).sort()).toEqual(['01', 'unknown']);
    expect(Object.keys(out.cost.byRole).sort()).toEqual(['r', 'unknown']);
    expect(Object.keys(out.cost.byModel).sort()).toEqual(['M ', 'unknown']);
    expect(out.coverage.unattributed).toBe(2);
    expect(out.rework.items).toEqual({});
  });

  it('X41 arbiter share is arbiter tokens over the other roles\' tokens', () => {
    const out = report([step({ role: 'arbiter', tokens: 50 }), step({ tokens: 150 }), step({ role: 'implementer', tokens: 50 })]);
    expect(out.arbiterShare).toEqual({
      arbiter: { sum: 50, median: 50, covered: 1, missing: 0 },
      agents: { sum: 200, median: 100, covered: 2, missing: 0 },
      ratio: 0.25,
    });
    expect(report([step({ role: 'arbiter', tokens: 0 }), step()]).arbiterShare.ratio).toBe(0);
  });

  it('X41 (M5) the ratio is null when a side is unknown or the agents sum is 0', () => {
    expect(report([step({ role: 'arbiter' })]).arbiterShare.ratio).toBeNull();
    expect(report([step()]).arbiterShare.ratio).toBeNull();
    expect(report([step({ role: 'arbiter' }), step({ tokens: 0 })]).arbiterShare.ratio).toBeNull();
  });
});

describe('X41: items, rework and first time through', () => {
  it('X41 a clean item is "yes"', () => {
    expect(report(yesItem()).firstTimeThrough).toEqual({ yes: 1, no: 0, unknown: 0, share: 1, items: { 1: 'yes' } });
  });

  it('X41 (M4) a missing fact makes it "unknown", never "no", and is left out of the share', () => {
    const without = {
      'no step 1': yesItem().filter((r) => r.data.step !== '1'),
      'no step 3': yesItem().filter((r) => r.data.step !== '3'),
      'no review': yesItem().filter((r) => r.kind !== 'gemini-review'),
      'unresolved review': yesItem().filter((r) => r.kind !== 'review-resolution'),
      'a second, unresolved review': [...yesItem(), review(6)],
      'no pr-metrics': yesItem().filter((r) => r.kind !== 'pr-metrics'),
      'disputes unknown': [...yesItem().filter((r) => r.kind !== 'pr-metrics'), metrics({ disputes: undefined })],
      'tests corrected unknown': [...yesItem().filter((r) => r.kind !== 'pr-metrics'), metrics({ tests_corrected_after_implementation_began: null })],
      'confirmed without fixed_in': [...yesItem().slice(0, 4), resolution([{ verdict: 'confirmed' }])],
      'missed with empty fixed_in': [...yesItem().slice(0, 4), resolution([{ verdict: 'missed', fixed_in: '' }])],
    };
    for (const [name, records] of Object.entries(without)) {
      const out = report(records).firstTimeThrough;
      expect(out.items, name).toEqual({ 1: 'unknown' });
      expect(out, name).toMatchObject({ yes: 0, no: 0, unknown: 1, share: null });
    }
  });

  it('X41 each single cause makes it "no", even when other facts are missing', () => {
    const causes = {
      'repeated run': [step(), step()],
      'dispute raised': [metrics({ disputes: { raised: 1, upheld: 0 } })],
      'test corrected': [metrics({ tests_corrected_after_implementation_began: 2 })],
      'confirmed and fixed (string)': [metrics(), review(), resolution([{ verdict: 'confirmed', fixed_in: 'abc' }])],
      'missed and fixed (number)': [metrics(), review(), resolution([{ verdict: 'missed', fixed_in: 1234567 }])],
    };
    for (const [name, records] of Object.entries(causes)) {
      expect(report(records).firstTimeThrough.items, name).toEqual({ 1: 'no' });
    }
  });

  it('X41 a fixed_in on another verdict, a superseded reply, another PR or an unreviewed run is not a cause', () => {
    const extra = {
      'other verdict': [resolution([{ verdict: 'duplicate', fixed_in: 'abc' }])],
      'superseded reply': [resolution([{ verdict: 'confirmed', fixed_in: 'abc' }], 5, 2), resolution([])],
      'review on another PR': [resolution(), review(6, 99), resolution([{ verdict: 'confirmed', fixed_in: 'abc' }], 6)],
      'resolution with no review': [resolution(), resolution([{ verdict: 'confirmed', fixed_in: 'abc' }], 8)],
    };
    for (const [name, records] of Object.entries(extra)) {
      expect(report([...yesItem().slice(0, 4), ...records]).firstTimeThrough.items, name).toEqual({ 1: 'yes' });
    }
  });

  it('X41 the item\'s PRs are those of all its pr-metrics, not only the latest', () => {
    const records = [...yesItem(), metrics({}, { url: 'u/2', number: 11, created_at: at(4) }), review(6, 11), resolution([{ verdict: 'confirmed', fixed_in: 'abc' }], 6)];
    expect(report(records).firstTimeThrough.items).toEqual({ 1: 'no' });
  });

  it('X41 repeated runs count reports beyond the first per (step, role); null with no step report', () => {
    const out = report([step(), step(), step(), step({ role: 'implementer' }), step({ step: '3' }), metrics({ issue: 2, disputes: { raised: 3, upheld: 1 } })]);
    expect(out.rework.items).toEqual({
      1: { repeatedRuns: 2, disputesRaised: null, disputesUpheld: null, testsCorrected: null },
      2: { repeatedRuns: null, disputesRaised: 3, disputesUpheld: 1, testsCorrected: 0 },
    });
    expect(out.rework.repeatedRuns).toEqual({ sum: 2, median: 2, covered: 1, missing: 1 });
    expect(out.rework.disputesRaised).toEqual({ sum: 3, median: 3, covered: 1, missing: 1 });
  });

  it('X41 (M3) the latest pr-metrics is the greatest created_at, whatever the file order', () => {
    const late = metrics({ disputes: { raised: 2, upheld: 2 } }, { url: 'u/l', number: 10, created_at: at(5) });
    const early = metrics({ disputes: { raised: 0, upheld: 0 } }, { url: 'u/e', number: 10, created_at: at(4) });
    for (const order of [[late, early], [early, late]]) {
      expect(report(order).rework.items['1'].disputesRaised).toBe(2);
    }
  });

  it('X41 pr-metrics with the same or no date: the later array position is the latest', () => {
    const mk = (raised, source) => metrics({ disputes: { raised, upheld: 0 } }, source);
    for (const source of [{ url: 'u', number: 10, created_at: at(1) }, { url: 'u', number: 10 }, null]) {
      expect(report([mk(1, source), mk(2, source)]).rework.items['1'].disputesRaised).toBe(2);
      expect(report([mk(2, source), mk(1, source)]).rework.items['1'].disputesRaised).toBe(1);
    }
  });
});

describe('X41: yield, coverage, violations and groups', () => {
  it('X41 defects come from the latest pr-metrics, by stage, with coverage over items', () => {
    const out = report([
      metrics({ defects_after_step0: [{ introduced: 'x', caught: 'y' }] }),
      metrics({ defects_after_step0: [{ introduced: 'step0', caught: 'step7' }, { introduced: 'step0', caught: 'step7' }, { caught: 'step5' }, {}], mutation_proofs: { applied: 5, killed: 4 } }),
      step({ issue: 2 }),
    ]);
    expect(out.yield.defects).toEqual({ total: 4, byStage: { step0: { step7: 2 }, unknown: { step5: 1, unknown: 1 } }, covered: 1, missing: 1 });
    expect(out.yield.mutationProofs).toEqual({
      applied: { sum: 5, median: 5, covered: 1, missing: 1 },
      killed: { sum: 4, median: 4, covered: 1, missing: 1 },
    });
  });

  it('X41 (M1) tokens per defect uses only items whose tokens are all known', () => {
    const two = [{ introduced: 'a', caught: 'b' }, { introduced: 'a', caught: 'b' }];
    const out = report([
      step({ tokens: 300 }), step({ role: 'arbiter', tokens: 100 }), metrics({ defects_after_step0: two }),
      step({ issue: 2, tokens: 900 }), step({ issue: 2, tokens: undefined }), metrics({ issue: 2, defects_after_step0: two }),
      metrics({ issue: 3, defects_after_step0: two }),
      step({ issue: 4, tokens: 7000 }),
    ]);
    expect(out.yield.tokensPerDefect).toEqual({ value: 200, tokens: 400, defects: 2, covered: 1, missing: 3 });
  });

  it('X41 (M5) tokens per defect is null with no defects or no covered item', () => {
    expect(report([step(), metrics()]).yield.tokensPerDefect).toEqual({ value: null, tokens: 100, defects: 0, covered: 1, missing: 0 });
    expect(report([metrics({ defects_after_step0: [{}] })]).yield.tokensPerDefect).toEqual({ value: null, tokens: 0, defects: 0, covered: 0, missing: 1 });
  });

  it('X41 coverage counts missing values over all step reports', () => {
    const out = report([
      step({ tokens: undefined, process: 'abc123' }),
      step({ issue: undefined, tool_uses: -1 }),
      step({ duration_ms: '5', process: 'a'.repeat(41) }),
      step({ process: 'ABCDEF0' }),
      metrics({ issue: undefined }),
    ]);
    expect(out.coverage).toEqual({
      stepReports: 4,
      unattributed: 2,
      missing: {
        tokens: { count: 1, share: 0.25 },
        tool_uses: { count: 1, share: 0.25 },
        duration_ms: { count: 1, share: 0.25 },
        process: { count: 2, share: 0.5 },
      },
    });
  });

  it('X41 (M5) with no step reports every coverage share is null', () => {
    const none = { count: 0, share: null };
    expect(report([metrics()]).coverage.missing).toEqual({ tokens: none, tool_uses: none, duration_ms: none, process: none });
  });

  it('X41 violations name the missing fields per kind and role, in input order', () => {
    const empty = { tokens: undefined, tool_uses: undefined, duration_ms: undefined, process: undefined, cache_read_tokens: undefined };
    const out = report([
      step({ ...empty, issue: 9 }, { url: 'u/a' }),
      step({ role: 'arbiter', ...empty }),
      step(),
      metrics({ issue: 0, disputes: {}, tests_corrected_after_implementation_began: -1, defects_after_step0: 3, process: 'nope' }, { url: 'u/c' }),
      step({ role: 'arbiter', tool_uses: undefined, duration_ms: undefined, cache_read_tokens: 0 }),
      metrics(),
    ]);
    expect(out.violations).toEqual([
      { url: 'u/a', kind: 'step-report', issue: 9, fields: ['tokens', 'tool_uses', 'duration_ms', 'process'] },
      { url: null, kind: 'step-report', issue: 1, fields: ['tokens', 'cache_read_tokens', 'process'] },
      { url: 'u/c', kind: 'pr-metrics', issue: null, fields: ['disputes.raised', 'tests_corrected_after_implementation_began', 'defects_after_step0', 'process'] },
    ]);
  });

  it('X41 groups are sorted by process then condition; outcomes follow the latest pr-metrics', () => {
    const out = report([
      step({ process: 'bbbbbbb', tokens: 10 }),
      step({ step: '3', role: 'implementer', process: 'aaaaaaa', condition: 'z', tokens: 20 }),
      metrics({ process: 'ccccccc', condition: 'b' }),
      step({ issue: 2, process: 'aaaaaaa', condition: 'a', tokens: 40 }),
      step({ issue: undefined, process: undefined, condition: undefined }),
    ]);
    expect(out.groups.map((g) => [g.process, g.condition])).toEqual([
      ['aaaaaaa', 'a'], ['aaaaaaa', 'z'], ['bbbbbbb', 'baseline'], ['ccccccc', 'b'], ['unknown', 'unknown'],
    ]);
    const [aa, az, bb, cc, unknown] = out.groups;
    // cost and coverage follow the step report's own pair
    expect(bb.cost.byIssue['1'].tokens.sum).toBe(10);
    expect(az.cost.byIssue['1'].tokens.sum).toBe(20);
    expect(cc.cost.byIssue).toEqual({});
    expect(cc.coverage.stepReports).toBe(0);
    // rework, firstTimeThrough and yield follow the item's latest pr-metrics, with all its records
    expect(Object.keys(cc.rework.items)).toEqual(['1']);
    expect(cc.yield.tokensPerDefect.tokens).toBe(30);
    expect(bb.rework.items).toEqual({});
    expect(bb.rework.repeatedRuns).toEqual(NONE);
    expect(aa.rework.items).toEqual({});
    // an item with no pr-metrics is unknown/unknown
    expect(Object.keys(unknown.firstTimeThrough.items)).toEqual(['2']);
    expect(unknown.coverage.unattributed).toBe(1);
  });

  it('X41 summary is summarize(records)', () => {
    const records = yesItem();
    expect(report(records).summary).toEqual(summarize(records));
  });
});

describe('X41: boundaries of process, matching and the yes conditions', () => {
  it('X41 a process that is not written as hex digits is "unknown", even if it prints as them', () => {
    expect(report([step({ process: [SHA] })]).coverage.missing.process).toEqual({ count: 1, share: 1 });
  });

  it('X41 (M4) step reports under other names do not stand in for steps "1" and "3"', () => {
    const records = [step({ step: '2' }), step({ step: '4', role: 'implementer' }), metrics(), review(), resolution()];
    expect(report(records).firstTimeThrough.items).toEqual({ 1: 'unknown' });
  });

  it('X41 a review without a source.number belongs to no PR, even for pr-metrics without one', () => {
    const numberless = metrics({}, { url: 'u/pr', created_at: at(1) });
    const orphan = { ...review(), source: { url: 'u/review', created_at: at(2) } };
    const records = [step(), step({ step: '3', role: 'implementer' }), numberless, orphan, resolution()];
    expect(report(records).firstTimeThrough.items).toEqual({ 1: 'unknown' });
  });

  it('X41 a review with no source at all belongs to no PR', () => {
    const { source: _source, ...sourceless } = review(6);
    expect(report([...yesItem(), sourceless]).firstTimeThrough.items).toEqual({ 1: 'yes' });
  });

  it('X41 a run whose run_attempt is not a number on one side is matched as summarize does: by position', () => {
    const items = (first, second) => report([
      step(), step({ step: '3', role: 'implementer' }), metrics(), first, second, resolution(),
    ]).firstTimeThrough.items;
    const on = (number, attempt) => ({ ...review(5, number), data: { run_id: 5, run_attempt: attempt, model: 'g' } });
    expect(items(on(99, undefined), on(10, 1))).toEqual({ 1: 'yes' });
    expect(items(on(99, 1), on(10, undefined))).toEqual({ 1: 'yes' });
  });

  it('X41 only a review-resolution record resolves a run', () => {
    const lookalike = step(
      { step: '5', review_run_id: '5', findings: [{ verdict: 'confirmed', fixed_in: 'abc' }] },
      { url: 'u/like', number: 10, created_at: at(9) },
    );
    expect(report([...yesItem(), lookalike]).firstTimeThrough.items).toEqual({ 1: 'yes' });
  });
});
