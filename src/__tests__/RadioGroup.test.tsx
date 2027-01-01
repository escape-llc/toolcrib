import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { z } from 'zod';
import { RadioGroup } from '../components/Form/RadioGroup';
import { Form, useFormContext } from '../components/Form/FormContext';
import { FormField, SubmitButton } from '../components/Form/FormComponents';
import { axe } from './testUtils/axe';

describe('RadioGroup Component', () => {
  const options = [
    { label: 'Option A', value: 'a' },
    { label: 'Option B', value: 'b' },
    { label: 'Option C', value: 'c' },
  ];

  it('renders radio options and handles selection change', async () => {
    const handleChange = vi.fn();

    render(<RadioGroup options={options} value="a" onChange={handleChange} />);

    const radioA = screen.getByRole('radio', { name: 'Option A' });
    const radioB = screen.getByRole('radio', { name: 'Option B' });

    expect(radioA).toHaveAttribute('aria-checked', 'true');
    expect(radioB).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(radioB);
    expect(handleChange).toHaveBeenCalledWith('b');
    expect(await axe(document.body)).toHaveNoViolations();
  });

  // Regression: a standalone <RadioGroup defaultValue="a"> (no Form
  // ancestor, no `value` prop) has no live source that ever re-feeds the
  // selection back into the group after a click -- the previous
  // implementation echoed `defaultValue` straight into `selectedValue`
  // every render with nothing ever updating it, which made the group look
  // fully controlled to the primitive (and to this component's own
  // context-driven option styling) from the very first render, with no
  // way to ever move off the initial option. The test above never caught
  // this because it always passes an explicit `value` prop (genuinely
  // controlled) -- this one is the standalone-defaultValue shape that was
  // actually broken.
  it('lets a standalone defaultValue-only group actually switch selection on click (no Form, no value prop)', () => {
    const handleChange = vi.fn();
    render(<RadioGroup options={options} defaultValue="a" onChange={handleChange} />);

    const radioA = screen.getByRole('radio', { name: 'Option A' });
    const radioB = screen.getByRole('radio', { name: 'Option B' });
    expect(radioA).toHaveAttribute('aria-checked', 'true');
    expect(radioB).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(radioB);
    expect(handleChange).toHaveBeenCalledWith('b');
    expect(radioB).toHaveAttribute('aria-checked', 'true');
    expect(radioA).toHaveAttribute('aria-checked', 'false');
  });

  it('renders with compound RadioGroup.Option elements', () => {
    const handleChange = vi.fn();

    render(
      <RadioGroup value="b" onChange={handleChange}>
        <RadioGroup.Option value="a" label="Item A" />
        <RadioGroup.Option value="b" label="Item B" />
      </RadioGroup>
    );

    expect(screen.getByText('Item A')).toBeInTheDocument();
    expect(screen.getByText('Item B')).toBeInTheDocument();

    const radioB = screen.getByRole('radio', { name: 'Item B' });
    expect(radioB).toHaveAttribute('aria-checked', 'true');
  });

  describe('regression: FormField name inheritance and touched-on-submit', () => {
    // RadioGroup's own JSDoc has always said "Field name. Auto-inherited
    // from parent <FormField> if omitted" — matching Input/Textarea/
    // Checkbox/Switch — but until this fix it never actually consulted
    // FieldContext, and never called registerField either. Both are
    // exercised here through a real <Form>, not in isolation, since the
    // bug's actual symptom (a validation error silently never displaying)
    // only shows up at that level.
    const roleSchema = z.object({
      role: z.string().min(1, 'Please select a role'),
    });

    it('inherits its name from the surrounding FormField without an explicit name prop', async () => {
      const handleSubmit = vi.fn();

      render(
        <Form id="role-form" schema={roleSchema} onSubmit={handleSubmit}>
          <FormField name="role" label="Role">
            <RadioGroup options={options} />
          </FormField>
          <SubmitButton>Submit</SubmitButton>
        </Form>
      );

      fireEvent.click(screen.getByRole('radio', { name: 'Option B' }));
      fireEvent.click(screen.getByText('Submit'));

      // If the name were never actually inherited, this submission would
      // validate against a `role` key that was never populated by the
      // click above (setFieldValue would have written to some other,
      // empty fieldName), and the schema would still report a "Please
      // select a role" error despite a real selection having been made.
      await waitFor(() => {
        expect(handleSubmit).toHaveBeenCalledWith({ role: 'b' });
      });
    });

    it('shows its validation error on first submit even when left at its default (regression: missing registerField)', async () => {
      const handleSubmit = vi.fn();

      render(
        <Form id="role-form-2" schema={roleSchema} onSubmit={handleSubmit}>
          <FormField name="role" label="Role">
            <RadioGroup options={options} />
          </FormField>
          <SubmitButton>Submit</SubmitButton>
        </Form>
      );

      // Nothing selected — submit immediately, the scenario that exposed
      // the bug: schema validation always computes the error regardless,
      // but without registerField seeding `role` into the form's `values`
      // object, handleSubmit's "mark every known field touched" loop never
      // touches it, so <FormField>'s `touched[name] ? errors[name] : ...`
      // display logic would hide the error forever, on every submit
      // attempt, not just the first.
      fireEvent.click(screen.getByText('Submit'));

      await waitFor(() => {
        expect(screen.getByText('Please select a role')).toBeInTheDocument();
      });
      expect(handleSubmit).not.toHaveBeenCalled();
    });
  });

  // #880: every other Form control marks itself touched on change, so its
  // error shows as soon as the value is wrong; RadioGroup waited for submit.
  it('shows a validation error as soon as an invalid option is picked, before any submit', async () => {
    const schema = z.object({ role: z.string().refine(v => v !== 'b', 'B is not allowed') });
    render(
      <Form id="role-form-3" schema={schema} onSubmit={vi.fn()}>
        <FormField name="role" label="Role">
          <RadioGroup options={options} />
        </FormField>
      </Form>
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Option B' }));
    await waitFor(() => expect(screen.getByText('B is not allowed')).toBeInTheDocument());
  });

  describe('roving tab stop (#1429)', () => {
    const opts = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
      { value: 'c', label: 'C' },
    ];
    const stops = () => screen.getAllByRole('radio').map((r) => r.getAttribute('tabindex'));
    const Reset = () => {
      const { resetForm } = useFormContext();
      return <button type="button" onClick={resetForm}>Reset</button>;
    };
    const shapes: Record<string, (o: typeof opts, extra?: { disabled?: boolean }) => React.ReactElement> = {
      options: (o) => <RadioGroup aria-label="g" name="field" options={o} />,
      children: (o) => (
        <RadioGroup aria-label="g" name="field">
          {o.map((x) => <RadioGroup.Option key={x.value} value={x.value} label={x.label} disabled={(x as { disabled?: boolean }).disabled} />)}
        </RadioGroup>
      ),
    };

    for (const [shape, make] of Object.entries(shapes)) {
      describe(shape, () => {
        // E11
        it('returns the tab stop to the first option when Form reset clears the value (E11)', () => {
          render(
            <Form id="f" initialValues={{ field: '' }} onSubmit={() => {}}>
              <FormField name="field" label="F">{make(opts)}</FormField>
              <Reset />
            </Form>,
          );
          expect(stops()).toEqual(['0', '-1', '-1']);
          fireEvent.click(screen.getByRole('radio', { name: 'B' }));
          expect(screen.getByRole('radio', { name: 'B' })).toHaveAttribute('aria-checked', 'true');
          fireEvent.click(screen.getByText('Reset'));
          expect(screen.getByRole('radio', { name: 'B' })).toHaveAttribute('aria-checked', 'false');
          expect(stops()).toEqual(['0', '-1', '-1']);
        });

        it('skips a disabled first option after reset (E11)', () => {
          const o = [{ value: 'a', label: 'A', disabled: true }, ...opts.slice(1)];
          render(
            <Form id="f" initialValues={{ field: '' }} onSubmit={() => {}}>
              <FormField name="field" label="F">{make(o as typeof opts)}</FormField>
              <Reset />
            </Form>,
          );
          expect(stops()).toEqual(['-1', '0', '-1']);
          fireEvent.click(screen.getByRole('radio', { name: 'C' }));
          fireEvent.click(screen.getByText('Reset'));
          expect(stops()).toEqual(['-1', '0', '-1']);
        });
      });
    }

    // E11
    it('moves the tab stop to the first option when a controlled value changes to empty (E11)', () => {
      const { rerender } = render(<RadioGroup aria-label="g" options={opts} value="b" onChange={() => {}} />);
      expect(stops()).toEqual(['-1', '0', '-1']);
      rerender(<RadioGroup aria-label="g" options={opts} value="" onChange={() => {}} />);
      expect(stops()).toEqual(['0', '-1', '-1']);
    });

    it('moves the tab stop to the first enabled option when a controlled value clears and the first is disabled', () => {
      const o = [{ value: 'a', label: 'A', disabled: true }, ...opts.slice(1)];
      const { rerender } = render(<RadioGroup aria-label="g" options={o} value="c" onChange={() => {}} />);
      rerender(<RadioGroup aria-label="g" options={o} value="" onChange={() => {}} />);
      expect(stops()).toEqual(['-1', '0', '-1']);
    });

    it('keeps the tab stop on the checked option while one is checked', () => {
      render(<RadioGroup aria-label="g" options={opts} value="c" onChange={() => {}} />);
      expect(stops()).toEqual(['-1', '-1', '0']);
    });

    it('gives no radio the tab stop when the group is disabled', () => {
      render(<RadioGroup aria-label="g" options={opts} value="" disabled onChange={() => {}} />);
      expect(stops()).not.toContain('0');
    });
  });

  describe('accessible name (#811)', () => {
    const options = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];

    it('names the radiogroup from aria-label', () => {
      render(<RadioGroup aria-label="Pick one" options={options} />);
      expect(screen.getByRole('radiogroup', { name: 'Pick one' })).toBeInTheDocument();
    });

    it('names the radiogroup from aria-labelledby', () => {
      render(<><span id="lbl">Choice</span><RadioGroup aria-labelledby="lbl" options={options} /></>);
      expect(screen.getByRole('radiogroup', { name: 'Choice' })).toBeInTheDocument();
    });
  });
});
