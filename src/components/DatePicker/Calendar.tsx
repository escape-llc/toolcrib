'use client';

import React, { useRef } from 'react';
import { CalendarContext, type CalendarProps as AriaCalendarProps } from 'react-aria-components/Calendar';
import { useContextProps } from 'react-aria-components/slots';
import { I18nProvider, useLocale } from 'react-aria/I18nProvider';
import { useCalendar } from 'react-aria/useCalendar';
import { useCalendarState } from 'react-stately/useCalendarState';
import { CalendarDate, createCalendar } from '@internationalized/date';
import { aiBus } from '../../eventBus/eventBus';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { useInstanceScopedOverrides } from '../../theme/instanceScope';
import { setTo } from '../../theme/patchAlgebra';
import { datePickerGrouped, type DatePickerSlicePatch } from './DatePickerSlice';
import { type ControlSize } from '../../theme/controlSize';
import { CalendarBody } from './calendarParts';
import { normalizeIcuProps } from './icuWhitespace';
import { useCalendarFormBinding } from './calendarFormBinding';

/** Props for the standalone `<Calendar>` month grid. */
export interface CalendarProps extends DataAttributes {
  /** Field name, auto-inherited from parent `<FormField>` if omitted; inside a `<Form>` the selection is bound to it. Also included in emitted `calendar:changed` events. */
  name?: string;
  /**
   * Controlled selected date, as an `@internationalized/date` `CalendarDate`
   * -- never a raw JS `Date` at this boundary. Convert to/from a plain
   * `Date` at your own call site if your backend needs one.
   */
  value?: CalendarDate | null;
  /** Initial selected date (uncontrolled). */
  defaultValue?: CalendarDate | null;
  /** Change handler. Receives the newly selected date. */
  onChange?: (value: CalendarDate) => void;
  /** Earliest selectable date, inclusive. */
  minValue?: CalendarDate;
  /** Latest selectable date, inclusive. */
  maxValue?: CalendarDate;
  /** If true, the whole calendar is non-interactive. Also set by an enclosing `<Fieldset disabled>`. */
  isDisabled?: boolean;
  /** Marks the calendar invalid; inside a `<Form>` it follows the field's error. */
  'aria-invalid'?: boolean;
  /**
   * BCP 47 locale tag controlling month/day names, week start day, and
   * date-grid layout. Fixed, not browser-auto-detected -- see
   * `<TimeField>`'s own doc for why an explicit default (not just a
   * provider's presence) is what actually prevents an SSR hydration
   * mismatch.
   * @default 'en-US'
   */
  locale?: string;
  /** Per-instance override for grid cell size. `overrides.cell` wins over `size` below if both are set. */
  overrides?: DatePickerSlicePatch;
  /** Control size, standardized with `<Button>` and every other sized control — maps onto the same scale as `overrides.cell` and scales the month heading's font size. @default 'md' */
  size?: ControlSize;
  /** Accessible name for the calendar grid. Required for a meaningful accessible name unless `aria-labelledby` is given instead — without either, React Aria's own `useCalendar` warns and the grid has none at all. */
  'aria-label'?: string;
  /** Same as `aria-label`, but referencing an existing visible label element's id instead of a literal string. */
  'aria-labelledby'?: string;
  /** Ids of elements that describe the control; merged with the field's helper text and error message. */
  'aria-describedby'?: string;
}

/**
 * @manifest Month grid for selecting a single date, built on React Aria Components
 * @manifestCategory Form Controls
 * @manifestStates default, disabled, invalid
 * @manifestGuarantees form-contract
 * @manifestAntiPatternAvoid Hand-roll month-grid calendar math (day-of-week offsets, leap years, month-length edge cases)
 * @manifestAntiPatternInstead Use `<Calendar>` with `@internationalized/date` values — timezone/DST/locale correctness is exactly what that dependency exists to guarantee
 * @manifestAntiPatternDetect Grep for `getDay()`, `getDaysInMonth`, `new Date(year, month + 1, 0)` and hand-built month grids; read each match
 */
export const Calendar: React.FC<CalendarProps> = ({
  name: propName,
  value: externalValue,
  defaultValue,
  onChange,
  minValue,
  maxValue,
  isDisabled: isDisabledProp = false,
  'aria-invalid': ariaInvalid,
  locale = 'en-US',
  overrides,
  size = 'md',
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  ...rest
}) => {
  const { vars } = useInstanceScopedOverrides(datePickerGrouped, { cell: setTo({ step: size }), ...overrides });
  const binding = useCalendarFormBinding<CalendarDate>(propName, defaultValue ?? null, isDisabledProp, ariaInvalid, ariaDescribedBy);
  const name = binding.fieldName || undefined;
  // Controlled while bound to a Form, like the pickers; never because
  // defaultValue alone was set.
  const isControlled = externalValue !== undefined || binding.isFormBound;
  const controlledValue = externalValue !== undefined ? externalValue : binding.formValue;

  const handleChange = (val: CalendarDate) => {
    binding.write(val);
    onChange?.(val);
    aiBus.emit('calendar:changed', { name, value: val.toString() });
  };

  return (
    <I18nProvider locale={locale}>
      <CalendarRoot
        key={binding.gridKey}
        dataProps={pickDataAttributes(rest)}
        size={size}
        style={{ width: 'fit-content', ...binding.invalidStyle, ...vars } as React.CSSProperties}
        ariaProps={{
          ...(isControlled ? { value: controlledValue ?? null } : { defaultValue: defaultValue ?? undefined }),
          // Opens on the default's month even while bound: the Form's value
          // arrives a render later, after React Aria has picked today's month.
          defaultFocusedValue: defaultValue ?? undefined,
          onChange: handleChange,
          minValue,
          maxValue,
          isDisabled: binding.isDisabled,
          isInvalid: binding.isError || undefined,
          'aria-label': ariaLabel,
          'aria-labelledby': ariaLabelledBy ?? (ariaLabel ? undefined : binding.labelId),
          'aria-describedby': binding.describedBy,
        }}
      />
    </I18nProvider>
  );
};

/**
 * The calendar's root element and hooks, inside the `<I18nProvider>` so `useLocale` is the `locale` prop. A
 * `<DatePicker>` hands its own props (value, focus, validity) through `CalendarContext`, merged under ours.
 */
const CalendarRoot: React.FC<{ ariaProps: AriaCalendarProps<CalendarDate>; dataProps: object; size: ControlSize; style: React.CSSProperties }> = ({
  ariaProps,
  dataProps,
  size,
  style,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [props] = useContextProps(ariaProps, ref, CalendarContext);
  const { locale } = useLocale();
  const state = useCalendarState({ ...props, locale, createCalendar });
  const aria = useCalendar(props, state);
  return (
    <div
      {...dataProps}
      {...normalizeIcuProps(aria.calendarProps, ['aria-label'])}
      className="react-aria-Calendar"
      data-disabled={props.isDisabled || undefined}
      data-invalid={state.isValueInvalid || undefined}
      style={style}
    >
      <CalendarBody size={size} state={state} aria={aria} />
    </div>
  );
};
