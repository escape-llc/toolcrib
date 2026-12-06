import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { z } from 'zod';
import { Stepper, type StepperStepData } from '../components/Stepper/Stepper';
import { StepperThemeSlice, getStepperVariables, defaultStepperState } from '../components/Stepper/StepperSlice';
import { getSparseVariables } from '../theme/slice';
import { Form } from '../components/Form/FormContext';
import { FormField, Input } from '../components/Form/FormComponents';
import { aiBus } from '../eventBus/eventBus';
import { LocaleProvider } from '../components/Locale/LocaleContext';
import { axe } from './testUtils/axe';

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
  // (paletteToCSSVariables only ever defines --ai-color-primary-text), so
  // the active step's own number circle and the Next button both silently
  // fell back to a hardcoded #ffffff instead of the theme's real
  // WCAG-computed primary text color.
  it('the active step indicator and Next button both resolve their text color to the real --ai-color-primary-text variable', () => {
    const steps: StepperStepData[] = [
      { id: 'a', label: 'Step A', content: <div>Content A</div> },
      { id: 'b', label: 'Step B', content: <div>Content B</div> },
    ];
    render(<Stepper steps={steps} />);
    const activeCircle = screen.getByText('1');
    expect(activeCircle.style.color).toBe('var(--ai-color-primary-text, #ffffff)');

    const nextButton = screen.getByText('Next');
    expect(nextButton.style.color).toBe('var(--ai-color-primary-text, #ffffff)');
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
    const nextButton = screen.getByText('Next');
    expect(nextButton).toBeDisabled();

    // Invalid input.
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'not-an-email' } });
    expect(nextButton).toBeDisabled();

    // Valid input unblocks it.
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });
    expect(nextButton).not.toBeDisabled();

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

  it('disables Back on the first step', () => {
    const steps: StepperStepData[] = [{ id: 'a', label: 'Step A', content: <div>A</div> }];
    render(<Stepper steps={steps} />);
    expect(screen.getByText('Back')).toBeDisabled();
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
    const fade = getStepperVariables({ ...defaultStepperState, stepTransition: 'fade' });
    expect(fade['--ai-stepper-enter-forward']).toMatch(/^ai-fade-in /);
    expect(getSparseVariables(StepperThemeSlice, { stepTransition: 'none' })).toEqual({
      '--ai-stepper-enter-forward': 'none',
      '--ai-stepper-enter-backward': 'none',
    });
  });

  it('marks its panels and injects the direction rules', () => {
    const { container } = render(<Stepper steps={[{ id: 'a', label: 'A', content: 'Step A' }, { id: 'b', label: 'B', content: 'Step B' }]} />);
    expect(container.querySelector('.ai-stepper-panel')).not.toBeNull();
    expect(document.getElementById('toolcrib-stepper-styles')?.textContent).toContain('[data-activation-direction="right"]');
  });
});
