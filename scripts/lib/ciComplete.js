// Pure logic for scripts/ci-complete.js (issue #1173): decide whether every
// required status check of a PR has finished. No I/O, no hard-coded check names.

const PASS_BUCKETS = new Set(['pass', 'skipping']);
const FAIL_BUCKETS = new Set(['fail', 'cancel']);

/**
 * @param {{name: string, bucket: string, state?: string}[]} checks `gh pr checks --json name,bucket,state` output
 * @param {string[]} requiredNames required status contexts
 */
export function summarizeChecks(checks, requiredNames) {
  if (!Array.isArray(requiredNames) || requiredNames.length === 0) {
    throw new Error('summarizeChecks: the required check list is empty; refusing to report a pass');
  }
  const required = [...new Set(requiredNames)];
  const pending = [];
  const failed = [];
  const passed = [];
  const missing = [];
  for (const name of required) {
    const reports = checks.filter((c) => c.name === name);
    if (reports.length === 0) {
      missing.push(name);
      continue;
    }
    if (reports.some((r) => !PASS_BUCKETS.has(r.bucket) && !FAIL_BUCKETS.has(r.bucket))) {
      pending.push(name);
    } else if (reports.some((r) => FAIL_BUCKETS.has(r.bucket))) {
      failed.push(name);
    } else {
      passed.push(name);
    }
  }
  let status;
  if (pending.length > 0 || missing.length > 0) status = 'pending';
  else if (failed.length > 0) status = 'fail';
  else status = 'pass';
  return { status, pending, failed, passed, missing };
}

/**
 * Poll until every required check has finished or the timeout elapses.
 * Returns { status, timedOut, summary }. Reader errors propagate.
 */
export async function waitForChecks({
  readRequired,
  readChecks,
  sleep,
  now,
  intervalMs,
  timeoutMs,
  onChange,
}) {
  const required = await readRequired();
  if (!Array.isArray(required) || required.length === 0) {
    throw new Error('The required check list is empty; refusing to wait on nothing');
  }
  const start = now();
  let lastKey = null;
  for (;;) {
    const summary = summarizeChecks(await readChecks(), required);
    const key = JSON.stringify(summary);
    if (key !== lastKey) {
      lastKey = key;
      if (onChange) onChange(summary);
    }
    if (summary.status !== 'pending') return { status: summary.status, timedOut: false, summary };
    if (now() - start + intervalMs > timeoutMs) {
      return { status: 'pending', timedOut: true, summary };
    }
    await sleep(intervalMs);
  }
}
