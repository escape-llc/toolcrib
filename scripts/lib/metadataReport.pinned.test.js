/**
 * Pinned behaviour of metadataReport.js OUTSIDE the #1324 contract (issue #1324, step 5b).
 *
 * These tests record what the code does today for records the collector does not write:
 * no `data`, a `null` finding or defect entry, an unquoted all-digit process. They are
 * derived from the implementation, not from a law. A failure here means behaviour changed:
 * confirm the change was intended, then update the pin.
 * Every value is computed inside its `it`; nothing lives at file scope.
 */
import { describe, it, expect } from 'vitest';
import { report } from './metadataReport.js';

const MSG = 'pinned behaviour: confirm the change was intended';

const step = (data) => ({
  kind: 'step-report',
  data: { issue: 1, step: '1', role: 'test-author', model: 'm', process: '1b3c057', tokens: 100, tool_uses: 4, duration_ms: 1000, ...data },
});
const metrics = (data) => ({
  kind: 'pr-metrics',
  data: { issue: 1, process: '1b3c057', disputes: { raised: 0, upheld: 0 }, tests_corrected_after_implementation_began: 0, defects_after_step0: [], ...data },
  source: { url: 'u/pr', number: 10 },
});
const cleanItem = () => [step(), step({ step: '3', role: 'implementer' }), metrics()];
const review = () => ({ kind: 'gemini-review', data: { run_id: 5, run_attempt: 1, model: 'g' }, source: { number: 10 } });
const resolution = (findings) => ({ kind: 'review-resolution', data: { review_run_id: '5', findings } });

describe('pinned: records without data', () => {
  it('a step report without data counts as unattributed, with every value missing', () => {
    const out = report([{ kind: 'step-report' }]);
    const none = { sum: null, median: null, covered: 0, missing: 1 };
    const cost = { reports: 1, tokens: none, cache_read_tokens: none, tool_uses: none, duration_ms: none };
    expect(out.cost, `${MSG}: cost`).toEqual({
      byIssue: { unknown: cost }, byStep: { unknown: cost }, byRole: { unknown: cost }, byModel: { unknown: cost },
    });
    expect(out.arbiterShare.agents, `${MSG}: counted among the agents`).toEqual(none);
    expect(out.coverage.unattributed, `${MSG}: unattributed`).toBe(1);
    expect(out.coverage.missing.tokens, `${MSG}: coverage`).toEqual({ count: 1, share: 1 });
    expect(out.violations, `${MSG}: violations`).toEqual([
      { url: null, kind: 'step-report', issue: null, fields: ['tokens', 'tool_uses', 'duration_ms', 'process'] },
    ]);
    expect(out.groups.map((g) => [g.process, g.condition]), `${MSG}: group`).toEqual([['unknown', 'unknown']]);
  });

  it('a pr-metrics without data is unattributed and lacks every required field', () => {
    const out = report([{ kind: 'pr-metrics' }]);
    expect(out.coverage.unattributed, `${MSG}: unattributed`).toBe(1);
    expect(out.violations, `${MSG}: violations`).toEqual([{
      url: null,
      kind: 'pr-metrics',
      issue: null,
      fields: ['disputes.raised', 'tests_corrected_after_implementation_began', 'defects_after_step0', 'process'],
    }]);
  });

  it('reviews and a resolution without data share one run', () => {
    const bare = () => ({ kind: 'gemini-review', source: { number: 10 } });
    const out = report([...cleanItem(), bare(), bare(), { kind: 'review-resolution' }]);
    expect(out.firstTimeThrough.items, `${MSG}: the data-less resolution resolves the data-less review`).toEqual({ 1: 'yes' });
  });
});

describe('pinned: null list entries', () => {
  it('a null finding is not a defect', () => {
    const out = report([...cleanItem(), review(), resolution([null])]);
    expect(out.firstTimeThrough.items, `${MSG}: verdict`).toEqual({ 1: 'yes' });
  });

  it('a null defect entry counts, with both stages unknown', () => {
    const out = report([metrics({ defects_after_step0: [null] })]);
    expect(out.yield.defects.total, `${MSG}: total`).toBe(1);
    expect(out.yield.defects.byStage, `${MSG}: stages`).toEqual({ unknown: { unknown: 1 } });
  });
});

describe('pinned: process written as a number', () => {
  it('an unquoted all-digit SHA is "unknown"', () => {
    const out = report([step({ process: 1234567 })]);
    expect(out.coverage.missing.process, `${MSG}: numeric process`).toEqual({ count: 1, share: 1 });
  });
});
