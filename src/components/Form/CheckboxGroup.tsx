'use client';

import React, { type ReactNode, useContext, useEffect, useId, useState } from 'react';
import { useFieldsetDisabled } from '../Fieldset/FieldsetContext';
import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { useOptionalFormContext } from './FormContext';
import { useFieldInvalid, INVALID_COLOR } from './useFieldInvalid';
import { useFieldDescribedBy } from './useFieldDescribedBy';
import { FieldContext } from './FieldContext';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../../theme/instanceScope';
import { useSeparation, controlBorderColor } from '../../theme/SurfaceContext';
import { CONTROL_FONT_SIZE_VAR, type ControlSize } from '../../theme/controlSize';
import { aiBus } from '../../eventBus/eventBus';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { CONTROL_RESET, cornerRadius } from '../../theme/ruleReads';
import { toggleControlGrouped, type ToggleControlSlicePatch } from './ToggleControlSlice';

/** Data shape for each option in a `<CheckboxGroup>`. */
export interface CheckboxOption {
  /** Display label for this checkbox. */
  label: ReactNode;
  /** Value added to the group's array when this box is checked. */
  value: string;
  /** If true, this option can't be toggled. */
  disabled?: boolean;
  /** Additional help text below the option label. */
  helperText?: ReactNode;
}

/**
 * Props for `<CheckboxGroup>`: a labelled group of checkboxes bound to one
 * array-valued field. Binds to Form context via `name`.
 */
export interface CheckboxGroupProps extends DataAttributes {
  /** Field name. Auto-inherited from parent `<FormField>` if omitted. Inside a `<Form>`, the stored value is a `string[]`. */
  name?: string;
  /** The checkboxes, in display order. */
  options: CheckboxOption[];
  /** Controlled checked values. */
  value?: string[];
  /** Initial checked values (uncontrolled). */
  defaultValue?: string[];
  /** Change handler. Receives the checked values, in `options` order. */
  onChange?: (value: string[]) => void;
  /** Most boxes that can be checked at once. When reached, the unchecked boxes disable until one is unchecked. */
  maxSelected?: number;
  /** Visible group label. Inside a `<FormField label>` leave it off: the field's label names the group. */
  label?: ReactNode;
  /** Accessible name when there is no visible label. */
  'aria-label'?: string;
  /** Marks the control invalid, overriding the Form-derived state (touched + schema error). Also usable outside a `<Form>`. */
  'aria-invalid'?: boolean;
  /** Ids of elements that describe the control; merged with the field's helper text and error message. */
  'aria-describedby'?: string;
  /** Layout direction. @default 'vertical' */
  direction?: 'horizontal' | 'vertical';
  /** If true, every option is disabled. */
  disabled?: boolean;
  /** Control size, standardized with `<Button>` and every other sized control: the option label's font size. @default 'md' */
  size?: ControlSize;
  /** Per-instance checkbox size override. Shared with `<Checkbox>`/`<Switch>`. */
  overrides?: ToggleControlSlicePatch;
}

/**
 * @manifest Group of checkboxes bound to one array-valued field (`string[]`), data-driven, with optional `maxSelected`
 * @manifestCategory Form Controls
 * @manifestStates default, focused, disabled, invalid
 * @manifestGuarantees form-contract
 * @manifestAntiPatternAvoid N separate `<Checkbox>`es plus hand-written code to fold them into one array field
 * @manifestAntiPatternInstead `<CheckboxGroup options={[...]} maxSelected={3} />` inside a `<FormField>`; the Form value is the array of checked values
 * @manifestAntiPatternDetect Grep for several `<Checkbox>`es in one component whose changes are folded into one array with `includes`/`filter`; read each match
 */
