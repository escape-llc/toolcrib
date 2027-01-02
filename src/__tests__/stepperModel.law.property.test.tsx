// LAWS.md E28 (issue #1142), Stepper half: a model-based test of C19. A
// reference model of the Stepper's navigation is stepped alongside the real
// <Stepper> through generated event sequences (Next, Back, click a step tab),
// and the active index, the rendered panel and onActiveIndexChange calls are
// compared with the model after EVERY step.
//
// Where each expected answer comes from (none from the component's source):
//   - C19: the index is clamped to [0, n-1]; nothing past the reachable
//     prefix can become active; a step marked `disabled` is never a target.
//     The step's JSDoc (exported interface): "disabled: can never be
//     navigated to directly". "Reachable prefix" for a step list with no
//     `formId` gate is every step; for a gated step it ends at that step
//     (StepperStepData.formId JSDoc: forward navigation past it is blocked
//     until its Form reports valid).
//   - APG tabs/Stepper pattern: exactly one step is current at a time
//     (`aria-current="step"` on one tab, one tabpanel shown).
//   - onActiveIndexChange fires iff the index changed, with the new index
//     (its JSDoc: "Called whenever the active step changes").
//
// Model decisions where the register is silent (reported with this test):
//   - Next/Back move to the adjacent index; if that step is disabled the
//     model says "never a target", so the index stays.
//   - Gated case: only the first step is gated and its Form is never made
//     valid, so the reachable prefix is {0} and every event is a no-op.
//
// Observables: tab `aria-current`, the visible panel text, a spy.
// Seed 20261204 (fast-check global config).
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import * as fc from 'fast-check';
import { z } from 'zod';
import { Stepper, type StepperStepData } from '../components/Stepper/Stepper';
import { Form } from '../components/Form/FormContext';
import { FormField, Input } from '../components/Form/FormComponents';

fc.configureGlobal({ seed: 20261204, numRuns: 60 });

type Ev = { kind: 'next' } | { kind: 'prev' } | { kind: 'goTo'; i: number };

const evArb = (n: number): fc.Arbitrary<Ev> =>
  fc.oneof(
    { weight: 3, arbitrary: fc.constant({ kind: 'next' } as Ev) },
    { weight: 2, arbitrary: fc.constant({ kind: 'prev' } as Ev) },
    { weight: 4, arbitrary: fc.integer({ min: 0, max: n - 1 }).map(i => ({ kind: 'goTo', i }) as Ev) },
  );

/** The reference model: current index and the reachable-prefix bound. */
function modelStep(index: number, ev: Ev, n: number, disabled: boolean[], maxReachable: number): number {
  const target = ev.kind === 'next' ? index + 1 : ev.kind === 'prev' ? index - 1 : ev.i;
  const clamped = Math.min(Math.max(target, 0), n - 1);
  if (clamped > maxReachable) return index;
  if (disabled[clamped] && clamped !== index) return index;
  return clamped;
}

const mkSteps = (disabled: boolean[], gateFirst: boolean): StepperStepData[] => {
  const schema = z.object({ email: z.string().email('Invalid email') });
  return disabled.map((d, i) => ({
    id: `s${i}`,
    label: `Stage${i}`,
    disabled: d,
    ...(gateFirst && i === 0 ? { formId: 'gate-form' } : {}),
    content:
      gateFirst && i === 0 ? (
        <Form id="gate-form" schema={schema}>
          <FormField name="email" label="Email"><Input name="email" /></FormField>
        </Form>
      ) : (
        <div>{`Panel${i}`}</div>
      ),
  }));
};

const activeIndexOf = (n: number): number[] => {
  const cur: number[] = [];
  for (let i = 0; i < n; i++) {
    if (screen.getByRole('tab', { name: new RegExp(`Stage${i}`) }).getAttribute('aria-current') === 'step') cur.push(i);
  }
  return cur;
};

const run = async (disabled: boolean[], gateFirst: boolean, events: Ev[]) => {
  const n = disabled.length;
  const onChange = vi.fn();
  const { unmount } = render(<Stepper steps={mkSteps(disabled, gateFirst)} onActiveIndexChange={onChange} />);
  try {
    let index = 0;
    const maxReachable = gateFirst ? 0 : n - 1;
    const trace: string[] = [];
    let expectedCalls = 0;
    for (const ev of events) {
      trace.push(ev.kind === 'goTo' ? `goTo(${ev.i})` : ev.kind);
      const next = modelStep(index, ev, n, disabled, maxReachable);
      await act(async () => {
        if (ev.kind === 'next') fireEvent.click(screen.getByText('Next'));
        else if (ev.kind === 'prev') fireEvent.click(screen.getByText('Back'));
        else fireEvent.click(screen.getByRole('tab', { name: new RegExp(`Stage${ev.i}`) }));
      });
      await act(async () => {});
      if (next !== index) {
        expectedCalls += 1;
        expect(onChange.mock.calls[onChange.mock.calls.length - 1]?.[0], `after [${trace.join(' ; ')}] onActiveIndexChange arg`).toBe(next);
      }
      index = next;
      expect(activeIndexOf(n), `after [${trace.join(' ; ')}] the single current step`).toEqual([index]);
      expect(onChange, `after [${trace.join(' ; ')}] change-callback count`).toHaveBeenCalledTimes(expectedCalls);
      if (!(gateFirst && index === 0)) expect(screen.getByText(`Panel${index}`), `after [${trace.join(' ; ')}] panel`).toBeVisible();
    }
  } finally {
    unmount();
  }
};

describe('E28 Stepper: component state equals the reference model after every step', () => {
  it('ungated steps with some disabled: clamped index, disabled never a target', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 2, max: 5 }).chain(n =>
          fc.tuple(
            // step 0 stays enabled so the initial index is a legal target
            fc.array(fc.boolean(), { minLength: n - 1, maxLength: n - 1 }).map(rest => [false, ...rest]),
            fc.array(evArb(n), { minLength: 1, maxLength: 12 }),
          ),
        ),
        async ([disabled, events]) => run(disabled, false, events),
      ),
    );
  }, 60000);

  it('a first step gated by an invalid Form: nothing past the reachable prefix ever becomes active', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 2, max: 4 }).chain(n =>
          fc.tuple(
            fc.constant(Array.from({ length: n }, () => false)),
            fc.array(evArb(n), { minLength: 1, maxLength: 10 }),
          ),
        ),
        async ([disabled, events]) => run(disabled, true, events),
      ),
    );
  }, 60000);

  it('an out-of-range defaultActiveIndex is clamped into [0, n-1]', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 5 }), fc.integer({ min: -4, max: 9 }), (n, d) => {
        const { unmount } = render(
          <Stepper steps={mkSteps(Array.from({ length: n }, () => false), false)} defaultActiveIndex={d} />,
        );
        try {
          expect(activeIndexOf(n), `n=${n} defaultActiveIndex=${d}`).toEqual([Math.min(Math.max(d, 0), n - 1)]);
        } finally {
          unmount();
        }
      }),
    );
  });
});
