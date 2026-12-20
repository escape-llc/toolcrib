// The process-metadata report: cost, rework, yield and coverage over collected records.
// Contract: issue #1324 (contract v2); design/DD-0003-process-metadata.md.
// A missing value is never zero, and every total states its coverage.
import { summarize } from './metadataBlocks.js';

const UNKNOWN = 'unknown';
const COUNT_FIELDS = ['tokens', 'cache_read_tokens', 'tool_uses', 'duration_ms'];
const PROCESS_RE = /^[0-9a-f]{7,40}$/i;

/* ------------------------------------------------------------------ values */

/** A count is known only if it is a non-negative integer number; anything else is null. */
const count = (v) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);
const named = (v) => (typeof v === 'string' && v !== '' ? v : UNKNOWN);
const processOf = (r) => {
  const p = r?.data?.process;
  return typeof p === 'string' && PROCESS_RE.test(p) ? p : UNKNOWN;
};
const issueOf = (r) => {
  if (r.kind !== 'step-report' && r.kind !== 'pr-metrics') return null;
  const issue = r.data?.issue;
  return Number.isInteger(issue) && issue > 0 ? issue : null;
};
const sumOf = (xs) => xs.reduce((a, b) => a + b, 0);

/** `{sum, median, covered, missing}` over a stated population of raw values. */
function total(values) {
  const got = values.map(count).filter((v) => v !== null).sort((a, b) => a - b);
  const n = got.length;
  return {
    sum: n ? sumOf(got) : null,
    median: n ? (got[Math.floor((n - 1) / 2)] + got[Math.ceil((n - 1) / 2)]) / 2 : null,
    covered: n,
    missing: values.length - n,
  };
}

function groupBy(list, key) {
  const out = new Map();
  for (const x of list) {
    const k = key(x);
    const bucket = out.get(k);
    if (bucket) bucket.push(x);
    else out.set(k, [x]);
  }
  return out;
}

/* ------------------------------------------------------------------ matching */

/** True when `b`, later in the array than `a`, replaces it: later created_at; ties or no date, position. */
function replaces(a, b) {
  const ta = Date.parse(a.source?.created_at);
  const tb = Date.parse(b.source?.created_at);
  return !(tb < ta); // false against NaN, so an undated record falls back to position
}

/** Reviews paired with their winning resolution, matched as `summarize` does. */
function reviewsOf(records) {
  const reviews = new Map();
  const winners = new Map();
  for (const r of records) {
    if (r.kind === 'gemini-review') {
      const id = String(r.data?.run_id);
      const cur = reviews.get(id);
      if (!cur) {
        reviews.set(id, r);
        continue;
      }
      const a = cur.data?.run_attempt;
      const b = r.data?.run_attempt;
      if (b !== a && typeof a === 'number' && typeof b === 'number') {
        if (b > a) reviews.set(id, r);
      } else if (replaces(cur, r)) reviews.set(id, r);
    } else if (r.kind === 'review-resolution') {
      const id = String(r.data?.review_run_id);
      const cur = winners.get(id);
      if (!cur || replaces(cur, r)) winners.set(id, r);
    }
  }
  return [...reviews].map(([id, review]) => ({ review, resolution: winners.get(id) }));
}

/** Every item with its step reports, its pr-metrics and the latest of those. */
function itemsOf(records) {
  const items = new Map();
  for (const r of records) {
    const issue = issueOf(r);
    if (issue === null) continue;
    let item = items.get(issue);
    if (!item) {
      item = { steps: [], metrics: [], latest: null };
      items.set(issue, item);
    }
    if (r.kind === 'step-report') item.steps.push(r);
    else {
      item.metrics.push(r);
      if (item.latest === null || replaces(item.latest, r)) item.latest = r;
    }
  }
  return items;
}

/* ------------------------------------------------------------------ sections */

function costOf(steps) {
  const by = (key) => Object.fromEntries([...groupBy(steps, key)].map(([k, rs]) => [k, {
    reports: rs.length,
    ...Object.fromEntries(COUNT_FIELDS.map((f) => [f, total(rs.map((r) => r.data?.[f]))])),
  }]));
  return {
    byIssue: by((r) => String(issueOf(r) ?? UNKNOWN)),
    byStep: by((r) => named(r.data?.step)),
    byRole: by((r) => named(r.data?.role)),
    byModel: by((r) => named(r.data?.model)),
  };
}

