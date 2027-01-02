// LAWS.md E28 (issue #1142), Form half: a model-based test. A small reference
// model of the Form contract is stepped alongside the real <Form> through a
// generated event sequence (type, blur, reset, submit), and the component's
// observable state is compared with the model's after EVERY step.
//
// Where each expected answer comes from (none from the component's source):
//   - E11  resetForm: values return to initial, touched becomes {}, no error
//          shown. HTML `form.reset()`; owner ruling (Form contract).
//   - E15  touched: a submit touches every field; an error is shown only once
//          its field is touched. HTML forms.
//   - E12/E14  the untouched, never-typed `age` field starts as the empty
//          string; `initialValues` win for the fields that have them.
//   - submit fires iff `schema.safeParse(values)` succeeds, and then with
//     exactly `result.data` (the parsed output, coerced number included). The
//     model runs the SAME zod schema itself, so zod, not the component, is
//     the oracle for validity, the parsed data and each field's message.
//   - A text field is touched on blur, not on typing (the Form contract:
//     "text fields mark touched on blur"), so typing never shows an error.
//
// Observables: the field's <input> value, the FormField error region's
// aria-hidden/text, `touched`/`values`/`isSubmitting` read through a probe
// child using the documented `useFormContext()`, and the onSubmit spy.
//
// Seed 20261204 (fast-check global config). Sequences are short and runs
// limited so the file stays within a few seconds.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import * as fc from 'fast-check';
import { z } from 'zod';
import { Form, useFormContext, type FormContextType } from '../components/Form/FormContext';
import { FormField, Input, SubmitButton } from '../components/Form/FormComponents';
import { getAi } from './testUtils/aiTestId';

fc.configureGlobal({ seed: 20261204, numRuns: 40 });

const schema = z.object({
  username: z.string().min(3, 'Username must be at least 3 chars'),
  email: z.string().email('Invalid email address'),
  age: z.coerce.number().min(18, 'Must be 18 or older'),
});

const FIELDS = ['username', 'email', 'age'] as const;
type Field = (typeof FIELDS)[number];
type Values = Record<Field, string>;

const INITIAL: Values = { username: 'seed', email: '', age: '' };

const POOL: Record<Field, string[]> = {
  username: ['', 'ab', 'abc', 'seed', 'alice'],
  email: ['', 'x', 'bad@', 'a@b.com', 'z@y.org'],
  age: ['', '17', '18', 'abc', '42.5', '30'],
};

type Ev =
  | { kind: 'type'; field: Field; value: string }
  | { kind: 'blur'; field: Field }
  | { kind: 'reset' }
  | { kind: 'submit' };

const fieldArb = fc.constantFrom(...FIELDS);
const evArb: fc.Arbitrary<Ev> = fc.oneof(
  { weight: 4, arbitrary: fieldArb.chain(field => fc.constantFrom(...POOL[field]).map(value => ({ kind: 'type', field, value }) as Ev)) },
  { weight: 3, arbitrary: fieldArb.map(field => ({ kind: 'blur', field }) as Ev) },
  { weight: 1, arbitrary: fc.constant({ kind: 'reset' } as Ev) },
  { weight: 2, arbitrary: fc.constant({ kind: 'submit' } as Ev) },
);

// ---- the reference model --------------------------------------------------
interface Model {
  values: Values;
  touched: Record<Field, boolean>;
  /** The field's value was validated (typed into, or submitted) since the last reset. */
  checked: Record<Field, boolean>;
}
const none = (): Record<Field, boolean> => ({ username: false, email: false, age: false });
const freshModel = (): Model => ({ values: { ...INITIAL }, touched: none(), checked: none() });

/** zod's first message per field for the model's current values. */
function modelIssues(values: Values): Partial<Record<Field, string>> {
  const r = schema.safeParse(values);
  const out: Partial<Record<Field, string>> = {};
  if (!r.success) {
    for (const issue of r.error.issues) {
      const f = issue.path[0] as Field;
      if (f && out[f] === undefined) out[f] = issue.message;
    }
  }
  return out;
}

