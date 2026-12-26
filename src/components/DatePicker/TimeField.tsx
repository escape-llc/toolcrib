'use client';

import React, { type ReactNode, useContext } from 'react';
import { useFieldsetDisabled } from '../Fieldset/FieldsetContext';
import {
  TimeField as AriaTimeField,
  DateInput,
  DateSegment,
  Label,
} from 'react-aria-components/TimeField';
import { I18nProvider } from 'react-aria-components/I18nProvider';
import { dateSegmentClassName, focusRingClassName } from './focusRing';
import { Time } from '@internationalized/date';
import { useOptionalFormContext } from '../Form/FormContext';
import { FieldContext } from '../Form/FieldContext';
import { useFieldInvalid, INVALID_COLOR } from '../Form/useFieldInvalid';
import { useFieldDescribedBy } from '../Form/useFieldDescribedBy';
import { aiBus } from '../../eventBus/eventBus';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { CONTROL_FONT_SIZE_VAR, resolveControlPadding, type ControlSize } from '../../theme/controlSize';
import { type SquareCornerOption, resolveSquareCorners } from '../Card/Card';
import { readCorners } from '../../theme/ruleReads';
import { useUIGroupSquareCorners } from '../UIGroup/UIGroupContext';
import { useSeparation, controlBorderColor } from '../../theme/SurfaceContext';

/** Props for the `<TimeField>` segmented time input. */
export interface TimeFieldProps extends DataAttributes {
  /** Field name. Auto-inherited from parent `<FormField>` if omitted. */
  name?: string;
  /** Label rendered above the input. */
  label?: ReactNode;
  /**
   * Controlled value, as an `@internationalized/date` `Time` -- never a raw
   * JS `Date` at this boundary (timezone/DST correctness is exactly what
   * that type exists to guarantee). Convert to/from a plain `Date` at your
   * own call site if your backend needs one.
   */
  value?: Time | null;
  /** Initial value (uncontrolled). */
  defaultValue?: Time | null;
  /** Change handler. Receives the new `Time`, or `null` if cleared. */
  onChange?: (value: Time | null) => void;
  /** Smallest displayed unit. @default 'minute' */
  granularity?: 'hour' | 'minute' | 'second';
  /** 12-hour vs. 24-hour display. Defaults to the active locale's own convention. */
  hourCycle?: 12 | 24;
  /** If true, the field is non-interactive. */
  isDisabled?: boolean;
  /**
   * BCP 47 locale tag controlling segment order and hour-cycle default.
   * Fixed, not browser-auto-detected -- an explicit default is what
   * prevents an SSR hydration mismatch (server and client disagreeing),
   * not the presence of a provider by itself.
   * @default 'en-US'
   */
  locale?: string;
  /** Control size, standardized with `<Button>` and every other sized control so instances line up in a `<UIGroup>` row. @default 'md' */
  size?: ControlSize;
  /**
   * Accessible name for the field, for a caller that already shows a
   * visible label some other way and doesn't want `label` above rendering
   * a second, visually duplicate one — same reasoning as `<DatePicker>`'s
   * own identical prop. Ignored if `label` is set. Required for a
   * meaningful accessible name unless `aria-labelledby` or `label` is
   * given instead — without any of the three, React Aria's own
   * `useTimeField` warns and the field has none at all.
   */
  'aria-label'?: string;
  /** Same as `aria-label`, but referencing an existing visible label element's id instead of a literal string. Ignored if `label` is set. */
  'aria-labelledby'?: string;
  /** Marks the field invalid, overriding the Form-derived state (touched + schema error). Also usable outside a `<Form>`. */
  'aria-invalid'?: boolean;
  /** Ids of elements that describe the control; merged with the field's helper text and error message. */
  'aria-describedby'?: string;
  /** Explicit corner-squaring override, e.g. for a `<UIGroup>` member. See `<Button>`'s own identical prop for the general pattern. */
  squareCorners?: SquareCornerOption;
}

/**
 * @manifest Segmented time input (hour/minute/second, individually keyboard-editable) built on React Aria Components
 * @manifestCategory Form Controls
 * @manifestStates default, focused, disabled, invalid
 * @manifestGuarantees form-contract
 * @manifestAntiPatternAvoid Hand-roll a segmented time input (separate hour/minute/second `<input>`s with manual tab-order and validation)
 * @manifestAntiPatternInstead Use `<TimeField>` with an `@internationalized/date` `Time` value — individually keyboard-editable segments come for free
 * @manifestAntiPatternDetect Grep for separate hour/minute/second `<input>`s, or `<input type="time">` (the latter is also covered by lint rule `prefer-toolcrib-component`); read each match
 */