export const CheckboxGroup: React.FC<CheckboxGroupProps> = ({
  name: propName,
  options,
  value: externalValue,
  defaultValue,
  onChange,
  maxSelected,
  label,
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  direction = 'vertical',
  disabled: disabledProp = false,
  size = 'md',
  overrides,
  ...rest
}) => {
  const disabled = useFieldsetDisabled(disabledProp);
  const fieldCtx = useContext(FieldContext);
  const fieldName = propName || fieldCtx.name || '';
  const formContext = useOptionalFormContext();
  const registerField = formContext?.registerField;
  const { vars: toggleVars, groups: overriddenGroups } = useInstanceScopedOverrides(toggleControlGrouped, overrides);
  const ownLabelId = useId();
  const separation = useSeparation();

  useEffect(() => {
    // Seeded with defaultValue, else [] (not the default ''), so an untouched
    // group submits and validates as an array. Only applies when the Form has
    // no value for this field yet (its initialValues win).
    if (fieldName && registerField) registerField(fieldName, defaultValue ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a seed is read once, like any default
  }, [fieldName, registerField]);

  const isFormBound = !!(fieldName && formContext);
  // Local state is the third value source for a standalone group (no
  // `value`, no Form), so it stays editable -- see Input's issue #614.
  const [localValue, setLocalValue] = useState<string[]>(defaultValue ?? []);
  const formValue = isFormBound ? formContext!.values[fieldName] : undefined;
  const selected: string[] =
    externalValue !== undefined ? externalValue : isFormBound ? (Array.isArray(formValue) ? (formValue as string[]) : []) : localValue;
  const atLimit = maxSelected !== undefined && selected.length >= maxSelected;

  const toggle = (optionValue: string, checked: boolean) => {
    const set = new Set(selected);
    if (checked) set.add(optionValue);
    else set.delete(optionValue);
    // Options order, not click order, so the value is stable and predictable.
    const next = options.map(o => o.value).filter(v => set.has(v));
    if (isFormBound) {
      formContext!.setFieldValue(fieldName, next);
      formContext!.setFieldTouched(fieldName, true);
    } else if (externalValue === undefined) {
      setLocalValue(next);
    }
    onChange?.(next);
    aiBus.emit('checkboxgroup:changed', { name: fieldName || undefined, value: next });
  };

  // Group name: own visible label, else the enclosing FormField's label, else aria-label.
  const labelledBy = label ? ownLabelId : !ariaLabel ? fieldCtx.labelId : undefined;
  const isError = useFieldInvalid(fieldName, ariaInvalid);
  const describedBy = useFieldDescribedBy(ariaDescribedBy, isError, fieldName ? `${fieldName}-error` : undefined);

  return (
    <div
      {...pickDataAttributes(rest)}
      role="group"
      aria-labelledby={labelledBy}
      aria-label={!label ? ariaLabel : undefined}
      aria-invalid={isError || undefined}
      aria-describedby={describedBy}
      style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', ...toggleVars }}
    >
      <InstanceOverrideScope sliceId={toggleControlGrouped.id} groups={overriddenGroups}>
      {label && (
        <span id={ownLabelId} style={{ fontSize: CONTROL_FONT_SIZE_VAR[size], fontWeight: 'var(--ai-font-weight-semibold, 600)', color: 'var(--ai-color-text)' }}>
          {label}
        </span>
      )}
      <div
        style={{
          display: 'flex',
          flexDirection: direction === 'horizontal' ? 'row' : 'column',
          flexWrap: direction === 'horizontal' ? 'wrap' : undefined,
          gap: direction === 'horizontal' ? '1.25rem' : '0.625rem',
        }}
      >
        {options.map((opt, index) => {
          const isChecked = selected.includes(opt.value);
          // At the limit, only the unchecked boxes lock; a checked one can
          // always be unchecked to make room.
          const isDisabled = disabled || !!opt.disabled || (atLimit && !isChecked);
          // Helper text describes the box (aria-describedby); inside the
          // <label> it would become part of the box's name instead.
          const helperId = opt.helperText ? `${ownLabelId}-help-${index}` : undefined;
          return (
            <div key={opt.value} style={{ display: 'inline-flex', flexDirection: 'column' }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'flex-start',
                gap: '0.5rem',
                cursor: isDisabled ? 'not-allowed' : 'pointer',
                userSelect: 'none',
                // Dims the control and its label only: the helper text below stays
                // at full strength so it keeps its contrast (WCAG 1.4.3).
                opacity: isDisabled ? 0.6 : 1,
              }}
            >
              <BaseCheckbox.Root
                value={opt.value}
                checked={isChecked}
                disabled={isDisabled}
                aria-describedby={helperId}
                onCheckedChange={c => toggle(opt.value, c)}
                className="ai-focus-ring"
                style={{
                  ...CONTROL_RESET,
                  width: 'var(--ai-togglecontrol-checkbox-size)',
                  height: 'var(--ai-togglecontrol-checkbox-size)',
                  ...cornerRadius('var(--ai-radius-sm)'),
                  border: `thin solid ${isError ? INVALID_COLOR : isChecked ? 'var(--ai-color-primary)' : controlBorderColor(separation, '#d1d5db')}`,
                  background: isChecked ? 'var(--ai-color-primary)' : 'var(--ai-color-surface)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  marginTop: '0.125rem',
                  boxSizing: 'border-box',
                  cursor: isDisabled ? 'not-allowed' : 'pointer',
                }}
              >
                {/* aria-hidden: Base UI names a checkbox inside a <label> by
                    aria-labelledby on that label, whose text would otherwise
                    include this glyph ("✓ Cheese"). Same in Checkbox. */}
                <BaseCheckbox.Indicator aria-hidden="true" style={{ color: 'var(--ai-color-on-primary)', fontSize: '0.75rem', fontWeight: 'var(--ai-font-weight-black, 900)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  ✓
                </BaseCheckbox.Indicator>
              </BaseCheckbox.Root>
              <span style={{ fontSize: CONTROL_FONT_SIZE_VAR[size], color: 'var(--ai-color-text)' }}>{opt.label}</span>
            </label>
            {opt.helperText && (
              <span
                id={helperId}
                style={{
                  fontSize: 'var(--ai-text-size-xs)',
                  color: 'var(--ai-color-text-muted)',
                  marginTop: '0.125rem',
                  // Aligns under the label text: box width + the label's gap.
                  paddingLeft: 'calc(var(--ai-togglecontrol-checkbox-size) + 0.5rem)',
                }}
              >
                {opt.helperText}
              </span>
            )}
            </div>
          );
        })}
      </div>
      </InstanceOverrideScope>
    </div>
  );
};