/** Applies one event to the model; returns the expected onSubmit argument, if it should fire. */
function step(m: Model, ev: Ev): { submitted?: unknown } {
  switch (ev.kind) {
    case 'type':
      m.values[ev.field] = ev.value;
      m.checked[ev.field] = true;      return {};
    case 'blur':
      m.touched[ev.field] = true;
      return {};
    case 'reset':
      m.values = { ...INITIAL };
      m.touched = none();
      m.checked = none();
      return {};
    case 'submit': {
      for (const f of FIELDS) {
        m.touched[f] = true;
        m.checked[f] = true;
      }
      const r = schema.safeParse(m.values);
      return r.success ? { submitted: r.data } : {};
    }
  }
}

describe('E28 Form: component state equals the reference model after every step', () => {
  it('values, touched, shown errors, isSubmitting and submit all track the model', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(evArb, { minLength: 1, maxLength: 14 }), async events => {
        const onSubmit = vi.fn();
        const probe: { ctx: FormContextType | null } = { ctx: null };
        const Probe = () => {
          probe.ctx = useFormContext();
          return null;
        };
        const ResetButton = () => {
          const { resetForm } = useFormContext();
          return <button type="button" onClick={resetForm}>Reset</button>;
        };
        const { unmount } = render(
          <Form id="model-form" schema={schema} initialValues={{ username: 'seed', email: '' }} onSubmit={onSubmit}>
            <FormField name="username" label="Username"><Input placeholder="username" /></FormField>
            <FormField name="email" label="Email"><Input placeholder="email" /></FormField>
            <FormField name="age" label="Age"><Input placeholder="age" /></FormField>
            <ResetButton />
            <SubmitButton>Send</SubmitButton>
            <Probe />
          </Form>,
        );
        try {
          const model = freshModel();
          const trace: string[] = [];
          let expectedSubmits = 0;

          const compare = () => {
            const issues = modelIssues(model.values);
            for (const f of FIELDS) {
              const input = screen.getByPlaceholderText(f) as HTMLInputElement;
              expect(input.value, `after [${trace.join(' ; ')}] value of ${f}`).toBe(model.values[f]);
              expect(!!probe.ctx!.touched[f], `after [${trace.join(' ; ')}] touched ${f}`).toBe(model.touched[f]);
              const region = getAi(`form-field-error-region-${f}`);
              const expectedMsg = model.touched[f] && model.checked[f] ? issues[f] : undefined;
              if (model.touched[f] && !model.checked[f]) {
                // Touched but never changed/submitted since the last reset:
                // the register's rows do not say whether blur alone validates
                // (an ambiguity reported with this test), so no claim is made.
                continue;
              }
              if (expectedMsg) {
                expect(region.getAttribute('aria-hidden'), `after [${trace.join(' ; ')}] error shown for ${f}`).toBe('false');
                expect(region.textContent, `after [${trace.join(' ; ')}] error text for ${f}`).toContain(expectedMsg);
              } else {
                expect(region.getAttribute('aria-hidden'), `after [${trace.join(' ; ')}] error hidden for ${f}`).toBe('true');
              }
            }
            expect(probe.ctx!.isSubmitting, `after [${trace.join(' ; ')}] isSubmitting`).toBe(false);
            expect(onSubmit, `after [${trace.join(' ; ')}] submit count`).toHaveBeenCalledTimes(expectedSubmits);
          };

          compare();
          for (const ev of events) {
            trace.push(ev.kind === 'type' ? `type ${ev.field}=${JSON.stringify(ev.value)}` : ev.kind === 'blur' ? `blur ${ev.field}` : ev.kind);
            const expected = step(model, ev);
            await act(async () => {
              if (ev.kind === 'type') fireEvent.change(screen.getByPlaceholderText(ev.field), { target: { value: ev.value } });
              else if (ev.kind === 'blur') fireEvent.blur(screen.getByPlaceholderText(ev.field));
              else if (ev.kind === 'reset') fireEvent.click(screen.getByText('Reset'));
              else fireEvent.click(screen.getByText('Send'));
            });
            await act(async () => {});
            if ('submitted' in expected) {
              expectedSubmits += 1;
              expect(onSubmit.mock.calls[onSubmit.mock.calls.length - 1]?.[0], `after [${trace.join(' ; ')}] submitted data`).toEqual(expected.submitted);
            }
            compare();
          }
        } finally {
          unmount();
        }
      }),
    );
  }, 60000);
});
