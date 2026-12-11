'use client';

import React, { type ReactNode, useContext } from 'react';
import { useFieldsetDisabled } from '../Fieldset/FieldsetContext';
import { DatePicker as AriaDatePicker, DatePickerStateContext, Group, Label } from 'react-aria-components/DatePicker';
import { I18nProvider } from 'react-aria-components/I18nProvider';
import { CalendarDate } from '@internationalized/date';
import { useOptionalFormContext } from '../Form/FormContext';
import { FieldContext } from '../Form/FieldContext';
import { useFieldInvalid } from '../Form/useFieldInvalid';
import { useFieldDescribedBy } from '../Form/useFieldDescribedBy';
import { aiBus } from '../../eventBus/eventBus';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { useInjectInteractionStyles } from '../../theme/interactionStyles';
import { Popup } from '../Overlay/Popup';
import { Z_INDEX } from '../../theme/zIndex';
import { Calendar } from './Calendar';
import { type SquareCornerOption, resolveSquareCorners } from '../Card/Card';
import { useUIGroupSquareCorners } from '../UIGroup/UIGroupContext';
import { type DatePickerSliceState } from './DatePickerSlice';
import { CONTROL_FONT_SIZE_VAR, type ControlSize } from '../../theme/controlSize';
import { fieldGroupStyle, DateSegments, CalendarPopupTrigger } from './calendarParts';
import { focusRingClassName } from './focusRing';
import { useSeparation } from '../../theme/SurfaceContext';

