'use client';

import React, { type ReactNode, useContext, useEffect, useId, useState } from 'react';
import { useFieldsetDisabled } from '../Fieldset/FieldsetContext';
// Base UI's stable OTP field (#670, #701). Paste distribution, auto-advance, backspace,
// SMS autofill (autocomplete="one-time-code" on the first cell) and the
// password-manager opt-outs are the edge cases a hand-rolled version gets
// wrong, which is why this stays on a library primitive.
import { OTPField as BaseOTPField } from '@base-ui/react/otp-field';
import { useOptionalFormContext } from '../Form/FormContext';
import { useFieldInvalid, INVALID_COLOR } from '../Form/useFieldInvalid';
import { useFieldDescribedBy } from '../Form/useFieldDescribedBy';
import { FieldContext } from '../Form/FieldContext';
import { aiBus } from '../../eventBus/eventBus';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { useInjectInteractionStyles } from '../../theme/interactionStyles';
import { CONTROL_FONT_SIZE_VAR, type ControlSize } from '../../theme/controlSize';
import { useLocaleStrings } from '../Locale/LocaleContext';
import { useSeparation, controlBorderColor } from '../../theme/SurfaceContext';

/** Props for `<OTPField>`. */
export interface OTPFieldProps extends DataAttributes {
  /** Field name. Auto-inherited from parent `<FormField>` if omitted. Inside a `<Form>`, the stored value is one string. */
  name?: string;
  /** Number of cells. @default 6 */
  length?: number;
  /** Controlled value (the whole code as one string). */
  value?: string;
  /** Initial value (uncontrolled). */
  defaultValue?: string;
  /** Called on every change with the whole code so far. */
  onChange?: (value: string) => void;
  /** Called once every cell is filled, with the full code. */
  onComplete?: (value: string) => void;
  /** Which characters a cell accepts; others are dropped, including from a paste. @default 'numeric' */
  mode?: 'numeric' | 'alphanumeric';
  /** Hide the characters, for a PIN. */
  mask?: boolean;
  /** Visible group label. Inside a `<FormField label>` leave it off: the field's label names the group. */
  label?: ReactNode;
  /** Accessible name for the group when there is no visible label. */
  'aria-label'?: string;
  /** Marks the control invalid, overriding the Form-derived state (touched + schema error). Also usable outside a `<Form>`. */
  'aria-invalid'?: boolean;
  /** Ids of elements that describe the control; merged with the field's helper text and error message. */
  'aria-describedby'?: string;
  /** If true, the field is non-interactive. */
  disabled?: boolean;
  /** Control size, standardized with `<Input>` and every other sized control. @default 'md' */
  size?: ControlSize;
}

const CELL_SIZE: Record<ControlSize, string> = { sm: '2rem', md: '2.5rem', lg: '3rem' };

/**
 * @manifest One-time code / PIN input: one cell per character with auto-advance, backspace-to-previous, paste distribution and SMS autofill (`autocomplete="one-time-code"`), bound to a Form as one string
 * @manifestCategory Form Controls
 * @manifestStates default, focused, disabled, invalid
 * @manifestGuarantees form-contract
 * @manifestAntiPatternAvoid A row of hand-rolled single-character `<input>`s with manual focus moving, paste splitting and keyboard handling
 * @manifestAntiPatternInstead `<OTPField length={6} onComplete={verify} />` inside a `<FormField>`; the Form value is the code as one string
 * @manifestAntiPatternDetect Grep for a row of single-character inputs (`maxLength={1}`) with focus moving to the next input via refs; read each match
 */
