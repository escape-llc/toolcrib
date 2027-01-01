import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { exportPatchesCommand } from '../src/commands/exportPatches.js';
import { MAX_BODY } from '../src/lib/discussions.js';
import { useTmpDir, writeTree } from './helpers/tree.js';

const PIN = 'pinned behaviour: confirm the change was intended';

function summary(name, { intent = 'bug-fix', padding = '' } = {}) {
  return [
    '```yaml',
    'kind: consumer-patch',
    'base_version: 1.0.0',
    `contribution: ${name}`,
    'type: bug-fix',
    'files:',
    '  - path: a.ts',
    `    intent: ${intent}`,
    '```',
    '',
    '### Patches',
    '',
    padding,
  ].join('\n');
}

const patch = (p) => `--- a/${p}\n+++ b/${p}\n@@ -1 +1 @@\n-a\n+b\n`;

function okGh({ login = 'octo' } = {}) {
  const calls = [];
  const runGh = (args) => {
    if (args[1] === 'user') return { status: 0, stdout: `${login}\n`, stderr: '' };
    const query = args.find((a) => a.startsWith('query=')) ?? '';
    calls.push(query.includes('createDiscussion') ? 'create' : 'comment');
    const data = query.includes('createDiscussion')
      ? { createDiscussion: { discussion: { id: 'D', url: 'https://gh/d' } } }
      : { addDiscussionComment: { comment: { url: 'https://gh/c' } } };
    return { status: 0, stdout: JSON.stringify({ data }), stderr: '' };
  };
  return { runGh, calls };
}

describe('exportPatchesCommand --post (pinned)', () => {
  const tmpHandle = useTmpDir('toolcrib-post-pinned-');
  afterEach(() => {
    process.exitCode = 0;
  });

  function setup(tree) {
    const root = tmpHandle.dir;
    const out = path.join(root, 'out');
    writeTree(out, { '.toolcrib-export': 'x\n', ...tree });
    process.chdir(root);
    return out;
  }

  it('posts a large contribution as a discussion plus comments and records every comment url', async () => {
    const out = setup({
      '01-Big/SUMMARY.md': summary('Big', { padding: 'z'.repeat(MAX_BODY) }),
      '01-Big/0001-a.patch': patch('src/a.ts'),
      '01-Big/0002-b.patch': patch('src/b.ts'),
    });
    const gh = okGh();
    await exportPatchesCommand({ out, post: true, yes: true, runGh: gh.runGh });
    expect(gh.calls, PIN).toEqual(['create', 'comment', 'comment']);
    const rec = JSON.parse(fs.readFileSync(path.join(out, '01-Big', 'posted.json'), 'utf8'));
    expect(rec.comments, PIN).toEqual(['https://gh/c', 'https://gh/c']);
    expect(process.exitCode, PIN).not.toBe(1);
  });

  it('skips a folder whose posted.json is unreadable or has no url, without calling gh', async () => {
    const out = setup({
      '01-A/SUMMARY.md': summary('A'),
      '01-A/posted.json': '{not json',
      '02-B/SUMMARY.md': summary('B'),
      '02-B/posted.json': '{}',
    });
    const gh = okGh();
    await exportPatchesCommand({ out, post: true, yes: true, runGh: gh.runGh });
    expect(gh.calls, PIN).toEqual([]);
    expect(process.exitCode, PIN).toBe(0);
  });

  it('skips folders without a SUMMARY.md and posts the rest', async () => {
    const out = setup({
      '01-Empty/notes.txt': 'n',
      '02-Real/SUMMARY.md': summary('Real'),
      '02-Real/0001-a.patch': patch('src/a.ts'),
    });
    const gh = okGh();
    await exportPatchesCommand({ out, post: true, yes: true, runGh: gh.runGh });
    expect(gh.calls, PIN).toEqual(['create']);
    expect(fs.existsSync(path.join(out, '01-Empty', 'posted.json')), PIN).toBe(false);
    expect(fs.existsSync(path.join(out, '02-Real', 'posted.json')), PIN).toBe(true);
  });

  it('posts patches with no recognisable header, and deletion-only headers', async () => {
    const out = setup({
      '01-Odd/SUMMARY.md': summary('Odd'),
      '01-Odd/0001-del.patch': '--- a/src/gone.ts\n+++ /dev/null\n@@ -1 +0,0 @@\n-a\n',
      '01-Odd/0002-raw.patch': 'no headers here\n',
    });
    const gh = okGh();
    await exportPatchesCommand({ out, post: true, yes: true, runGh: gh.runGh });
    expect(gh.calls, PIN).toEqual(['create']);
    expect(fs.existsSync(path.join(out, '01-Odd', 'posted.json')), PIN).toBe(true);
  });

  it('still posts when an intent is left unspecified', async () => {
    const out = setup({ '01-U/SUMMARY.md': summary('U', { intent: 'unspecified' }) });
    const gh = okGh();
    await exportPatchesCommand({ out, post: true, yes: true, runGh: gh.runGh });
    expect(gh.calls, PIN).toEqual(['create']);
  });

  it('posts nothing when every folder is already posted or has no summary', async () => {
    const out = setup({ '01-A/SUMMARY.md': summary('A'), '01-A/posted.json': '{"url":"https://gh/d"}' });
    const gh = okGh();
    await exportPatchesCommand({ out, post: true, yes: true, runGh: gh.runGh });
    expect(gh.calls, PIN).toEqual([]);
  });
});
