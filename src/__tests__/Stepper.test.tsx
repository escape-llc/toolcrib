import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { stripColorFallbacks } from './testUtils/slicesBatch9c';
import userEvent from '@testing-library/user-event';
import { z } from 'zod';
import { Stepper, type StepperStepData } from '../components/Stepper/Stepper';
import { StepperThemeSlice, getStepperVariables, defaultStepperState } from '../components/Stepper/StepperSlice';
import { getSparseVariables } from '../theme/slice';
import { setTo } from '../theme/patchAlgebra';
import { Form } from '../components/Form/FormContext';
import { FormField, Input } from '../components/Form/FormComponents';
import { aiBus } from '../eventBus/eventBus';
import { LocaleProvider } from '../components/Locale/LocaleContext';
import { axe } from './testUtils/axe';
import { requireSheet } from './testUtils/documentStyles';

describe('Stepper', () => {
  it('renders the first step active by default', async () => {
    const steps: StepperStepData[] = [
      { id: 'a', label: 'Step A', content: <div>Content A</div> },
      { id: 'b', label: 'Step B', content: <div>Content B</div> },
    ];
    render(<Stepper steps={steps} />);
    expect(screen.getByText('Content A')).toBeVisible();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  // Regression: --ai-color-on-primary was never a real variable
  // (paletteToCSSVariables only ever defines --ai-color-on-primary), so
  // the active step's own number circle and the Next button both silently
  // fell back to a hardcoded #ffffff instead of the theme's real
  // WCAG-computed primary text color.
  it('the active step indicator and Next button both resolve their text color to the real --ai-color-on-primary variable', () => {
    const steps: StepperStepData[] = [
      { id: 'a', label: 'Step A', content: <div>Content A</div> },
      { id: 'b', label: 'Step B', content: <div>Content B</div> },
    ];
    render(<Stepper steps={steps} />);
    const activeCircle = screen.getByText('1');
    expect(stripColorFallbacks(activeCircle.style.color)).toBe('var(--ai-color-on-primary)');

    const nextButton = screen.getByText('Next');
    expect(stripColorFallbacks(nextButton.style.color)).toBe('var(--ai-color-on-primary)');
  });

  it('advances via the Next button for an ungated step', async () => {
    const steps: StepperStepData[] = [
      { id: 'a', label: 'Step A', content: <div>Content A</div> },
      { id: 'b', label: 'Step B', content: <div>Content B</div> },
    ];
    render(<Stepper steps={steps} />);
    fireEvent.click(screen.getByText('Next'));
    expect(screen.getByText('Content B')).toBeVisible();
    // A "paging" control -- the step-2 DOM (active-step indicator,
    // Previous now enabled) is genuinely different from step 1's, worth
    // its own scan.
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('cannot advance past a step containing an invalid Form', () => {
    const schema = z.object({ email: z.string().email('Invalid email') });
    const steps: StepperStepData[] = [
      {
        id: 'account',
        label: 'Account',
        formId: 'account-form',
        content: (
          <Form id="account-form" schema={schema}>
            <FormField name="email" label="Email">
              <Input name="email" />
            </FormField>
          </Form>
        ),
      },
      { id: 'review', label: 'Review', content: <div>Review content</div> },
    ];
    render(<Stepper steps={steps} />);

    // Untouched form -- no form:validated report yet, so still blocked.
    // #1159: blocked forward navigation is aria-disabled, never `disabled`.
    const nextButton = screen.getByText('Next');
    expect(nextButton).toHaveAttribute('aria-disabled', 'true');

    // Invalid input.
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'not-an-email' } });
    expect(nextButton).toHaveAttribute('aria-disabled', 'true');

    // Valid input unblocks it.
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });
    expect(nextButton).not.toHaveAttribute('aria-disabled');

    fireEvent.click(nextButton);
    expect(screen.getByText('Review content')).toBeVisible();
  });

  it('blocks clicking directly on a step tab beyond the furthest reachable step', () => {
    const schema = z.object({ email: z.string().email('Invalid email') });
    const steps: StepperStepData[] = [
      {
        id: 'account',
        label: 'Account',
        formId: 'account-form-2',
        content: (
          <Form id="account-form-2" schema={schema}>
            <FormField name="email" label="Email">
              <Input name="email" />
            </FormField>
          </Form>
        ),
      },
      { id: 'review', label: 'Review', content: <div>Review content</div> },
    ];
    render(<Stepper steps={steps} />);

    fireEvent.click(screen.getByRole('tab', { name: /Review/ }));
    expect(screen.queryByText('Review content')).not.toBeInTheDocument();
  });

  it('sets aria-current="step" on the active step tab', () => {
    const steps: StepperStepData[] = [
      { id: 'a', label: 'Step A', content: <div>A</div> },
      { id: 'b', label: 'Step B', content: <div>B</div> },
    ];
    render(<Stepper steps={steps} />);
    expect(screen.getByRole('tab', { name: /Step A/ })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('tab', { name: /Step B/ })).not.toHaveAttribute('aria-current');
  });

  it('is built on real role="tab"/role="tabpanel" elements, inheriting TabStrip\'s keyboard operability from the same Tabs primitive', () => {
    const steps: StepperStepData[] = [
      { id: 'a', label: 'Step A', content: <div>A</div> },
      { id: 'b', label: 'Step B', content: <div>B</div> },
    ];
    render(<Stepper steps={steps} />);
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();
  });

  it('supports a controlled activeIndex, calling onActiveIndexChange instead of managing its own state', () => {
    const onActiveIndexChange = vi.fn();
    const steps: StepperStepData[] = [
      { id: 'a', label: 'Step A', content: <div>Content A</div> },
      { id: 'b', label: 'Step B', content: <div>Content B</div> },
    ];
    const { rerender } = render(<Stepper steps={steps} activeIndex={0} onActiveIndexChange={onActiveIndexChange} />);

    fireEvent.click(screen.getByText('Next'));
    expect(onActiveIndexChange).toHaveBeenCalledWith(1);
    expect(screen.getByText('Content A')).toBeVisible();

    rerender(<Stepper steps={steps} activeIndex={1} onActiveIndexChange={onActiveIndexChange} />);
    expect(screen.getByText('Content B')).toBeVisible();
  });

  it('emits stepper:changed when a controlled parent moves activeIndex', () => {
    const steps: StepperStepData[] = [
      { id: 'a', label: 'Step A', content: <div>Content A</div> },
      { id: 'b', label: 'Step B', content: <div>Content B</div> },
    ];
    const changedFn = vi.fn();
    const unsub = aiBus.on('stepper:changed', changedFn);
    const { rerender } = render(<Stepper id="ctl" steps={steps} activeIndex={0} />);
    rerender(<Stepper id="ctl" steps={steps} activeIndex={1} />);
    expect(changedFn).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'ctl', activeIndex: 1, previousIndex: 0 }));
    unsub();
  });

  it('emits stepper:changed on navigation', () => {
    const changedFn = vi.fn();
    const unsub = aiBus.on('stepper:changed', changedFn);
    const steps: StepperStepData[] = [
      { id: 'a', label: 'Step A', content: <div>A</div> },
      { id: 'b', label: 'Step B', content: <div>B</div> },
    ];
    render(<Stepper id="my-stepper" steps={steps} />);
    fireEvent.click(screen.getByText('Next'));
    expect(changedFn).toHaveBeenLastCalledWith({ id: 'my-stepper', activeIndex: 1, previousIndex: 0 });
    unsub();
  });

  it('marks Back aria-disabled on the first step (#1159)', () => {
    const steps: StepperStepData[] = [{ id: 'a', label: 'Step A', content: <div>A</div> }];
    render(<Stepper steps={steps} />);
    expect(screen.getByText('Back')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Back')).not.toHaveAttribute('disabled');
  });
});

