import { describe, it, expect } from 'vitest';
import { summarizeChecks, waitForChecks } from './ciComplete.js';
import { parseArgs } from '../ci-complete.js';

// Oracle: issue #1173, "Proposal and rulings" comment. Not derived from the
// implementation. `checks` has the shape of `gh pr checks --json name,bucket,state`.

const c = (name, bucket, state = 'X') => ({ name, bucket, state });

describe('summarizeChecks', () => {
  it('is pass when every required check passed', () => {
    const r = summarizeChecks([c('test', 'pass'), c('review', 'pass')], ['test', 'review']);
    expect(r.status).toBe('pass');
    expect(r.passed.sort()).toEqual(['review', 'test']);
    expect(r.pending).toEqual([]);
    expect(r.failed).toEqual([]);
    expect(r.missing).toEqual([]);
  });

  it('treats a skipping required check as passing', () => {
    const r = summarizeChecks([c('test', 'pass'), c('review', 'skipping')], ['test', 'review']);
    expect(r.status).toBe('pass');
    expect(r.passed).toContain('review');
  });

  it('is pending while a required check is pending', () => {
    const r = summarizeChecks([c('test', 'pass'), c('e2e', 'pending')], ['test', 'e2e']);
    expect(r.status).toBe('pending');
    expect(r.pending).toEqual(['e2e']);
    expect(r.passed).toEqual(['test']);
  });

  it('stays pending when one check failed but another is still pending (waits for all)', () => {
    const r = summarizeChecks([c('test', 'fail'), c('e2e', 'pending')], ['test', 'e2e']);
    expect(r.status).toBe('pending');
    expect(r.failed).toEqual(['test']);
    expect(r.pending).toEqual(['e2e']);
  });

  it('fails on a fail bucket once nothing is pending', () => {
    const r = summarizeChecks([c('test', 'fail'), c('e2e', 'pass')], ['test', 'e2e']);
    expect(r.status).toBe('fail');
    expect(r.failed).toEqual(['test']);
    expect(r.passed).toEqual(['e2e']);
  });

  it('fails on a cancel bucket once nothing is pending', () => {
    const r = summarizeChecks([c('test', 'cancel'), c('e2e', 'pass')], ['test', 'e2e']);
    expect(r.status).toBe('fail');
    expect(r.failed).toEqual(['test']);
  });

  it('reports a required name with no reported check as missing, and pending', () => {
    const r = summarizeChecks([c('test', 'pass')], ['test', 'review']);
    expect(r.status).toBe('pending');
    expect(r.missing).toEqual(['review']);
    expect(r.passed).toEqual(['test']);
  });

  it('missing keeps the result pending even when another required check failed', () => {
    const r = summarizeChecks([c('test', 'fail')], ['test', 'review']);
    expect(r.status).toBe('pending');
    expect(r.missing).toEqual(['review']);
    expect(r.failed).toEqual(['test']);
  });

  it('is pending when no checks have been reported at all', () => {
    const r = summarizeChecks([], ['test', 'review']);
    expect(r.status).toBe('pending');
    expect(r.missing.sort()).toEqual(['review', 'test']);
  });

  it('ignores checks outside requiredNames, including failing ones', () => {
    const r = summarizeChecks(
      [c('test', 'pass'), c('optional-lint', 'fail'), c('flaky', 'pending')],
      ['test'],
    );
    expect(r.status).toBe('pass');
    expect(r.failed).toEqual([]);
    expect(r.pending).toEqual([]);
    expect(r.passed).toEqual(['test']);
  });

  it('throws on an empty requiredNames, never a pass', () => {
    expect(() => summarizeChecks([c('test', 'pass')], [])).toThrow();
    expect(() => summarizeChecks([], [])).toThrow();
  });

  describe('duplicate reports of one name (re-run)', () => {
    it('is pending if any report is pending, even when another passed', () => {
      const r = summarizeChecks([c('test', 'pass'), c('test', 'pending')], ['test']);
      expect(r.status).toBe('pending');
      expect(r.pending).toEqual(['test']);
      expect(r.passed).toEqual([]);
    });

    it('is pending if any report is pending, even when another failed', () => {
      const r = summarizeChecks([c('test', 'fail'), c('test', 'pending')], ['test']);
      expect(r.status).toBe('pending');
      expect(r.pending).toEqual(['test']);
      expect(r.failed).toEqual([]);
    });

    it('is failed if no report is pending and any fails or cancels', () => {
      const r = summarizeChecks([c('test', 'pass'), c('test', 'fail')], ['test']);
      expect(r.status).toBe('fail');
      expect(r.failed).toEqual(['test']);
      expect(r.passed).toEqual([]);

      const r2 = summarizeChecks([c('test', 'cancel'), c('test', 'pass')], ['test']);
      expect(r2.status).toBe('fail');
      expect(r2.failed).toEqual(['test']);
    });

    it('is passed only when every report passes or is skipping', () => {
      const r = summarizeChecks([c('test', 'pass'), c('test', 'skipping')], ['test']);
      expect(r.status).toBe('pass');
      expect(r.passed).toEqual(['test']);
    });

    it('lists each name once per category', () => {
      const r = summarizeChecks([c('test', 'pass'), c('test', 'pass')], ['test']);
      expect(r.passed).toEqual(['test']);
    });
  });

  it('does not mutate its inputs', () => {
    const checks = [c('test', 'pass')];
    const names = ['test'];
    summarizeChecks(checks, names);
    expect(checks).toEqual([c('test', 'pass')]);
    expect(names).toEqual(['test']);
  });
});

