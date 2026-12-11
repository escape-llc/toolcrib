// Checks design/ docs and contributing/KITS.md: reference schemes, section and document
// numbering, temporal wording, dates (issue #1258). The logic lives in
// scripts/lib/designRefs.js.
//
// With --online, every issue:/pr: reference is also checked against GitHub
// through `gh api` (needs `gh` authenticated, or GH_TOKEN set).
//
// Run: node scripts/check-design-refs.js [--online]   (npm run lint-design-refs)

import { execFile, execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDesignDocs } from './lib/designRefs.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'escape-llc/toolcrib';
const MAX_CONCURRENT = 4;

const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 })
  .toString('utf8')
  .split('\0')
  .filter(Boolean);

function ghApi(endpoint) {
  return new Promise((resolve, reject) => {
    execFile('gh', ['api', endpoint], { cwd: ROOT, maxBuffer: 8 * 1024 * 1024, shell: process.platform === 'win32' }, (err, stdout, stderr) => {
      if (!err) return resolve({ status: 200, body: stdout });
      if (/HTTP 404|Not Found/i.test(String(stderr))) return resolve({ status: 404, body: '' });
      reject(new Error(`gh api ${endpoint} failed: ${String(stderr).trim() || err.message}`));
    });
  });
}

let active = 0;
const waiting = [];
async function limited(fn) {
  if (active >= MAX_CONCURRENT) await new Promise((r) => waiting.push(r));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

async function github(kind, number) {
  return limited(async () => {
    if (kind === 'issue') {
      const res = await ghApi(`repos/${REPO}/issues/${number}`);
      return res.status === 200 && !('pull_request' in JSON.parse(res.body));
    }
    if (kind === 'pr') return (await ghApi(`repos/${REPO}/pulls/${number}`)).status === 200;
    if (kind === 'comment') return (await ghApi(`repos/${REPO}/issues/comments/${number}`)).status === 200;
    throw new Error(`unknown kind ${kind}`);
  });
}

const online = process.argv.includes('--online');
const errors = await checkDesignDocs({ root: ROOT, files, github: online ? github : undefined });

if (errors.length > 0) {
  for (const e of errors) console.error(`${e.file}:${e.line} ${e.rule} ${e.message}`);
  process.exit(1);
}
console.log(`check-design-refs: ok${online ? ' (online)' : ''}`);