// #1159: Back/Next stay focusable at a limit (aria-disabled, no `disabled`)
// so a keyboard user who reaches the end keeps their place. Oracle: the
// issue's ruling 1 and the WAI-ARIA APG on focusable disabled controls.
describe('Stepper limit controls keep focus (#1159)', () => {
  const plain: StepperStepData[] = [
    { id: 'a', label: 'Step A', content: <div>Content A</div> },
    { id: 'b', label: 'Step B', content: <div>Content B</div> },
    { id: 'c', label: 'Step C', content: <div>Content C</div> },
  ];

  it('has no aria-disabled when not at a limit', () => {
    render(<Stepper steps={plain} defaultActiveIndex={1} />);
    expect(screen.getByRole('button', { name: 'Back' })).not.toHaveAttribute('aria-disabled');
    expect(screen.getByRole('button', { name: 'Next' })).not.toHaveAttribute('aria-disabled');
  });

  it('Back on the first step: aria-disabled, not disabled, activation changes nothing', async () => {
    const onActiveIndexChange = vi.fn();
    render(<Stepper steps={plain} activeIndex={0} onActiveIndexChange={onActiveIndexChange} />);
    const back = screen.getByRole('button', { name: 'Back' });
    expect(back).toHaveAttribute('aria-disabled', 'true');
    expect(back).not.toHaveAttribute('disabled');
    fireEvent.click(back);
    act(() => { back.focus(); });
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onActiveIndexChange).not.toHaveBeenCalled();
    expect(back).toHaveFocus();
  });

  it('Next on the last step: aria-disabled, not disabled, activation changes nothing', async () => {
    const onActiveIndexChange = vi.fn();
    render(<Stepper steps={plain} activeIndex={2} onActiveIndexChange={onActiveIndexChange} />);
    const next = screen.getByRole('button', { name: 'Next' });
    expect(next).toHaveAttribute('aria-disabled', 'true');
    expect(next).not.toHaveAttribute('disabled');
    fireEvent.click(next);
    act(() => { next.focus(); });
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onActiveIndexChange).not.toHaveBeenCalled();
    expect(next).toHaveFocus();
  });

  it('Next keeps focus after a keyboard activation takes it to the last step', async () => {
    render(<Stepper steps={plain} />);
    const next = screen.getByRole('button', { name: 'Next' });
    act(() => { next.focus(); });
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText('Content C')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Next' })).toBe(next);
    expect(next).toHaveAttribute('aria-disabled', 'true');
    expect(next).not.toHaveAttribute('disabled');
    expect(next).toHaveFocus();
    expect(document.activeElement).not.toBe(document.body);
  });

  it('Back keeps focus after a keyboard activation takes it to the first step', async () => {
    render(<Stepper steps={plain} defaultActiveIndex={2} />);
    const back = screen.getByRole('button', { name: 'Back' });
    act(() => { back.focus(); });
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText('Content A')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Back' })).toBe(back);
    expect(back).toHaveAttribute('aria-disabled', 'true');
    expect(back).not.toHaveAttribute('disabled');
    expect(back).toHaveFocus();
  });

  it('Next blocked by an invalid step Form is aria-disabled, focusable, and a no-op', async () => {
    const schema = z.object({ email: z.string().email('Invalid email') });
    const steps: StepperStepData[] = [
      {
        id: 'account',
        label: 'Account',
        formId: 'focus-form',
        content: (
          <Form id="focus-form" schema={schema}>
            <FormField name="email" label="Email">
              <Input name="email" />
            </FormField>
          </Form>
        ),
      },
      { id: 'review', label: 'Review', content: <div>Review content</div> },
    ];
    render(<Stepper steps={steps} />);
    const next = screen.getByRole('button', { name: 'Next' });
    expect(next).toHaveAttribute('aria-disabled', 'true');
    expect(next).not.toHaveAttribute('disabled');
    act(() => { next.focus(); });
    fireEvent.click(next);
    await userEvent.keyboard('{Enter}');
    expect(screen.queryByText('Review content')).not.toBeInTheDocument();
    expect(next).toHaveFocus();
  });
});

