'use client';

import React, { type ReactNode, useState, useRef, useEffect } from 'react';
import { Tabs as BaseTabs } from '@base-ui/react/tabs';
import { aiBus } from '../../eventBus/eventBus';
import { useAIEvent } from '../../eventBus/useAIEvent';
import { useStableId } from '../shared/useStableId';
import { useLocaleStrings } from '../Locale/LocaleContext';
import { getSparseVariables } from '../../theme/slice';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { useNonce } from '../../theme/nonceContext';
import { useTargetDocument } from '../../theme/targetDocumentContext';
import { injectGlobalStyle } from '../../theme/injectGlobalStyle';
import { StepperThemeSlice, type StepperSliceState } from './StepperSlice';

// #740: a step's content enters from the direction of travel. Base UI's
// Tabs panel carries data-activation-direction (right = forward through a
// horizontal list, left = back, none on first render), on the panel's
// first render too, so a keyframe keyed on it plays as the new step mounts.
// The animation shorthands come from the slice (slide/fade/none) and time
// on --ai-transition-duration-normal, which is 0s under reduced motion.
const PANEL_CLASS = 'ai-stepper-panel';
// Without a slice value (no ThemeProvider), still time on the motion tokens.
const FALLBACK_TIMING = 'var(--ai-transition-duration-normal, 0.22s) var(--ai-transition-easing, ease)';
const STEPPER_CSS = `
@keyframes ai-stepper-slide-from-right { from { opacity: 0; transform: translateX(1.5rem); } to { opacity: 1; transform: none; } }
@keyframes ai-stepper-slide-from-left { from { opacity: 0; transform: translateX(-1.5rem); } to { opacity: 1; transform: none; } }
.${PANEL_CLASS}[data-activation-direction="right"] { animation: var(--ai-stepper-enter-forward, ai-stepper-slide-from-right ${FALLBACK_TIMING}); }
.${PANEL_CLASS}[data-activation-direction="left"] { animation: var(--ai-stepper-enter-backward, ai-stepper-slide-from-left ${FALLBACK_TIMING}); }
`;

/**
 * Normalize any requested step index to an integer in `[0, count - 1]`:
 * floored first, then clamped. NaN maps to the lower bound, 0; Infinity clamps.
 */
function clampIndex(index: number, count: number): number {
  if (Number.isNaN(index)) return 0;
  return Math.max(0, Math.min(Math.floor(index), count - 1));
}

/** Data shape for each step in a `<Stepper>`. */
export interface StepperStepData {
  /** Unique key for this step. */
  id: string;
  /** Label rendered next to this step's number/checkmark indicator. */
  label: ReactNode;
  /** Content rendered for this step. */
  content: ReactNode;
  /**
   * If given, forward navigation past this step is blocked until a
   * `<Form id={formId}>` somewhere in `content` reports `isValid: true`
   * over the event bus (`form:validated`). Omit for a step with no form to
   * gate on (e.g. a pure informational/review step).
   */
  formId?: string;
  /** If true, this step can never be navigated to directly (still counts toward the linear sequence). */
  disabled?: boolean;
}

export interface StepperProps extends DataAttributes {
  /** Unique identifier for `stepper:changed` event bus payloads. Auto-generated if omitted. */
  id?: string;
  /** Steps to render, in order. */
  steps: StepperStepData[];
  /** Controlled active step index. */
  activeIndex?: number;
  /** Initial active step index when uncontrolled. @default 0 */
  defaultActiveIndex?: number;
  /** Called whenever the active step changes, whether controlled or uncontrolled. */
  onActiveIndexChange?: (index: number) => void;
  /** Per-instance override for indicator/label size. */
  overrides?: Partial<StepperSliceState>;
}

/**
 * @manifest Linear step wizard built on the same Base UI Tabs primitive as `<TabStrip>`, with per-step Form validation gating
 * @manifestConstraints Forward navigation past a step with `formId` set is blocked until that step's `<Form>` reports `isValid: true`
 * @manifestCategory Data Display
 * @manifestAntiPatternAvoid Hand-roll a multi-step wizard with `useState` for the active step and manual "can I advance" checks
 * @manifestAntiPatternInstead Use `<Stepper>` — built on the same Base UI Tabs primitive as `<TabStrip>`, and blocks forward navigation past a step automatically once you set that step's `formId`
 * @manifestAntiPatternDetect Grep for `activeStep`, `currentStep` or `step` state with next/back handlers and per-step validity checks; read each match
 */
