// Process-metadata blocks: extraction from posted markdown and summary counts.
// Contract: issue #1275 (step-0 contract and step-0b rulings C1-C11).
import YAML from 'yaml';

const TAG_RE = /<(\/?)details(?:\s[^>]*)?>/gi;
const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

/** Applies the `<details>` openings and closings on one line, in line order; depth never goes below 0. */
function applyDetailsTags(line, depth) {
  TAG_RE.lastIndex = 0;
  let m;
  while ((m = TAG_RE.exec(line)) !== null) {
    depth = m[1] ? Math.max(0, depth - 1) : depth + 1;
  }
  return depth;
}

function recordsFrom(value) {
  const isKind = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && typeof v.kind === 'string';
  const toRecord = (data) => ({ kind: data.kind, schema: 'schema' in data ? data.schema : null, data });
  if (Array.isArray(value)) return value.filter(isKind).map(toRecord);
  return isKind(value) ? [toRecord(value)] : [];
}

function parseCandidate(raw) {
  let value;
  try {
    value = YAML.parse(raw, { logLevel: 'error' });
  } catch (e) {
    return [{ error: e instanceof Error ? e.message : String(e), raw }];
  }
  return recordsFrom(value);
}

/**
 * @param {string} markdown
 * @returns {Array<{kind: string, schema: unknown, data: object} | {error: string, raw: string}>}
 */
export function extractBlocks(markdown) {
  const lines = String(markdown).replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
  const out = [];
  let depth = 0;
  /** @type {null | {char: string, len: number, candidate: boolean, body: string[]}} */
  let fence = null;

  for (const line of lines) {
    if (fence) {
      const close = /^ {0,3}(`+|~+)[ \t]*$/.exec(line);
      if (close && close[1][0] === fence.char && close[1].length >= fence.len) {
        if (fence.candidate) out.push(...parseCandidate(fence.body.join('\n')));
        fence = null;
      } else if (fence.candidate) {
        fence.body.push(line);
      }
      continue;
    }
    const open = FENCE_OPEN_RE.exec(line);
    if (open && !(open[1][0] === '`' && open[2].includes('`'))) {
      const char = open[1][0];
      fence = {
        char,
        len: open[1].length,
        candidate: char === '`' && depth > 0 && open[2].trim() === 'yaml',
        body: [],
      };
      continue;
    }
    depth = applyDetailsTags(line, depth);
  }
  if (fence && fence.candidate) {
    out.push({ error: 'fence not closed before end of input', raw: fence.body.join('\n') });
  }
  return out;
}

/* ------------------------------------------------------------------ summarize */

const REFUTED = new Set(['false-positive', 'not-applicable']);
const FIELDS = [
  ['listed', 'step0b', 'misreadings_listed'],
  ['caught', 'step0b', 'misreadings_caught'],
  ['probed', 'review_misreadings', 'probed'],
  ['caughtByContractTest', 'review_misreadings', 'caught_by_contract_test'],
];

function createdAt(record) {
  const t = Date.parse(record?.source?.created_at);
  return Number.isNaN(t) ? undefined : t;
}

/** True when `b` should replace `a`: later created_at, then later array position. */
function laterWins(a, b) {
  const ta = createdAt(a.r);
  const tb = createdAt(b.r);
  if (ta !== undefined && tb !== undefined && ta !== tb) return tb > ta;
  return b.i > a.i;
}

/**
 * @param {Array<object>} records
 * @returns {object}
 */
export function summarize(records) {
  const indexed = records.map((r, i) => ({ r, i }));
  const ofKind = (k) => indexed.filter(({ r }) => r && r.kind === k);

  const reviews = new Map();
  for (const x of ofKind('gemini-review')) {
    const id = String(x.r.data?.run_id);
    const cur = reviews.get(id);
    if (!cur) {
      reviews.set(id, x);
      continue;
    }
    const a = cur.r.data?.run_attempt;
    const b = x.r.data?.run_attempt;
    if (b !== a && typeof a === 'number' && typeof b === 'number') {
      if (b > a) reviews.set(id, x);
    } else if (laterWins(cur, x)) reviews.set(id, x);
  }

  const chains = new Map();
  for (const x of ofKind('review-resolution')) {
    const id = String(x.r.data?.review_run_id);
    const cur = chains.get(id);
    if (!cur || laterWins(cur, x)) chains.set(id, x);
  }

  const byModel = {};
  const unjoined = {};
  let refuted = 0;
  let overturned = 0;
  for (const [id, win] of chains) {
    const review = reviews.get(id);
    let bucket;
    if (review) {
      const model = review.r.data?.model ?? 'unknown-model';
      bucket = byModel[model] ?? (byModel[model] = {});
    } else {
      bucket = unjoined;
    }
    const findings = Array.isArray(win.r.data?.findings) ? win.r.data.findings : [];
    for (const f of findings) {
      const verdict = String(f?.verdict);
      bucket[verdict] = (bucket[verdict] ?? 0) + 1;
      if (REFUTED.has(verdict)) {
        refuted++;
        if (f.overturned === true) overturned++;
      }
    }
  }
  let unresolved = 0;
  for (const id of reviews.keys()) if (!chains.has(id)) unresolved++;

  const misreadings = {
    listed: 0,
    caught: 0,
    probed: 0,
    caughtByContractTest: 0,
    missing: { listed: 0, caught: 0, probed: 0, caughtByContractTest: 0 },
  };
  for (const { r } of ofKind('pr-metrics')) {
    for (const [name, a, b] of FIELDS) {
      const v = r.data?.[a]?.[b];
      if (typeof v === 'number' && Number.isInteger(v) && v >= 0) misreadings[name] += v;
      else misreadings.missing[name]++;
    }
  }

  const parseErrors = records.filter((r) => r && typeof r.error === 'string').length;

  return {
    reviewAccuracy: { byModel, unjoined, unresolved },
    overturn: { refuted, overturned },
    misreadings,
    parseErrors,
  };
}