/** Props for the `<DatePicker>` field + calendar popover. */
export interface DatePickerProps extends DataAttributes {
  /** Field name. Auto-inherited from parent `<FormField>` if omitted. */
  name?: string;
  /** Label rendered above the field. */
  label?: ReactNode;
  /**
   * Controlled value, as an `@internationalized/date` `CalendarDate` --
   * never a raw JS `Date` at this boundary. Convert to/from a plain `Date`
   * at your own call site if your backend needs one.
   */
  value?: CalendarDate | null;
  /** Initial value (uncontrolled). */
  defaultValue?: CalendarDate | null;
  /** Change handler. Receives the newly selected date, or `null` if cleared. */
  onChange?: (value: CalendarDate | null) => void;
  /** Earliest selectable date, inclusive. */
  minValue?: CalendarDate;
  /** Latest selectable date, inclusive. */
  maxValue?: CalendarDate;
  /** If true, the field is non-interactive. */
  isDisabled?: boolean;
  /**
   * BCP 47 locale tag. Fixed, not browser-auto-detected -- see
   * `<TimeField>`'s own doc for why an explicit default (not just a
   * provider's presence) is what actually prevents an SSR hydration
   * mismatch.
   * @default 'en-US'
   */
  locale?: string;
  /** Per-instance override for the calendar popover's grid cell size. */
  overrides?: Partial<DatePickerSliceState>;
  /** Control size, standardized with `<Button>` and every other sized control so instances line up in a `<UIGroup>` row. @default 'md' */
  size?: ControlSize;
  /**
   * Accessible name for the field, for a caller that already shows a
   * visible label some other way (e.g. `<FormField label="...">`'s own
   * rendered label, which the field's composite date-segment structure
   * can't associate via a plain `htmlFor` the way a single `<input id>`
   * can) and doesn't want `label` above rendering a second, visually
   * duplicate one. Ignored if `label` is set — that already supplies an
   * accessible name via React Aria's own `<Label>`. Required for a
   * meaningful accessible name unless `aria-labelledby` or `label` is
   * given instead — without any of the three, React Aria's own
   * `useDatePicker` warns and the field has none at all.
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
 * The typed field + calendar-toggle button, and the `<Popup>`-hosted
 * calendar itself -- split out so it can read `DatePickerStateContext`
 * (only available *inside* `<DatePicker>`, not from the props this
 * component's caller has direct access to).
 */
const DatePickerFieldAndCalendar: React.FC<{ overrides?: Partial<DatePickerSliceState>; size: ControlSize; squareCorners?: SquareCornerOption }> = ({ overrides, size, squareCorners }) => {
  const state = useContext(DatePickerStateContext)!;
  const uiGroupSquareCorners = useUIGroupSquareCorners();
  const separation = useSeparation();
  const cornerOverrides = resolveSquareCorners(squareCorners ?? uiGroupSquareCorners);

  // isOpen/onOpenChange are wired directly to DatePickerState, not Popup's
  // own internal open state -- this is the actual Shell/Content
  // decoupling: React Aria's hook logic still owns whether the picker
  // *should* be open (triggered by the calendar button's press, or by
  // keyboard interaction with the field), but Popup -- not React Aria's
  // own Popover -- is the one thing that ever mounts a portal, traps
  // focus, or handles Escape for the calendar surface.
  //
  // `anchor` (issue #502), not `trigger` -- positions the popup against
  // the WHOLE field's edge, matching every other connected popover in the
  // toolkit (Combobox's own dropdown, e.g.), while only the small
  // calendar-glyph button (wrapped in <Popup.Trigger>, nested inside the
  // Group below) actually opens/closes it. A single `trigger={<button>}`
  // anchored the popup to just that small glyph instead, positioned well
  // off the field's own edge -- reported directly. Using a REAL anchored
  // DOM node (the Group itself, always rendered) rather than Popup's
  // earlier-tried `anchorRef`/`virtualRef` design sidesteps a real,
  // confirmed `virtualRef` timing gap (see Popup.tsx's own comment
  // on why `anchor` mode exists) entirely -- there's no separate
  // registration to race here.
  return (
    <Popup
      anchor={
        // The ring goes on the bordered field, not the picker's root, which
        // is a full-width block: on the root it drew around the whole cell.
        <Group className={focusRingClassName} style={fieldGroupStyle(size, cornerOverrides, state.isInvalid, separation)}>
          <DateSegments size={size} />
          <CalendarPopupTrigger />
        </Group>
      }
      isOpen={state.isOpen}
      onOpenChange={open => state.setOpen(open)}
      zIndex={Z_INDEX.DROPDOWN}
    >
      {/* The picker owns the field: no inherited name, so the popup
          calendar never binds to the Form a second time. */}
      <FieldContext.Provider value={{}}>
      <Calendar
        value={(state.dateValue as CalendarDate | null) ?? undefined}
        onChange={date => {
          state.setDateValue(date);
          // No dependency on React Aria's own Popover/shouldCloseOnSelect
          // machinery, since that's exactly the piece this component
          // doesn't use -- closing on select is this component's own,
          // explicit call, matching that same default behavior.
          state.setOpen(false);
        }}
        overrides={overrides}
        size={size}
      />
      </FieldContext.Provider>
    </Popup>
  );
};

/**
 * @manifest Date field + calendar popover, hosted in `<Popup>` (not React Aria's own popover), built on React Aria Components
 * @manifestCategory Form Controls
 * @manifestStates default, focused, disabled, invalid
 * @manifestGuarantees form-contract
 * @manifestAntiPatternAvoid Hand-roll a date-field + calendar popover, or pass a raw JS `Date` into a custom date input
 * @manifestAntiPatternInstead Use `<DatePicker>` with an `@internationalized/date` `CalendarDate` value — timezone/DST/locale correctness is exactly what that dependency exists to guarantee
 * @manifestAntiPatternDetect Grep for `<input type="date">` (also covered by lint rule `prefer-toolcrib-component`) and for a raw `Date` passed as a picker value; read each match
 */
export const DatePicker: React.FC<DatePickerProps> = ({
  name: propName,
  label,
  value: externalValue,
  defaultValue,
  onChange,
  minValue,
  maxValue,
  isDisabled: isDisabledProp = false,
  locale = 'en-US',
  overrides,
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
  useInjectInteractionStyles();

  // Seeded like NumberField (#880): without it an untouched picker showed
  // its defaultValue but submitted nothing, and submit never marked it
  // touched, so a required error never showed either.
  React.useEffect(() => {
    if (fieldName && registerField) registerField(fieldName, defaultValue ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a seed is read once, like any default
  }, [fieldName, registerField]);

  const formValue: CalendarDate | null | undefined =
    fieldName && formContext ? (formContext.values[fieldName] as CalendarDate | null | undefined) : undefined;
  // See TimeField's identical comment -- controlled only when there's a
  // live value source (an explicit `value` prop, or a real Form ancestor),
  // never merely because `defaultValue` was set, or the field freezes
  // after its first keyboard edit.
  const isControlled = externalValue !== undefined || !!(fieldName && formContext);
  const controlledValue = externalValue !== undefined ? externalValue : formValue !== undefined ? formValue : defaultValue;

  const handleChange = (val: CalendarDate | null) => {
    if (fieldName && formContext) {
      formContext.setFieldValue(fieldName, val);
      formContext.setFieldTouched(fieldName, true);
    }
    onChange?.(val);
    aiBus.emit('datepicker:changed', { name: fieldName, value: val ? val.toString() : null });
  };

  return (
    <I18nProvider locale={locale}>
      <AriaDatePicker
        {...pickDataAttributes(rest)}
        {...(isControlled ? { value: controlledValue ?? null } : { defaultValue: defaultValue ?? undefined })}
        onChange={handleChange}
        granularity="day"
        minValue={minValue}
        maxValue={maxValue}
        isDisabled={isDisabled}
        isInvalid={isError || undefined}
        aria-describedby={describedBy}
        shouldCloseOnSelect={false}
        aria-label={!label ? ariaLabel : undefined}
        // Inside a <FormField>: its label is htmlFor={name}, which the
        // segmented input can't take, so name it by the label's id (#880).
        aria-labelledby={!label ? ariaLabelledBy ?? (!ariaLabel ? fieldCtx.labelId : undefined) : undefined}
        // Dimmed like the other disabled controls; React Aria marks it
        // disabled but draws nothing for it.
        style={isDisabled ? { opacity: 0.6, cursor: 'not-allowed' } : undefined}
      >
        {label && (
          <Label style={{ display: 'block', fontSize: CONTROL_FONT_SIZE_VAR[size], fontWeight: 'var(--ai-font-weight-semibold, 600)', marginBottom: '0.375rem', color: 'var(--ai-color-text, #111827)' }}>
            {label}
          </Label>
        )}
        <DatePickerFieldAndCalendar overrides={overrides} size={size} squareCorners={squareCorners} />
      </AriaDatePicker>
    </I18nProvider>
  );
};