export const Stepper: React.FC<StepperProps> = ({
  id: propId,
  steps,
  activeIndex: controlledIndex,
  defaultActiveIndex = 0,
  onActiveIndexChange,
  overrides,
  ...rest
}) => {
  const strings = useLocaleStrings().stepper;
  const id = useStableId(propId, 'stepper');
  const stepperVars = getSparseVariables(StepperThemeSlice, overrides ?? {});
  const nonce = useNonce();
  const targetDocument = useTargetDocument();
  useEffect(() => {
    injectGlobalStyle('toolcrib-stepper-styles', STEPPER_CSS, targetDocument, nonce);
  }, [targetDocument, nonce]);

  const [internalIndex, setInternalIndex] = useState(() => clampIndex(defaultActiveIndex, steps.length));
  const isControlled = controlledIndex !== undefined;
  const activeIndex = clampIndex(isControlled ? controlledIndex : internalIndex, steps.length);

  // Tracks the live validity of every formId any step names, keyed by that
  // formId -- the one place in this component that listens for an
  // *existing* event channel instead of only emitting new ones. A gated
  // step with no report yet (the form hasn't had a field touched) is
  // treated as unsatisfied, not optimistically valid -- an untouched
  // required-field form is exactly the case forward navigation should
  // still block.
  const [formValidity, setFormValidity] = useState<Record<string, boolean>>({});
  useAIEvent('form:validated', e => {
    if (!e.formId) return;
    setFormValidity(prev => (prev[e.formId!] === e.isValid ? prev : { ...prev, [e.formId!]: e.isValid }));
  });

  const isStepSatisfied = (step: StepperStepData) => !step.formId || formValidity[step.formId] === true;

  // The furthest index reachable by advancing sequentially from step 0 --
  // every step strictly before it must be satisfied. Recomputed from
  // current validity each render (not "highest ever visited"), so
  // re-invalidating an earlier step's form after going back correctly
  // blocks re-advancing past it again.
  let maxReachableIndex = 0;
  while (maxReachableIndex < steps.length - 1 && isStepSatisfied(steps[maxReachableIndex])) {
    maxReachableIndex++;
  }

  const previousIndexRef = useRef<number | undefined>(undefined);
  // Emits on mount and on every change of the effective index, so a controlled
  // parent moving `activeIndex` is broadcast the same as a click.
  useEffect(() => {
    if (previousIndexRef.current === activeIndex) return;
    aiBus.emit('stepper:changed', { id, activeIndex, previousIndex: previousIndexRef.current });
    previousIndexRef.current = activeIndex;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex]);

  const goToIndex = (index: number) => {
    const clamped = clampIndex(index, steps.length);
    if (clamped > maxReachableIndex || steps[clamped]?.disabled) return;
    if (!isControlled) setInternalIndex(clamped);
    onActiveIndexChange?.(clamped);
  };

  const activeStep = steps[activeIndex];
  const canAdvance = activeStep ? isStepSatisfied(activeStep) && activeIndex < steps.length - 1 : false;

  return (
    <BaseTabs.Root
      {...pickDataAttributes(rest)}
      value={activeStep?.id ?? null}
      onValueChange={val => {
        const index = steps.findIndex(s => s.id === val);
        if (index >= 0) goToIndex(index);
      }}
      style={{ display: 'flex', flexDirection: 'column', width: '100%', ...stepperVars }}
    >
      {/* activateOnFocus: arrow keys select the step they reach (#702). */}
      <BaseTabs.List activateOnFocus style={{ display: 'flex', alignItems: 'center', marginBottom: '1.25rem' }}>
        {steps.map((step, index) => {
          const isCompleted = index < activeIndex && isStepSatisfied(step);
          const isActive = index === activeIndex;
          const isReachable = index <= maxReachableIndex && !step.disabled;
          return (
            <React.Fragment key={step.id}>
              <BaseTabs.Tab
                value={step.id}
                disabled={!isReachable}
                aria-current={isActive ? 'step' : undefined}
                className="ai-focus-ring"
                style={{
                  all: 'unset',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  cursor: isReachable ? 'pointer' : 'not-allowed',
                  opacity: isReachable ? 1 : 0.5,
                }}
              >
                <span
                  style={{
                    width: 'var(--ai-stepper-indicator-size, 1.875rem)',
                    height: 'var(--ai-stepper-indicator-size, 1.875rem)',
                    borderRadius: '999rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 'var(--ai-stepper-font-size, 0.875rem)',
                    fontWeight: 'var(--ai-font-weight-semibold, 600)',
                    flexShrink: 0,
                    background: isActive || isCompleted ? 'var(--ai-color-primary, #3b82f6)' : 'var(--ai-bg-container, #f3f4f6)',
                    // --ai-color-on-primary was never a real variable (see
                    // Calendar.tsx's identical fix) -- was always silently
                    // falling back to a hardcoded #ffffff instead of the
                    // theme's real WCAG-computed primary text color.
                    color: isActive || isCompleted ? 'var(--ai-color-primary-text, #ffffff)' : 'var(--ai-text-secondary, #6b7280)',
                  }}
                >
                  {isCompleted ? '✓' : index + 1}
                </span>
                <span
                  style={{
                    fontSize: 'var(--ai-stepper-font-size, 0.875rem)',
                    fontWeight: isActive ? 'var(--ai-font-weight-semibold, 600)' : 'var(--ai-font-weight-normal, 400)',
                    color: isActive ? 'var(--ai-text-primary, #111827)' : 'var(--ai-text-secondary, #6b7280)',
                  }}
                >
                  {step.label}
                </span>
              </BaseTabs.Tab>
              {index < steps.length - 1 && (
                <div
                  style={{
                    flex: 1,
                    height: '0.125rem',
                    margin: '0 0.75rem',
                    background: index < maxReachableIndex ? 'var(--ai-color-primary, #3b82f6)' : 'var(--ai-border, #e5e7eb)',
                  }}
                />
              )}
            </React.Fragment>
          );
        })}
      </BaseTabs.List>

      {steps.map(step => (
        <BaseTabs.Panel key={step.id} value={step.id} className={PANEL_CLASS} style={{ flex: 1 }}>
          {step.content}
        </BaseTabs.Panel>
      ))}

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.25rem' }}>
        <button
          type="button"
          onClick={() => { if (activeIndex !== 0) goToIndex(activeIndex - 1); }}
          aria-disabled={activeIndex === 0 ? true : undefined}
          className="ai-btn"
          style={{
            padding: 'var(--ai-padding-md, 0.5rem 1rem)',
            border: '0.0625rem solid var(--ai-border, #d1d5db)',
            background: 'var(--ai-bg-surface, #ffffff)',
            borderRadius: 'var(--ai-radius-md, 0.375rem)',
            cursor: activeIndex === 0 ? 'not-allowed' : 'pointer',
            opacity: activeIndex === 0 ? 0.5 : 1,
            // --ai-btn-bg -- toolkit-wide audit (issue found on the
            // DataTable edit co-grid's Save/Cancel buttons, direct
            // feedback): `.ai-btn:hover` reads this custom property
            // specifically, not the plain `background` above, computing
            // `color-mix(currentColor 12%, var(--ai-btn-bg, transparent))`
            // `!important`. Without it, hover replaced this button's real
            // background with a tint mixed into the transparent fallback
            // instead of this button's own actual color.
            ['--ai-btn-bg' as string]: 'var(--ai-bg-surface, #ffffff)',
          }}
        >
          {strings.back}
        </button>
        <button
          type="button"
          onClick={() => { if (canAdvance) goToIndex(activeIndex + 1); }}
          aria-disabled={canAdvance ? undefined : true}
          className="ai-btn"
          style={{
            padding: 'var(--ai-padding-md, 0.5rem 1rem)',
            border: 'none',
            background: 'var(--ai-color-primary, #3b82f6)',
            color: 'var(--ai-color-primary-text, #ffffff)',
            borderRadius: 'var(--ai-radius-md, 0.375rem)',
            cursor: canAdvance ? 'pointer' : 'not-allowed',
            opacity: canAdvance ? 1 : 0.5,
            // --ai-btn-bg -- see the Back button's identical comment
            // above. This one is the more visually dramatic case: white
            // text on primary blue losing its real background on hover
            // read as the same lost-contrast bug reported on the
            // DataTable co-grid's Cancel button.
            ['--ai-btn-bg' as string]: 'var(--ai-color-primary, #3b82f6)',
          }}
        >
          {strings.next}
        </button>
      </div>
    </BaseTabs.Root>
  );
};