// #1161: Back/Next text comes from the locale layer, defaults stay English.
describe('Stepper Back/Next strings (#1161)', () => {
  const steps: StepperStepData[] = [
    { id: 'a', label: 'Step A', content: <div>A</div> },
    { id: 'b', label: 'Step B', content: <div>B</div> },
  ];

  it('custom locale strings name the buttons', () => {
    render(
      <LocaleProvider strings={{ stepper: { back: 'Zurück', next: 'Weiter' } }}>
        <Stepper steps={steps} />
      </LocaleProvider>
    );
    expect(screen.getByRole('button', { name: 'Weiter' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zurück' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });

  it('defaults stay Back / Next without a provider', () => {
    render(<Stepper steps={steps} />);
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
  });
});

// #740: the step transition comes from the slice as two animation
// shorthands, one per direction. Which one plays (keyed on Base UI's
// data-activation-direction) is checked in a real browser,
// e2e/stepper-direction.spec.ts.
describe('Stepper step transition (slice)', () => {
  it('maps stepTransition to forward/backward animations, defaulting to slide', () => {
    const slide = getStepperVariables();
    expect(slide['--ai-stepper-enter-forward']).toMatch(/^ai-stepper-slide-from-right /);
    expect(slide['--ai-stepper-enter-backward']).toMatch(/^ai-stepper-slide-from-left /);
    const fade = getStepperVariables({ ...defaultStepperState, transition: { enter: 'fade' } } as never);
    expect(fade['--ai-stepper-enter-forward']).toMatch(/^ai-fade-in /);
    expect(getSparseVariables(StepperThemeSlice, { transition: setTo({ enter: 'none' }) } as never)).toEqual({
      '--ai-stepper-enter-forward': 'none',
      '--ai-stepper-enter-backward': 'none',
    });
  });

  it('marks its panels and injects the direction rules', () => {
    const { container } = render(<Stepper steps={[{ id: 'a', label: 'A', content: 'Step A' }, { id: 'b', label: 'B', content: 'Step B' }]} />);
    expect(container.querySelector('.ai-stepper-panel')).not.toBeNull();
    expect(requireSheet(document, 'toolcrib-stepper-styles').textContent).toContain('[data-activation-direction="right"]');
  });
});
