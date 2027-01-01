import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildPostPlan, createDiscussion, addDiscussionComment, ghLogin, defaultRunGh, MAX_BODY } from '../src/lib/discussions.js';

const PIN = 'pinned behaviour: confirm the change was intended';
const ok = (data) => () => ({ status: 0, stdout: JSON.stringify({ data }), stderr: '' });
const run = (r) => () => r;

describe('discussions (pinned)', () => {
  it('defaultRunGh returns the documented result shape even when gh is absent', () => {
    const savedPath = process.env.PATH;
    const savedPathWin = process.env.Path;
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nogh-'));
    try {
      process.env.PATH = emptyDir;
      process.env.Path = emptyDir;
      const r = defaultRunGh(['--version']);
      expect(typeof r.stdout, PIN).toBe('string');
      expect(typeof r.stderr, PIN).toBe('string');
      expect('status' in r, PIN).toBe(true);
      expect('error' in r, PIN).toBe(true);
      expect(r.error, PIN).toBeTruthy();
    } finally {
      if (savedPath === undefined) delete process.env.PATH;
      else process.env.PATH = savedPath;
      if (savedPathWin === undefined) delete process.env.Path;
      else process.env.Path = savedPathWin;
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });

  it('ghLogin is null when stdout is blank, and tolerates a missing stdout', () => {
    expect(ghLogin(run({ status: 0, stdout: '  \n', stderr: '' })), PIN).toBeNull();
    expect(ghLogin(run({ status: 0, stderr: '' })), PIN).toBeNull();
  });

  it('createDiscussion throws when gh fails to run', () => {
    expect(() => createDiscussion(run({ error: new Error('spawn'), status: null }), { title: 't', bodyFile: 'f' }), PIN).toThrow();
  });

  it('createDiscussion throws on non-JSON output', () => {
    expect(() => createDiscussion(run({ status: 0, stdout: 'not json', stderr: '' }), { title: 't', bodyFile: 'f' }), PIN).toThrow();
  });

  it('createDiscussion throws when no discussion id comes back', () => {
    expect(() => createDiscussion(ok({ createDiscussion: { discussion: {} } }), { title: 't', bodyFile: 'f' }), PIN).toThrow();
    expect(() => createDiscussion(ok(null), { title: 't', bodyFile: 'f' }), PIN).toThrow();
  });

  it('addDiscussionComment throws when no comment url comes back', () => {
    expect(() => addDiscussionComment(ok({ addDiscussionComment: { comment: {} } }), { discussionId: 'D', bodyFile: 'f' }), PIN).toThrow();
    expect(() => addDiscussionComment(ok(undefined), { discussionId: 'D', bodyFile: 'f' }), PIN).toThrow();
  });

  it('buildPostPlan falls back to unnamed/unknown when metadata is missing', () => {
    const noBlock = buildPostPlan({ summaryText: 'just text', patches: [] });
    expect(noBlock.title, PIN).toBe('[consumer-patch] unnamed (unknown, base vunknown)');
    const noKeys = buildPostPlan({ summaryText: '```yaml\nother: 1\n```\n', patches: [] });
    expect(noKeys.title, PIN).toBe('[consumer-patch] unnamed (unknown, base vunknown)');
  });

  it('buildPostPlan handles an oversized summary with no Patches heading and no hunks', () => {
    const summaryText = 'z'.repeat(MAX_BODY - 200) + ' '.repeat(300);
    const text = `--- a/x\n+++ b/x\n${'+plain line\n'.repeat(8000)}`;
    expect(text.length).toBeGreaterThan(MAX_BODY);
    const plan = buildPostPlan({ summaryText, patches: [{ fileName: '1.patch', upstreamPath: 'x', text }] });
    expect(plan.body.includes('### Patches'), PIN).toBe(true);
    expect(plan.comments.length, PIN).toBeGreaterThan(1);
    for (const c of plan.comments) expect(c.length, PIN).toBeLessThanOrEqual(MAX_BODY);
  });

  it('buildPostPlan throws when a patch header is too large to split', () => {
    const header = `--- a/x\n+++ b/x\n${'# pad\n'.repeat(11000)}`;
    const text = `${header}@@ -1 +1 @@\n+a\n`;
    expect(() => buildPostPlan({ summaryText: 'z'.repeat(MAX_BODY - 200) + ' '.repeat(300), patches: [{ fileName: '1', upstreamPath: 'x', text }] }), PIN).toThrow(/header/i);
  });

  it('buildPostPlan slices a single line longer than a comment', () => {
    const text = `--- a/x\n+++ b/x\n@@ -1 +1 @@\n+${'q'.repeat(MAX_BODY * 2)}\n+tail\n`;
    const plan = buildPostPlan({ summaryText: 'z'.repeat(MAX_BODY - 200) + ' '.repeat(300), patches: [{ fileName: '1', upstreamPath: 'x', text }] });
    expect(plan.comments.length, PIN).toBeGreaterThan(2);
    for (const c of plan.comments) expect(c.length, PIN).toBeLessThanOrEqual(MAX_BODY);
    expect(plan.comments.join('\n').includes('+tail'), PIN).toBe(true);
  });
});
