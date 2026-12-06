// Waits until every REQUIRED status check of a PR has finished (issue #1173).
//
// Usage: npm run ci-complete -- <PR> --timeout <seconds> [--interval <seconds>]
// Exit codes: 0 all required checks passed, 1 a required check failed,
// 2 error or timeout (including an unreadable required-check list).
//
// The required names come from the default branch's protection rules at run
// time, so a newly required check is picked up with no edit here.

import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { waitForChecks } from './lib/ciComplete.js';

const DEFAULT_INTERVAL_SECONDS = 30;

export function parseArgs(args) {
  let pr;
  let timeout;
  let interval = DEFAULT_INTERVAL_SECONDS;
  const num = (flag, v) => {
    if (v === undefined || v.trim() === '' || !Number.isFinite(Number(v)) || Number(v) <= 0) {
      throw new Error(`--${flag} needs a positive number of seconds (got ${v === undefined ? 'nothing' : `"${v}"`})`);
    }
    return Number(v);
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--timeout') timeout = num('timeout', args[++i]);
    else if (a === '--interval') interval = num('interval', args[++i]);
    else if (a.startsWith('--')) throw new Error(`Unknown option ${a}`);
    else if (pr === undefined) {
      if (!/^\d+$/.test(a)) throw new Error(`The PR number must be numeric (got "${a}")`);
      pr = Number(a);
    } else throw new Error(`Unexpected argument "${a}"`);
  }
  if (pr === undefined) throw new Error('Missing the PR number. Usage: ci-complete <PR> --timeout <seconds>');
  if (timeout === undefined) throw new Error('--timeout <seconds> is required (no default)');
  return { pr, intervalSeconds: interval, timeoutSeconds: timeout };
}

// gh exits non-zero (8) while checks are pending, so stdout is read whatever the code.
function gh(args) {
  return new Promise((resolve) => {
    execFile('gh', args, { maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ stdout: stdout ?? '', stderr: stderr ?? '', error });
    });
  });
}

async function ghJson(args) {
  const { stdout, stderr, error } = await gh(args);
  if (!stdout.trim()) {
    throw new Error(`gh ${args.join(' ')} produced no output${error ? `: ${stderr.trim() || error.message}` : ''}`);
  }
  try {
    return JSON.parse(stdout);
  } catch {
    throw new Error(`gh ${args.join(' ')} returned unparseable output: ${stdout.slice(0, 200)}`);
  }
}

async function readRequired() {
  let repo;
  try {
    repo = await ghJson(['repo', 'view', '--json', 'nameWithOwner,defaultBranchRef']);
  } catch (e) {
    throw new Error(`Could not read the required checks (repo lookup failed): ${e.message}`);
  }
  const branch = repo.defaultBranchRef?.name;
  if (!repo.nameWithOwner || !branch) {
    throw new Error('Could not read the required checks: repo or default branch not found');
  }
  let prot;
  try {
    prot = await ghJson(['api', `repos/${repo.nameWithOwner}/branches/${branch}/protection/required_status_checks`]);
  } catch (e) {
    throw new Error(`Could not read the required checks from branch protection of ${branch}: ${e.message}`);
  }
  const names = new Set([...(prot.contexts ?? []), ...(prot.checks ?? []).map((c) => c.context)]);
  if (names.size === 0) throw new Error(`Branch protection of ${branch} lists no required checks`);
  return [...names];
}

function readChecksFor(pr) {
  return async () => {
    const { stdout, stderr, error } = await gh(['pr', 'checks', String(pr), '--json', 'name,bucket,state']);
    if (!stdout.trim()) {
      // No checks reported yet is normal right after a push; anything else is an error.
      if (/no checks reported/i.test(stderr)) return [];
      throw new Error(`gh pr checks ${pr} produced no output: ${stderr.trim() || error?.message || 'unknown'}`);
    }
    try {
      return JSON.parse(stdout);
    } catch {
      throw new Error(`gh pr checks ${pr} returned unparseable output`);
    }
  };
}

function describe(s) {
  return `${s.status}: ${s.passed.length} passed, ${s.pending.length} pending, ${s.failed.length} failed, ${s.missing.length} missing` +
    (s.pending.length ? ` [pending: ${s.pending.join(', ')}]` : '') +
    (s.missing.length ? ` [missing: ${s.missing.join(', ')}]` : '') +
    (s.failed.length ? ` [failed: ${s.failed.join(', ')}]` : '');
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`ci-complete: ${e.message}`);
    process.exit(2);
  }
  let required = [];
  try {
    const result = await waitForChecks({
      readRequired: async () => (required = await readRequired()),
      readChecks: readChecksFor(opts.pr),
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      now: () => Date.now(),
      intervalMs: opts.intervalSeconds * 1000,
      timeoutMs: opts.timeoutSeconds * 1000,
      onChange: (s) => console.log(describe(s)),
    });
    const s = result.summary;
    const bucketOf = (n) => (s.passed.includes(n) ? 'pass' : s.failed.includes(n) ? 'fail' : s.pending.includes(n) ? 'pending' : 'missing');
    const width = Math.max(...required.map((n) => n.length));
    console.log('');
    for (const n of required) console.log(`${n.padEnd(width)}  ${bucketOf(n)}`);
    if (result.timedOut) {
      console.error(`ci-complete: timed out after ${opts.timeoutSeconds}s with checks still pending`);
      process.exit(2);
    }
    if (result.status === 'fail') {
      console.error(`ci-complete: required check(s) failed: ${s.failed.join(', ')}`);
      process.exit(1);
    }
    process.exit(0);
  } catch (e) {
    console.error(`ci-complete: ${e.message}`);
    process.exit(2);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