function arbiterShareOf(steps) {
  const tokensOf = (rs) => total(rs.map((r) => r.data?.tokens));
  const arbiter = tokensOf(steps.filter((r) => r.data?.role === 'arbiter'));
  const agents = tokensOf(steps.filter((r) => r.data?.role !== 'arbiter'));
  const ratio = arbiter.sum === null || agents.sum === null || agents.sum === 0 ? null : arbiter.sum / agents.sum;
  return { arbiter, agents, ratio };
}

function reworkFacts(item) {
  const runs = new Set(item.steps.map((r) => JSON.stringify([named(r.data?.step), named(r.data?.role)])));
  const d = item.latest?.data;
  return {
    repeatedRuns: item.steps.length ? item.steps.length - runs.size : null,
    disputesRaised: count(d?.disputes?.raised),
    disputesUpheld: count(d?.disputes?.upheld),
    testsCorrected: count(d?.tests_corrected_after_implementation_began),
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

const isDefect = (f) => f?.verdict === 'confirmed' || f?.verdict === 'missed';
const isFixed = (f) => typeof f.fixed_in === 'number' || (typeof f.fixed_in === 'string' && f.fixed_in !== '');

/** 'yes', 'no' or 'unknown': one known cause decides 'no'; 'yes' needs every fact. */
function verdictOf(item, reviews) {
  const facts = reworkFacts(item);
  const prs = new Set(item.metrics.map((r) => r.source?.number).filter((n) => n !== undefined));
  const mine = reviews.filter(({ review }) => prs.has(review.source?.number));
  const findings = mine
    .flatMap(({ resolution }) => (Array.isArray(resolution?.data?.findings) ? resolution.data.findings : []))
    .filter(isDefect);
  if (facts.repeatedRuns > 0 || facts.disputesRaised > 0 || facts.testsCorrected > 0 || findings.some(isFixed)) return 'no';
  const hasStep = (step) => item.steps.some((r) => r.data?.step === step);
  const clean = hasStep('1')
    && hasStep('3')
    && facts.disputesRaised === 0
    && facts.testsCorrected === 0
    && mine.length > 0
    && mine.every(({ resolution }) => resolution !== undefined)
    && findings.every(isFixed);
  return clean ? 'yes' : UNKNOWN;
}

function firstTimeThroughOf(items, reviews) {
  const rows = [...items].map(([issue, item]) => [String(issue), verdictOf(item, reviews)]);
  const number = (v) => rows.filter(([, x]) => x === v).length;
  const yes = number('yes');
  const no = number('no');
  return {
    yes,
    no,
    unknown: number(UNKNOWN),
    share: yes + no ? yes / (yes + no) : null,
    items: Object.fromEntries(rows),
  };
}

function yieldOf(items) {
  const all = [...items.values()];
  const defectsOf = (item) => {
    const list = item.latest?.data?.defects_after_step0;
    return Array.isArray(list) ? list : null;
  };
  const listed = all.filter((item) => defectsOf(item) !== null);
  const entries = listed.flatMap(defectsOf);
  const byStage = Object.fromEntries(
    [...groupBy(entries, (d) => String(d?.introduced ?? UNKNOWN))].map(([introduced, ds]) => [
      introduced,
      Object.fromEntries([...groupBy(ds, (d) => String(d?.caught ?? UNKNOWN))].map(([caught, cs]) => [caught, cs.length])),
    ]),
  );
  // only items whose step tokens are all known are priced, so a partial cost never looks cheap
  const priced = listed.filter((item) => item.steps.length > 0 && item.steps.every((r) => count(r.data?.tokens) !== null));
  const tokens = sumOf(priced.flatMap((item) => item.steps.map((r) => r.data.tokens)));
  const defects = sumOf(priced.map((item) => defectsOf(item).length));
  return {
    defects: { total: entries.length, byStage, covered: listed.length, missing: all.length - listed.length },
    tokensPerDefect: {
      value: priced.length && defects ? tokens / defects : null,
      tokens,
      defects,
      covered: priced.length,
      missing: all.length - priced.length,
    },
    mutationProofs: {
      applied: total(all.map((item) => item.latest?.data?.mutation_proofs?.applied)),
      killed: total(all.map((item) => item.latest?.data?.mutation_proofs?.killed)),
    },
  };
}

function coverageOf(steps, unattributed) {
  const lacking = (isMissing) => {
    const n = steps.filter(isMissing).length;
    return { count: n, share: steps.length ? n / steps.length : null };
  };
  return {
    stepReports: steps.length,
    unattributed,
    missing: {
      tokens: lacking((r) => count(r.data?.tokens) === null),
      tool_uses: lacking((r) => count(r.data?.tool_uses) === null),
      duration_ms: lacking((r) => count(r.data?.duration_ms) === null),
      process: lacking((r) => processOf(r) === UNKNOWN),
    },
  };
}

/** The required fields a record lacks, in the order the report names them. */
function missingFields(r) {
  const data = r.data;
  const known = (name) => [name, count(data?.[name]) !== null];
  const processKnown = ['process', processOf(r) !== UNKNOWN];
  let checks = [];
  if (r.kind === 'step-report') {
    const usage = data?.role === 'arbiter' ? ['cache_read_tokens'] : ['tool_uses', 'duration_ms'];
    checks = [known('tokens'), ...usage.map(known), processKnown];
  } else if (r.kind === 'pr-metrics') {
    checks = [
      ['disputes.raised', count(data?.disputes?.raised) !== null],
      known('tests_corrected_after_implementation_began'),
      ['defects_after_step0', Array.isArray(data?.defects_after_step0)],
      processKnown,
    ];
  }
  return checks.filter(([, ok]) => !ok).map(([name]) => name);
}

function violationsOf(records) {
  return records.flatMap((r) => {
    const fields = missingFields(r);
    return fields.length ? [{ url: r.source?.url ?? null, kind: r.kind, issue: issueOf(r), fields }] : [];
  });
}

/* ------------------------------------------------------------------ report */

const pairOf = (r) => (r
  ? JSON.stringify([processOf(r), named(r.data?.condition)])
  : JSON.stringify([UNKNOWN, UNKNOWN]));
const byString = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const unattributedIn = (records) => records.filter(
  (r) => (r.kind === 'step-report' || r.kind === 'pr-metrics') && issueOf(r) === null,
).length;

/** Cost sections follow each step report's (process, condition); outcomes follow the item's latest pr-metrics. */
function groupsOf(steps, items, reviews) {
  const stepsBy = groupBy(steps, pairOf);
  const itemsBy = groupBy([...items], ([, item]) => pairOf(item.latest));
  return [...new Set([...stepsBy.keys(), ...itemsBy.keys()])]
    .map((pair) => {
      const [process, condition] = JSON.parse(pair);
      const mySteps = stepsBy.get(pair) ?? [];
      const myItems = new Map(itemsBy.get(pair) ?? []);
      return {
        process,
        condition,
        cost: costOf(mySteps),
        arbiterShare: arbiterShareOf(mySteps),
        rework: reworkOf(myItems),
        firstTimeThrough: firstTimeThroughOf(myItems, reviews),
        yield: yieldOf(myItems),
        coverage: coverageOf(mySteps, unattributedIn(mySteps)),
      };
    })
    .sort((a, b) => byString(a.process, b.process) || byString(a.condition, b.condition));
}

/**
 * @param {Array<object>} records collected records; not mutated
 * @returns {object}
 */
export function report(records) {
  const steps = records.filter((r) => r.kind === 'step-report');
  const items = itemsOf(records);
  const reviews = reviewsOf(records);
  return {
    summary: summarize(records),
    cost: costOf(steps),
    arbiterShare: arbiterShareOf(steps),
    rework: reworkOf(items),
    firstTimeThrough: firstTimeThroughOf(items, reviews),
    yield: yieldOf(items),
    coverage: coverageOf(steps, unattributedIn(records)),
    violations: violationsOf(records),
    groups: groupsOf(steps, items, reviews),
  };
}