export const TimeField: React.FC<TimeFieldProps> = ({
  name: propName,
  label,
  value: externalValue,
  defaultValue,
  onChange,
  granularity = 'minute',
  hourCycle,
  isDisabled: isDisabledProp = false,
  locale = 'en-US',
  size = 'md',
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  squareCorners,
  ...rest
}) => {
  const isDisabled = useFieldsetDisabled(isDisabledProp);
  const fieldCtx = useContext(FieldContext);
  const fieldName = propName || fieldCtx.name || '';
  const formContext = useOptionalFormContext();
  const registerField = formContext?.registerField;
  const isError = useFieldInvalid(fieldName, ariaInvalid);
  const describedBy = useFieldDescribedBy(ariaDescribedBy, isError, fieldName ? `${fieldName}-error` : undefined);
  const uiGroupSquareCorners = useUIGroupSquareCorners();
  const cornerOverrides = resolveSquareCorners(squareCorners ?? uiGroupSquareCorners);
  const separation = useSeparation();

  // Seeded like NumberField (#880); see DatePicker.
  React.useEffect(() => {
    if (fieldName && registerField) registerField(fieldName, defaultValue ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a seed is read once, like any default
  }, [fieldName, registerField]);

  const formValue: Time | null | undefined =
    fieldName && formContext ? (formContext.values[fieldName] as Time | null | undefined) : undefined;
  // Controlled only when there's a *live* value source that actually
  // re-feeds the field on every render (an explicit `value` prop, or a
  // real Form ancestor whose own state updates via setFieldValue) --
  // never merely because `defaultValue` was set. React Aria's own
  // useControlledState decides controlled-vs-uncontrolled by whether
  // `value` is non-undefined, checked fresh every render, not by whether
  // it was ever non-undefined once -- so folding `defaultValue` into that
  // same `value` prop (the previous behavior) made the field *look*
  // controlled from the first render on, with nothing ever feeding a new
  // value back down after an edit. Confirmed as the real cause of a live
  // bug: a standalone `<TimeField defaultValue={...} />` with no Form
  // ancestor could never be edited via the keyboard at all -- every
  // keystroke's internal update was silently discarded because the
  // `value` prop snapped straight back to the same constant `defaultValue`
  // object on the very next render.
  const isControlled = externalValue !== undefined || !!(fieldName && formContext);
  const controlledValue = externalValue !== undefined ? externalValue : formValue !== undefined ? formValue : defaultValue;

  const handleChange = (val: Time | null) => {
    if (fieldName && formContext) {
      formContext.setFieldValue(fieldName, val);
      formContext.setFieldTouched(fieldName, true);
    }
    onChange?.(val);
    aiBus.emit('timefield:changed', { name: fieldName, value: val ? val.toString() : null });
  };

  return (
    <I18nProvider locale={locale}>
      <AriaTimeField
        {...pickDataAttributes(rest)}
        {...(isControlled ? { value: controlledValue ?? null } : { defaultValue: defaultValue ?? undefined })}
        onChange={handleChange}
        granularity={granularity}
        hourCycle={hourCycle}
        isDisabled={isDisabled}
        isInvalid={isError || undefined}
        aria-describedby={describedBy}
        aria-label={!label ? ariaLabel : undefined}
        // Inside a <FormField>, named by its label's id (#880); see DatePicker.
        aria-labelledby={!label ? ariaLabelledBy ?? (!ariaLabel ? fieldCtx.labelId : undefined) : undefined}
      >
        {label && (
          <Label style={{ display: 'block', fontSize: CONTROL_FONT_SIZE_VAR[size], fontWeight: 'var(--ai-font-weight-semibold, 600)', marginBottom: '0.375rem', color: 'var(--ai-color-text)' }}>
            {label}
          </Label>
        )}
        {/* The ring goes on the bordered field, not the picker's full-width root. */}
        <DateInput
          className={focusRingClassName}
          style={readCorners({
            display: 'flex',
            padding: resolveControlPadding(size, 'var(--ai-input-padding)'),
            border: `thin solid ${isError ? INVALID_COLOR : controlBorderColor(separation, '#d1d5db')}`,
            borderTopLeftRadius: 'var(--ai-radius-md)',
            borderTopRightRadius: 'var(--ai-radius-md)',
            borderBottomLeftRadius: 'var(--ai-radius-md)',
            borderBottomRightRadius: 'var(--ai-radius-md)',
            background: isDisabled ? 'var(--ai-color-surface-container)' : 'var(--ai-color-surface)',
            fontSize: CONTROL_FONT_SIZE_VAR[size],
            color: 'var(--ai-color-text)',
            width: 'fit-content',
            cursor: isDisabled ? 'not-allowed' : undefined,
            opacity: isDisabled ? 0.6 : undefined,
            ...cornerOverrides,
          })}
        >
          {segment => (
            <DateSegment
              segment={segment}
              className={dateSegmentClassName}
            >
              {/* ICU disagrees on the space before AM/PM (U+202F vs U+0020), so a literal renders one fixed
                  non-collapsing space on server and client alike (#1305). */}
              {segment.type === 'literal' ? segment.text.replace(/[\u0020\u00A0\u202F]/g, '\u00A0') : segment.text}
            </DateSegment>
          )}
        </DateInput>
      </AriaTimeField>
    </I18nProvider>
  );
};
