#!/usr/bin/env node
// Collects process-metadata blocks (issue #1275) from GitHub into the private local cache.
//
// Read-only against GitHub (`gh api`). Sources: issue and PR bodies, issue and PR
// conversation comments, and Discussions in the "AI Session Summaries" category
// (bodies and top-level comments). Every yaml block found inside a <details> element
// (see scripts/lib/metadataBlocks.js) becomes one JSONL line `{ source, ...record }`
// in the file given by --out. The summarize() result is printed to stdout.
//
// Usage:
//   node scripts/collect-metadata.js --repo <owner/name> --out <file.jsonl> [--since <ISO date>]

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { extractBlocks, summarize } from './lib/metadataBlocks.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const DISCUSSIONS_QUERY = resolve(HERE, 'lib', 'collectDiscussions.graphql');
const DISCUSSION_COMMENTS_QUERY = resolve(HERE, 'lib', 'collectDiscussionComments.graphql');
const CATEGORY = 'AI Session Summaries';

export const USAGE = `Usage: node scripts/collect-metadata.js --repo <owner/name> --out <file.jsonl> [--since <ISO date>]

  --repo   repository to read, as owner/name (required)
  --out    JSONL file to write, in the private local cache (required, no default)
  --since  keep only items created at or after this ISO date (optional)
`;

/**
 * Pure argument parser. Returns `{ ok: true, repo, out, since }` or `{ ok: false, message }`.
 * @param {string[]} argv
 */
export function parseCliArgs(argv) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        repo: { type: 'string' },
        out: { type: 'string' },
        since: { type: 'string' },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
  if (!values.repo) return { ok: false, message: 'missing --repo' };
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(values.repo)) return { ok: false, message: `invalid --repo: ${values.repo}` };
  if (!values.out) return { ok: false, message: 'missing --out' };
  let since = null;
  if (values.since !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}([T ][0-9:.]+(Z|[+-]\d{2}:?\d{2})?)?$/.test(values.since) || Number.isNaN(Date.parse(values.since))) {
      return { ok: false, message: `invalid --since: ${values.since}` };
    }
    since = Date.parse(values.since);
  }
  return { ok: true, repo: values.repo, out: values.out, since };
}

function gh(args) {
  const r = spawnSync('gh', args, { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
  if (r.error) throw new Error(`gh failed to start: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`gh ${args.slice(0, 2).join(' ')} exited ${r.status}: ${r.stderr.trim()}`);
  return r.stdout;
}

/** Paginated REST list; `--slurp` wraps the pages in one array. */
function restList(endpoint) {
  const pages = JSON.parse(gh(['api', '--paginate', '--slurp', endpoint]));
  return pages.flat();
}

function graphql(queryFile, vars) {
  const args = ['api', 'graphql', '-F', `query=@${queryFile}`];
  for (const [k, v] of Object.entries(vars)) {
    if (v !== null && v !== undefined) args.push('-F', `${k}=${v}`);
  }
  const res = JSON.parse(gh(args));
  if (res.errors) throw new Error(`graphql errors: ${JSON.stringify(res.errors)}`);
  return res.data;
}

function collectDiscussions(owner, name, items) {
  let cursor = null;
  for (;;) {
    const data = graphql(DISCUSSIONS_QUERY, { owner, name, cursor });
    const page = data.repository.discussions;
    for (const d of page.nodes) {
      if (d.category?.name !== CATEGORY) continue;
      items.push({ type: 'discussion', number: d.number, url: d.url, author: d.author?.login ?? null, created_at: d.createdAt, body: d.body });
      let comments = d.comments;
      const push = (c) => items.push({ type: 'discussion-comment', number: d.number, url: c.url, author: c.author?.login ?? null, created_at: c.createdAt, body: c.body });
      comments.nodes.forEach(push);
      while (comments.pageInfo.hasNextPage) {
        comments = graphql(DISCUSSION_COMMENTS_QUERY, { id: d.id, cursor: comments.pageInfo.endCursor }).node.comments;
        comments.nodes.forEach(push);
      }
    }
    if (!page.pageInfo.hasNextPage) break;
    cursor = page.pageInfo.endCursor;
  }
}

function collect(repo) {
  const [owner, name] = repo.split('/');
  const items = [];
  const prNumbers = new Set();

  const issues = restList(`repos/${repo}/issues?state=all&per_page=100`);
  for (const i of issues) {
    const isPr = Boolean(i.pull_request);
    if (isPr) prNumbers.add(i.number);
    items.push({ type: isPr ? 'pr' : 'issue', number: i.number, url: i.html_url, author: i.user?.login ?? null, created_at: i.created_at, body: i.body });
  }
  console.error(`issues and PRs: ${issues.length}`);

  const comments = restList(`repos/${repo}/issues/comments?per_page=100`);
  for (const c of comments) {
    const number = Number(String(c.issue_url).split('/').pop());
    items.push({ type: prNumbers.has(number) ? 'pr-comment' : 'issue-comment', number, url: c.html_url, author: c.user?.login ?? null, created_at: c.created_at, body: c.body });
  }
  console.error(`issue and PR comments: ${comments.length}`);

  const before = items.length;
  collectDiscussions(owner, name, items);
  console.error(`discussion items: ${items.length - before}`);
  return items;
}

function main(argv) {
  const args = parseCliArgs(argv);
  if (!args.ok) {
    process.stderr.write(`${args.message}\n${USAGE}`);
    return 2;
  }
  let items;
  try {
    items = collect(args.repo);
  } catch (e) {
    process.stderr.write(`collect failed: ${e instanceof Error ? e.message : String(e)}\n`);
    return 1;
  }

  const records = [];
  for (const item of items) {
    if (args.since !== null && !(Date.parse(item.created_at) >= args.since)) continue;
    if (typeof item.body !== 'string' || item.body === '') continue;
    const source = { type: item.type, number: item.number, url: item.url, author: item.author, created_at: item.created_at };
    for (const rec of extractBlocks(item.body)) records.push({ source, ...rec });
  }
  records.sort((a, b) => {
    const t = Date.parse(a.source.created_at) - Date.parse(b.source.created_at);
    if (t !== 0) return t;
    return a.source.url < b.source.url ? -1 : a.source.url > b.source.url ? 1 : 0;
  });

  const out = resolve(args.out);
  const tmp = `${out}.tmp-${process.pid}`;
  try {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(tmp, records.map((r) => JSON.stringify(r)).join('\n') + (records.length ? '\n' : ''), 'utf8');
    renameSync(tmp, out);
  } catch (e) {
    if (existsSync(tmp)) rmSync(tmp, { force: true });
    process.stderr.write(`write failed: ${e instanceof Error ? e.message : String(e)}\n`);
    return 1;
  }
  console.error(`wrote ${records.length} records to ${out}`);
  process.stdout.write(`${JSON.stringify(summarize(records), null, 2)}\n`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
