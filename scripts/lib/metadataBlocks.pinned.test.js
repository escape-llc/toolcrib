/**
 * Pinned behaviour of metadataBlocks.js OUTSIDE the #1275 contract (issue #1275, step 5b).
 *
 * These tests record what the code does today for inputs the rulings (C1-C11) do not
 * cover. They are derived from the implementation, not from a law. A failure here means
 * behaviour changed: confirm the change was intended, then update the pin.
 * Every value is computed inside its `it`; nothing lives at file scope.
 */
import { describe, it, expect } from 'vitest';
import { extractBlocks, summarize } from './metadataBlocks.js';

const MSG = 'pinned behaviour: confirm the change was intended';

describe('pinned: fence opening with a backtick in the info string (CommonMark 0.31 section 4.5)', () => {
  it('a backtick fence whose info string contains a backtick does not open a fence', () => {
    const md = '<details>\n\n```yaml`\n\n```yaml\nkind: a\n```\n\n</details>';
    expect(extractBlocks(md), `${MSG} — backtick info with a backtick is not a fence, a later yaml fence is read`).toEqual([
      { kind: 'a', schema: null, data: { kind: 'a' } },
    ]);
  });

  it('a tilde fence whose info string contains a backtick does open a fence', () => {
    const md = '<details>\n\n~~~ `x`\n\n```yaml\nkind: a\n```\n\n~~~\n\n</details>';
    expect(extractBlocks(md), `${MSG} — tilde fence with a backtick info string swallows the yaml fence`).toEqual([]);
  });
});

describe('pinned: tie-breaking with mixed dated and undated records', () => {
  const resolution = (verdict, source) => ({
    kind: 'review-resolution',
    schema: 2,
    data: { review_run_id: 1, author_model: 'R', findings: [{ verdict }] },
    ...(source ? { source } : {}),
  });
  const review = { kind: 'gemini-review', schema: 1, data: { run_id: 1, run_attempt: 1, model: 'A' } };
  const dated = { created_at: '2026-12-03T00:00:00Z' };

  it('a dated record followed by an undated one: the later position wins', () => {
    const out = summarize([review, resolution('confirmed', dated), resolution('accepted')]);
    expect(out.reviewAccuracy.byModel, `${MSG} — dated then undated resolves by position`).toEqual({ A: { accepted: 1 } });
  });

  it('an undated record followed by a dated one: the later position wins', () => {
    const out = summarize([review, resolution('accepted'), resolution('confirmed', dated)]);
    expect(out.reviewAccuracy.byModel, `${MSG} — undated then dated resolves by position`).toEqual({ A: { confirmed: 1 } });
  });
});

describe('pinned: gemini-review re-runs where only one has a numeric run_attempt', () => {
  const run = (model, attempt) => ({
    kind: 'gemini-review',
    schema: 1,
    data: { run_id: 1, model, ...(attempt === undefined ? {} : { run_attempt: attempt }) },
  });
  const res = () => ({ kind: 'review-resolution', schema: 2, data: { review_run_id: 1, findings: [{ verdict: 'confirmed' }] } });

  it('only the earlier has a number: position decides, so the later wins', () => {
    const out = summarize([run('A', 5), run('B'), res()]);
    expect(out.reviewAccuracy.byModel, `${MSG} — numeric then missing attempt falls back to position`).toEqual({ B: { confirmed: 1 } });
  });

  it('only the later has a number: position decides, so the later wins', () => {
    const out = summarize([run('A'), run('B', 1), res()]);
    expect(out.reviewAccuracy.byModel, `${MSG} — missing then numeric attempt falls back to position`).toEqual({ B: { confirmed: 1 } });
  });

  it('a non-numeric attempt string is not compared as a number', () => {
    const out = summarize([run('A', 9), run('B', '2'), res()]);
    expect(out.reviewAccuracy.byModel, `${MSG} — string attempt falls back to position`).toEqual({ B: { confirmed: 1 } });
  });
});

describe('pinned: malformed findings in a winning review-resolution', () => {
  const review = { kind: 'gemini-review', schema: 1, data: { run_id: 1, run_attempt: 1, model: 'A' } };

  it('findings that is not an array counts no findings, but the joined model key exists', () => {
    for (const findings of ['x', { verdict: 'confirmed' }, null, 3]) {
      const out = summarize([review, { kind: 'review-resolution', schema: 2, data: { review_run_id: 1, findings } }]);
      expect(out.reviewAccuracy, `${MSG} — non-array findings ${JSON.stringify(findings)}`).toEqual({
        byModel: { A: {} },
        unjoined: {},
        unresolved: 0,
      });
      expect(out.overturn, `${MSG} — non-array findings add nothing to overturn`).toEqual({ refuted: 0, overturned: 0 });
    }
  });

  it('a null entry in findings is counted under the verdict key "undefined" and does not throw', () => {
    const out = summarize([review, { kind: 'review-resolution', schema: 2, data: { review_run_id: 1, findings: [null, { verdict: 'confirmed' }, null] } }]);
    expect(out.reviewAccuracy.byModel, `${MSG} — null findings entries count under "undefined"`).toEqual({
      A: { undefined: 2, confirmed: 1 },
    });
    expect(out.overturn, `${MSG} — null entries are not refuted`).toEqual({ refuted: 0, overturned: 0 });
  });
});
