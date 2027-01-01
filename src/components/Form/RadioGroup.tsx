'use client';

import React, { type ReactNode, createContext, useContext, useState } from 'react';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { CONTROL_RESET, cornerRadius } from '../../theme/ruleReads';
import { useFieldsetDisabled } from '../Fieldset/FieldsetContext';
import { useSeparation, controlBorderColor } from '../../theme/SurfaceContext';
import { RadioGroup as BaseRadioGroup } from '@base-ui/react/radio-group';
import { Radio } from '@base-ui/react/radio';
import { useOptionalFormContext } from './FormContext';
import { FieldContext } from './FieldContext';
import { useFieldInvalid, INVALID_COLOR } from './useFieldInvalid';
import { useFieldDescribedBy } from './useFieldDescribedBy';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../../theme/instanceScope';
import { setTo } from '../../theme/patchAlgebra';
import { radioGroupGrouped, type RadioGroupSlicePatch } from './RadioGroupSlice';
import { CONTROL_FONT_SIZE_VAR, type ControlSize } from '../../theme/controlSize';

/** Data shape for each option in a `<RadioGroup>`. */
export interface RadioOption {
  /** Display label for this radio option. */
  label: ReactNode;
  /** Value submitted when this option is selected. */
  value: string;
  /** If true, this option is not selectable. */
  disabled?: boolean;
  /** Additional help text below the option label. */
  helperText?: ReactNode;
}

/**
 * Props for the `<RadioGroup>` single-select control.
 *
 * Supports both data-driven (`options` array) and composition (`children`) patterns.
 * Binds to Form context via `name`.
 */
export interface RadioGroupProps extends DataAttributes {
  /** Field name. Auto-inherited from parent `<FormField>` if omitted. */
  name?: string;
  /** Controlled selected value. */
  value?: string;
  /** Initial selected value (uncontrolled). */
  defaultValue?: string;
  /** Change handler. Receives the selected value string. */
  onChange?: (value: string) => void;
  /** Data-driven options. Alternatively, use `children` with `<RadioGroup.Item>`. */
  options?: RadioOption[];
  /** Layout direction. @default 'vertical' */
  direction?: 'horizontal' | 'vertical';
  /** Compositional radio items (alternative to `options` prop). */
  children?: ReactNode;
  /** If true, all options are disabled. */
  disabled?: boolean;
  /** Per-instance overrides for option spacing and radio dot size. `overrides.dotSize` wins over `size` below if both are set. */
  overrides?: RadioGroupSlicePatch;
  /** Control size — standardized with `<Button>` and every other sized control. Drives both the radio dot diameter (via the same scale as `overrides.dotSize`) and the option label's font size. @default 'md' */
  size?: ControlSize;
  /** Accessible name for the group. Only needed outside a `<FormField label>`, whose label names it already. */
  'aria-label'?: string;
  /** Marks the control invalid, overriding the Form-derived state (touched + schema error). Also usable outside a `<Form>`. */
  'aria-invalid'?: boolean;
  /** Id of the element that names the group. Used instead of the inherited `<FormField>` label when set. */
  'aria-labelledby'?: string;
  /** Ids of elements that describe the control; merged with the field's helper text and error message. */
  'aria-describedby'?: string;
}

interface RadioGroupContextValue {
  name?: string;
  selectedValue?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  size: ControlSize;
  invalid?: boolean;
  /** Value of the option that holds the tab stop while no option is checked; undefined leaves it to Base UI. */
  tabStop?: string;
}

const RadioGroupContext = /* @__PURE__ */ createContext<RadioGroupContextValue | null>(null);

/** Props for the `<RadioGroup.Option>` slot. */
export interface RadioGroupOptionProps extends DataAttributes {
  value: string;
  label: ReactNode;
  disabled?: boolean;
  helperText?: ReactNode;
}