export const OTPField: React.FC<OTPFieldProps> = ({
  name: propName,
  length = 6,
  value: externalValue,
  defaultValue,
  onChange,
  onComplete,
  mode = 'numeric',
  mask = false,
  label,
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  disabled: disabledProp = false,
  size = 'md',
  ...rest
}) => {
  const disabled = useFieldsetDisabled(disabledProp);
  const fieldCtx = useContext(FieldContext);
  const fieldName = propName || fieldCtx.name || '';
  const formContext = useOptionalFormContext();
  const registerField = formContext?.registerField;
  const strings = useLocaleStrings().otpField;
  const ownLabelId = useId();
  const separation = useSeparation();
  useInjectInteractionStyles();

  useEffect(() => {
    // Seeded with defaultValue when the Form has no value for the field yet.
    if (fieldName && registerField) registerField(fieldName, defaultValue ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a seed is read once, like any default
  }, [fieldName, registerField]);

  const isFormBound = !!(fieldName && formContext);
  // Local state keeps a standalone field editable (see Input's issue #614).
  const [localValue, setLocalValue] = useState(defaultValue ?? '');
  const formValue = isFormBound ? formContext!.values[fieldName] : undefined;
  const code = externalValue !== undefined ? externalValue : isFormBound ? (typeof formValue === 'string' ? formValue : '') : localValue;
  const isError = useFieldInvalid(fieldName, ariaInvalid);
  const describedBy = useFieldDescribedBy(ariaDescribedBy, isError, fieldName ? `${fieldName}-error` : undefined);

  // Cleared from outside (resetForm, a controlled reset): Base UI keeps its
  // active cell, so Tab would land mid-code. Remount the cells then; the
  // user deleting every digit (lastEmitted '') keeps focus where it is.
  const [lastEmitted, setLastEmitted] = useState(code);
  const [prevCode, setPrevCode] = useState(code);
  const [cellsKey, setCellsKey] = useState(0);
  if (code !== prevCode) {
    setPrevCode(code);
    if (code === '' && lastEmitted !== '') setCellsKey(k => k + 1);
  }

  const handleChange = (next: string) => {
    setLastEmitted(next);
    if (isFormBound) {
      formContext!.setFieldValue(fieldName, next);
      formContext!.setFieldTouched(fieldName, true);
    } else if (externalValue === undefined) {
      setLocalValue(next);
    }
    onChange?.(next);
    const complete = next.length === length;
    aiBus.emit('otpfield:changed', { name: fieldName || undefined, value: next, complete });
    if (complete) onComplete?.(next);
  };

  const labelledBy = label ? ownLabelId : !ariaLabel ? fieldCtx.labelId : undefined;
  const cellName = mode === 'numeric' ? strings.digit : strings.character;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
      {label && (
        <span id={ownLabelId} style={{ fontSize: CONTROL_FONT_SIZE_VAR[size], fontWeight: 'var(--ai-font-weight-semibold, 600)', color: 'var(--ai-color-text, #111827)' }}>
          {label}
        </span>
      )}
      {/* Base UI names the first cell from the group's aria-labelledby and
          ignores an aria-label on it, so its per-cell name ("Digit 1 of 6")
          comes from this hidden span instead. */}
      <span id={`${ownLabelId}-cell-1`} hidden>{cellName(1, length)}</span>
      <BaseOTPField.Root
        {...pickDataAttributes(rest)}
        key={cellsKey}
        length={length}
        value={code}
        onValueChange={handleChange}
        validationType={mode}
        mask={mask}
        disabled={disabled}
        name={fieldName || undefined}
        aria-labelledby={labelledBy}
        aria-label={!label ? ariaLabel : undefined}
        aria-describedby={describedBy}
        style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}
      >
        {Array.from({ length }, (_, i) => (
          <BaseOTPField.Input
            key={i}
            aria-label={i === 0 ? undefined : cellName(i + 1, length)}
            aria-labelledby={i === 0 ? `${ownLabelId}-cell-1` : undefined}
            aria-invalid={isError || undefined}
            className="ai-focus-ring"
            style={{
              boxSizing: 'border-box',
              width: CELL_SIZE[size],
              height: `calc(${CELL_SIZE[size]} * 1.2)`,
              padding: 0,
              textAlign: 'center',
              fontSize: CONTROL_FONT_SIZE_VAR[size],
              fontFamily: 'inherit',
              fontVariantNumeric: 'tabular-nums',
              color: 'var(--ai-color-text, #111827)',
              background: disabled ? 'var(--ai-color-surface-container, #f3f4f6)' : 'var(--ai-color-surface, #ffffff)',
              border: `var(--ai-input-border-width) solid ${isError ? INVALID_COLOR : controlBorderColor(separation, '#d1d5db')}`,
              borderRadius: 'var(--ai-radius-md)',
            }}
          />
        ))}
      </BaseOTPField.Root>
    </div>
  );
};