describe('waitForChecks', () => {
  // Fake clock: sleep advances time, no real waiting.
  function harness({ required = ['test'], polls, intervalMs = 1000, timeoutMs = 10000 }) {
    let t = 0;
    let i = 0;
    const slept = [];
    const changes = [];
    const calls = { readRequired: 0, readChecks: 0 };
    const opts = {
      readRequired: async () => {
        calls.readRequired++;
        return required;
      },
      readChecks: async () => {
        calls.readChecks++;
        const p = polls[Math.min(i, polls.length - 1)];
        i++;
        if (p instanceof Error) throw p;
        return p;
      },
      sleep: async (ms) => {
        slept.push(ms);
        t += ms;
      },
      now: () => t,
      intervalMs,
      timeoutMs,
      onChange: (s) => changes.push(s),
    };
    return { opts, slept, changes, calls };
  }

  it('returns pass immediately without sleeping when already passing', async () => {
    const h = harness({ polls: [[c('test', 'pass')]] });
    const r = await waitForChecks(h.opts);
    expect(r.status).toBe('pass');
    expect(r.timedOut).toBe(false);
    expect(r.summary.status).toBe('pass');
    expect(h.slept).toEqual([]);
  });

  it('polls until pass, sleeping intervalMs between polls', async () => {
    const h = harness({
      polls: [[c('test', 'pending')], [c('test', 'pending')], [c('test', 'pass')]],
    });
    const r = await waitForChecks(h.opts);
    expect(r.status).toBe('pass');
    expect(r.timedOut).toBe(false);
    expect(h.calls.readChecks).toBe(3);
    expect(h.slept).toEqual([1000, 1000]);
  });

  it('stops on fail', async () => {
    const h = harness({ polls: [[c('test', 'pending')], [c('test', 'fail')]] });
    const r = await waitForChecks(h.opts);
    expect(r.status).toBe('fail');
    expect(r.timedOut).toBe(false);
    expect(r.summary.failed).toEqual(['test']);
  });

  it('does not stop on a fail while another required check is pending', async () => {
    const h = harness({
      required: ['a', 'b'],
      polls: [
        [c('a', 'fail'), c('b', 'pending')],
        [c('a', 'fail'), c('b', 'pass')],
      ],
    });
    const r = await waitForChecks(h.opts);
    expect(r.status).toBe('fail');
    expect(h.calls.readChecks).toBe(2);
  });

  it('times out with status pending and timedOut true', async () => {
    const h = harness({ polls: [[c('test', 'pending')]], intervalMs: 1000, timeoutMs: 3500 });
    const r = await waitForChecks(h.opts);
    expect(r.status).toBe('pending');
    expect(r.timedOut).toBe(true);
    expect(r.summary.pending).toEqual(['test']);
    // never sleeps past the budget by more than one interval
    expect(h.slept.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(3500 + 1000);
  });

  it('a result that arrives before the timeout is not timed out', async () => {
    const h = harness({
      polls: [[c('test', 'pending')], [c('test', 'pending')], [c('test', 'pass')]],
      intervalMs: 1000,
      timeoutMs: 5000,
    });
    const r = await waitForChecks(h.opts);
    expect(r.status).toBe('pass');
    expect(r.timedOut).toBe(false);
  });

  it('calls onChange only when the summary changes, not on every poll', async () => {
    const h = harness({
      polls: [
        [c('test', 'pending')],
        [c('test', 'pending')],
        [c('test', 'pending')],
        [c('test', 'pass')],
      ],
    });
    await waitForChecks(h.opts);
    expect(h.changes.map((s) => s.status)).toEqual(['pending', 'pass']);
  });

  it('calls onChange with the first observed summary', async () => {
    const h = harness({ polls: [[c('test', 'pass')]] });
    await waitForChecks(h.opts);
    expect(h.changes).toHaveLength(1);
    expect(h.changes[0].status).toBe('pass');
  });

  it('propagates a readChecks rejection', async () => {
    const h = harness({ polls: [new Error('gh exploded')] });
    await expect(waitForChecks(h.opts)).rejects.toThrow('gh exploded');
  });

  it('propagates a readChecks rejection that happens on a later poll', async () => {
    const h = harness({ polls: [[c('test', 'pending')], new Error('network down')] });
    await expect(waitForChecks(h.opts)).rejects.toThrow('network down');
  });

  it('propagates a readRequired rejection and never guesses a list', async () => {
    const h = harness({ polls: [[c('test', 'pass')]] });
    h.opts.readRequired = async () => {
      throw new Error('cannot read branch protection');
    };
    await expect(waitForChecks(h.opts)).rejects.toThrow('cannot read branch protection');
    expect(h.calls.readChecks).toBe(0);
  });

  it('rejects when readRequired returns an empty list', async () => {
    const h = harness({ required: [], polls: [[c('test', 'pass')]] });
    await expect(waitForChecks(h.opts)).rejects.toThrow();
  });
});

describe('ci-complete parseArgs', () => {
  it('parses pr and timeout, defaulting interval to 30', () => {
    expect(parseArgs(['123', '--timeout', '900'])).toEqual({
      pr: 123,
      intervalSeconds: 30,
      timeoutSeconds: 900,
    });
  });

  it('accepts --interval', () => {
    const r = parseArgs(['123', '--timeout', '900', '--interval', '5']);
    expect(r.intervalSeconds).toBe(5);
    expect(r.timeoutSeconds).toBe(900);
  });

  it('accepts flags before the pr number', () => {
    const r = parseArgs(['--timeout', '60', '7']);
    expect(r.pr).toBe(7);
    expect(r.timeoutSeconds).toBe(60);
  });

  it('throws mentioning the PR when it is missing', () => {
    expect(() => parseArgs(['--timeout', '60'])).toThrow(/pr/i);
    expect(() => parseArgs([])).toThrow();
  });

  it('throws mentioning the PR when it is not numeric', () => {
    expect(() => parseArgs(['abc', '--timeout', '60'])).toThrow(/pr/i);
  });

  it('throws mentioning timeout when it is missing (no default)', () => {
    expect(() => parseArgs(['123'])).toThrow(/timeout/i);
  });

  it('throws mentioning timeout when it is non-numeric', () => {
    expect(() => parseArgs(['123', '--timeout', 'soon'])).toThrow(/timeout/i);
  });

  it('throws mentioning timeout when --timeout has no value', () => {
    expect(() => parseArgs(['123', '--timeout'])).toThrow(/timeout/i);
  });

  it('throws on a non-numeric interval', () => {
    expect(() => parseArgs(['123', '--timeout', '60', '--interval', 'x'])).toThrow(/interval/i);
  });
});