const RadioGroupRoot: React.FC<RadioGroupProps> = ({
  name: propName,
  value: externalValue,
  defaultValue,
  onChange: externalOnChange,
  options,
  direction = 'vertical',
  children,
  disabled: disabledProp = false,
  overrides,
  size = 'md',
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  ...rest
}) => {
  const disabled = useFieldsetDisabled(disabledProp);
  const fieldCtx = useContext(FieldContext);
  const fieldName = propName || fieldCtx.name || '';
  const formContext = useOptionalFormContext();
  const registerField = formContext?.registerField;
  const isError = useFieldInvalid(fieldName, ariaInvalid);
  const describedBy = useFieldDescribedBy(ariaDescribedBy, isError, fieldName ? `${fieldName}-error` : undefined);
  const { vars: radioGroupVars, groups: overriddenGroups } = useInstanceScopedOverrides(radioGroupGrouped, { dotSize: setTo({ step: size }), ...radioGroupGrouped.normalizePatch(overrides) });

  // See Select.tsx for why this matters: without it, a RadioGroup left at
  // its default (nothing selected) on first submit never gets marked
  // touched, so a required-field validation error for it would compute
  // correctly but never actually display.
  //
  // Depends on registerField itself, not the whole formContext object —
  // Form recreates that object on every render (any field changing), and
  // registerField is idempotent but re-running it on every keystroke
  // anywhere in the form was still wasted effect churn. registerField is
  // stable for the form's lifetime (see FormContext.tsx), so this now only
  // fires when fieldName actually changes.
  React.useEffect(() => {
    if (fieldName && registerField) registerField(fieldName, defaultValue ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a typed seed (#667), read once like any default
  }, [fieldName, registerField]);

  // `?? ''` (not left as plain `formContext.values[fieldName]`) matters for
  // more than the empty-string fallback itself: `registerField`'s own
  // effect above only runs AFTER this first render, so a form-bound field
  // with no `initialValues` entry reads as `undefined` here for exactly
  // one paint, then flips to `''` once registerField's effect commits —
  // a real "component is changing from uncontrolled to controlled" React
  // warning (the group primitive gets `value={undefined}`,
  // then `value={''}`), invisible in this suite until a global
  // console.error/warn assertion actually looked for it. Resolving to `''`
  // immediately here — matching what registerField is about to set
  // anyway — keeps this control controlled from its very first render
  // whenever it's form-bound, same fix `<Input>`'s own `formContext.values[name]
  // ?? ''` already applies.
  const formValue = fieldName && formContext ? formContext.values[fieldName] ?? defaultValue ?? '' : undefined;
  // Standalone (no `value` prop, no Form ancestor) needs its own live,
  // updating value -- not just `defaultValue` echoed back unchanged --
  // because `RadioGroup.Option`'s own checked styling below reads
  // `ctx.selectedValue` from this component's context, not from the
  // primitive's internal per-item state, so it never updates on its own the
  // way the primitive's indicator would. Without this, a standalone
  // `<RadioGroup defaultValue="a">` looked identical to a fully controlled
  // one from the primitive's perspective (a `value` prop that's non-undefined on
  // every render) with nothing ever feeding a new value back down after a
  // click -- the same class of freeze found live in `<DatePicker>`/
  // `<TimeField>` (see their own comments), just requiring a different fix
  // here since this component's own context-driven styling -- not a
  // third-party primitive's internal state -- is what depends on a value
  // that's actually current.
  const [internalValue, setInternalValue] = useState<string | undefined>(defaultValue);
  const selectedValue = externalValue !== undefined ? externalValue : formValue !== undefined ? formValue : internalValue;

  const handleChange = (val: string) => {
    setInternalValue(val);
    if (externalOnChange) {
      externalOnChange(val);
    }
    if (fieldName && formContext) {
      formContext.setFieldValue(fieldName, val);
      // Like every other Form control (#880): without it a selection's
      // validation error stayed hidden until submit.
      formContext.setFieldTouched(fieldName, true);
    }
  };

  const stringVal = selectedValue !== undefined ? String(selectedValue) : undefined;

  // WAI-ARIA APG Radio Group: with no radio checked, Tab lands on the first
  // radio. Base UI 1.10 moves its roving tab stop to each newly checked radio
  // but leaves it there when the value is cleared from outside (a Form
  // reset), so the tab stop is pinned here whenever nothing is checked
  // (#1429). Children are read at the top level only; an option nested in
  // another element leaves the tab stop to Base UI.
  const items: { value: string; disabled?: boolean }[] = options
    ?? React.Children.toArray(children)
      .filter((c): c is React.ReactElement<RadioGroupOptionProps> => React.isValidElement(c) && c.type === RadioGroupOption)
      .map(c => c.props);
  const noneChecked = !items.some(item => String(item.value) === stringVal);
  const firstEnabled = !disabled && noneChecked ? items.find(item => !item.disabled) : undefined;
  const tabStop = firstEnabled ? String(firstEnabled.value) : undefined;

  return (
    <RadioGroupContext.Provider
      value={{
        name: fieldName,
        selectedValue: stringVal,
        onChange: handleChange,
        disabled,
        size,
        invalid: isError,
        tabStop,
      }}
    >
      <BaseRadioGroup
        {...pickDataAttributes(rest)}
        value={stringVal}
        onValueChange={v => handleChange(String(v))}
        disabled={disabled}
        className="ai-focus-ring"
        aria-invalid={isError || undefined}
        aria-describedby={describedBy}
        {...(ariaLabel ? { 'aria-label': ariaLabel } : { 'aria-labelledby': ariaLabelledBy ?? fieldCtx.labelId })}
        style={{
          display: 'flex',
          flexDirection: direction === 'horizontal' ? 'row' : 'column',
          gap: direction === 'horizontal'
            ? 'var(--ai-radiogroup-gap-horizontal)'
            : 'var(--ai-radiogroup-gap-vertical)',
          ...radioGroupVars,
        }}
      >
        <InstanceOverrideScope sliceId={radioGroupGrouped.id} groups={overriddenGroups}>
          {options
            ? options.map(opt => (
                <RadioGroup.Option
                  key={opt.value}
                  value={opt.value}
                  label={opt.label}
                  disabled={opt.disabled || disabled}
                  helperText={opt.helperText}
                />
              ))
            : children}
        </InstanceOverrideScope>
      </BaseRadioGroup>
    </RadioGroupContext.Provider>
  );
};

const RadioGroupOption: React.FC<RadioGroupOptionProps> = ({ value, label, disabled: optionDisabled, helperText, ...rest }) => {
  const ctx = useContext(RadioGroupContext);
  const separation = useSeparation();
  if (!ctx) {
    throw new Error('RadioGroup.Option must be used within a RadioGroup component');
  }

  const isChecked = ctx.selectedValue === String(value);
  const isDisabled = optionDisabled || ctx.disabled;

  return (
    <label
      style={{
        display: 'inline-flex',
        alignItems: 'flex-start',
        gap: '0.625rem',
        cursor: isDisabled ? 'not-allowed' : 'pointer',
        userSelect: 'none',
      }}
    >
      <Radio.Root
        {...pickDataAttributes(rest)}
        value={value}
        disabled={isDisabled}
        {...(ctx.tabStop !== undefined && { tabIndex: ctx.tabStop === String(value) ? 0 : -1 })}
        className="ai-focus-ring"
        style={{
          ...CONTROL_RESET,
          width: 'var(--ai-radiogroup-dot-size)',
          height: 'var(--ai-radiogroup-dot-size)',
          ...cornerRadius('50%'),
          border: `0.125rem solid ${ctx.invalid ? INVALID_COLOR : isChecked ? 'var(--ai-color-primary)' : controlBorderColor(separation, '#d1d5db')}`,
          background: 'var(--ai-color-surface)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          // No inline outline or transition -- .ai-focus-ring's own shared
          // rule (interactionStyles.ts) declares both (issue #411).
          boxShadow: isChecked ? '0 0 0 0.125rem var(--ai-color-focus-ring)' : 'none',
          marginTop: '0.125rem',
          flexShrink: 0,
          boxSizing: 'border-box',
          cursor: isDisabled ? 'not-allowed' : 'pointer',
          // Dimmed with the label below, not the whole <label>: the helper
          // text keeps full strength so it keeps its contrast (WCAG 1.4.3).
          opacity: isDisabled ? 0.6 : 1,
        }}
      >
        <Radio.Indicator
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            height: '100%',
          }}
        >
          <div
            style={{
              width: 'var(--ai-radiogroup-dot-inner-size)',
              height: 'var(--ai-radiogroup-dot-inner-size)',
              ...cornerRadius('50%'),
              background: 'var(--ai-color-primary)',
            }}
          />
        </Radio.Indicator>
      </Radio.Root>

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span
          style={{
            fontSize: CONTROL_FONT_SIZE_VAR[ctx.size],
            fontWeight: isChecked ? 'var(--ai-font-weight-semibold, 600)' : 'var(--ai-font-weight-normal, 400)',
            color: 'var(--ai-color-text)',
            opacity: isDisabled ? 0.6 : 1,
          }}
        >
          {label}
        </span>
        {helperText && (
          <span
            style={{
              fontSize: '0.75rem',
              color: 'var(--ai-color-text-muted)',
              marginTop: '0.125rem',
            }}
          >
            {helperText}
          </span>
        )}
      </div>
    </label>
  );
};

/**
 * @manifest Single-select radio control bound to Form context, data-driven or compositional
 * @manifestCategory Form Controls
 * @manifestStates default, focused, disabled, invalid
 * @manifestGuarantees form-contract
 */
export const RadioGroup: React.FC<RadioGroupProps> & {
  Option: React.FC<RadioGroupOptionProps>;
} = /* @__PURE__ */ Object.assign(RadioGroupRoot, {
  Option: RadioGroupOption,
  displayName: 'RadioGroup',
});
