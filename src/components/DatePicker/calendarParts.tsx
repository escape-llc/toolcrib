'use client';

import React from 'react';
import { INVALID_COLOR } from '../Form/useFieldInvalid';
import { DateInput } from 'react-aria-components/DatePicker';
import { endOfMonth, isSameDay, isSameMonth, isToday, type CalendarDate } from '@internationalized/date';
import { useCalendarCell, useCalendarGrid, useCalendarHeading } from 'react-aria/useCalendar';
import { useButton } from 'react-aria/useButton';
import { useFocusRing } from 'react-aria/useFocusRing';
import { useHover } from 'react-aria/useHover';
import { mergeProps } from 'react-aria/mergeProps';
import { VisuallyHidden } from 'react-aria/VisuallyHidden';
import type { CalendarSelectionMode, CalendarState } from 'react-stately/useCalendarState';
import type { RangeCalendarState } from 'react-stately/useRangeCalendarState';
import { normalizeIcuProps, normalizeIcuToSpace } from './icuWhitespace';
import { DateTimeSegment } from './DateTimeSegment';
import { CONTROL_FONT_SIZE_VAR, resolveControlPadding, type ControlSize } from '../../theme/controlSize';
import { useLocaleStrings } from '../Locale/LocaleContext';
import { Popup } from '../Overlay/Popup';
import { controlBorderColor } from '../../theme/SurfaceContext';
import { type Separation } from '../../theme/defaultParameters';
import { focusRingClassName } from './focusRing';
import { CONTROL_RESET, cornerRadius, paintBg, readCorners } from '../../theme/ruleReads';

// The field pieces shared by <DatePicker> and <DateRangePicker>: the
// bordered group's style, a date's editable segments, and the button that
// opens the calendar popup.

/** The bordered field group around the segments and the calendar button. `cornerOverrides` squares corners (UIGroup, `squareCorners`). */
export function fieldGroupStyle(size: ControlSize, cornerOverrides: React.CSSProperties, invalid = false, separation: Separation = 'border'): React.CSSProperties {
  return readCorners({
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: resolveControlPadding(size, 'var(--ai-input-padding)'),
    border: `thin solid ${invalid ? INVALID_COLOR : controlBorderColor(separation, '#d1d5db')}`,
    borderTopLeftRadius: 'var(--ai-radius-md)',
    borderTopRightRadius: 'var(--ai-radius-md)',
    borderBottomLeftRadius: 'var(--ai-radius-md)',
    borderBottomRightRadius: 'var(--ai-radius-md)',
    background: 'var(--ai-color-surface)',
    width: 'fit-content',
    ...cornerOverrides,
  });
}

/** One date's editable month/day/year segments. `slot` picks the start or end date inside a `<DateRangePicker>`. */
export const DateSegments: React.FC<{ size: ControlSize; slot?: 'start' | 'end' }> = ({ size, slot }) => (
  <DateInput slot={slot} style={{ display: 'flex', fontSize: CONTROL_FONT_SIZE_VAR[size] }}>
    {segment => <DateTimeSegment segment={segment} />}
  </DateInput>
);

/**
 * The calendar-glyph button that opens the popup. Only this button toggles
 * it -- wrapping the segments too would mean clicking into a segment to
 * type a value could also toggle the calendar, which isn't how a date
 * picker is supposed to behave: typing edits the value, only the button
 * opens the calendar.
 */
export const CalendarPopupTrigger: React.FC = () => (
  <Popup.Trigger>
    <button
      type="button"
      aria-label="Open calendar"
      // ai-focus-ring was missing here -- reported directly: Tab correctly
      // moves focus onto this button (confirmed via a real browser trace,
      // both Chromium and WebKit), but an inline reset of its outline left
      // nothing to replace it, so a keyboard user tabbing here saw no focus
      // indicator at all -- indistinguishable from "Tab doesn't reach it,"
      // which is exactly how it was reported.
      className="ai-focus-ring"
      style={{ ...CONTROL_RESET, cursor: 'pointer', color: 'var(--ai-color-text-muted)', display: 'flex' }}
      // Issue #501: this button relies on the browser's own native
      // Enter/Space -> click translation to open the calendar (via the
      // Trigger's onClick) -- there's no explicit click handler here at all.
      // But this button lives inside the field's <Group>, and React Aria's
      // own useDatePickerGroup attaches a usePress instance to that Group
      // solely to run focusLast() on a mouse/touch/pen press. usePress's
      // internal keydown handler unconditionally calls preventDefault() for
      // Enter/Space on ANY descendant keydown that bubbles up to it (not
      // just presses on the Group itself), even though its own
      // onPress/onPressStart are no-ops for pointerType 'keyboard' -- so the
      // ancestor Group silently swallows this button's native keyboard
      // activation before the browser ever fires the click, and the
      // calendar never opens via Enter/Space (confirmed: a real mouse click
      // works fine, since that's a separate native click event this bug
      // never touches). Can't patch react-aria's own useDatePickerGroup, so
      // intercept here instead: stopPropagation() alone keeps the keydown
      // from ever reaching the Group's handler -- deliberately NOT also
      // calling preventDefault()/.click() ourselves (an earlier version of
      // this fix did, and a Gemini PR review correctly caught that it forced
      // Space to activate on keydown instead of keyup, breaking the standard
      // "move focus away before releasing to cancel" affordance). With
      // propagation stopped before the Group ever sees it, nothing prevents
      // the event's default action, so the browser's own native
      // keyboard-to-click translation runs unmodified -- Enter on keydown,
      // Space on keyup, exactly as it would if the Group's usePress didn't
      // exist.
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.stopPropagation();
        }
      }}
    >
      📅
    </button>
  </Popup.Trigger>
);

// The month header and day grid shared by <Calendar> and <RangeCalendar>
// (issue #607). Built on React Aria's calendar hooks, not its components, so
// every string it formats from `Intl` (labels, the month heading) can go
// through one whitespace normaliser and hydrate the same on server and
// client (#1351). The same markup serves a single-date calendar and a range
// calendar; only the cell styling differs.

/** The state either calendar hook family hands to the shared markup. */
export type AnyCalendarState = CalendarState<CalendarSelectionMode> | RangeCalendarState;

/** What `useCalendar`/`useRangeCalendar` return that the shared markup needs. */
export interface CalendarAria {
  calendarProps: React.HTMLAttributes<HTMLElement>;
  prevButtonProps: Parameters<typeof useButton>[0];
  nextButtonProps: Parameters<typeof useButton>[0];
}

/** `aria-label` of every part carries `Intl` output (the visible range, a day's long date). */
const ARIA_STRINGS = ['aria-label'] as const;

// The whole expression is one pure call: a spread at module scope would keep
// the module in a consumer's bundle.
const NAV_BUTTON_STYLE: React.CSSProperties = /* @__PURE__ */ (() =>
  readCorners({
    ...CONTROL_RESET,
    cursor: 'pointer',
    padding: '0.25rem 0.5rem',
    borderRadius: 'var(--ai-radius-sm)',
    background: paintBg('transparent'),
    color: 'var(--ai-color-text-muted)',
  }))();

/** Previous/next month buttons around the month heading. */
export const CalendarNav: React.FC<{ size: ControlSize; state: AnyCalendarState; aria: CalendarAria }> = ({ size, state, aria }) => {
  const strings = useLocaleStrings().calendar;
  // The visually hidden <h2> and the `aria-hidden` visible heading both carry the formatted month.
  const heading = normalizeIcuToSpace(useCalendarHeading({}, state));
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
      <NavButton {...aria.prevButtonProps} aria-label={strings.previousMonth}>
        ◀
      </NavButton>
      <h2
        aria-hidden="true"
        className="react-aria-CalendarHeading"
        style={{ fontWeight: 'var(--ai-font-weight-semibold, 600)', fontSize: CONTROL_FONT_SIZE_VAR[size], color: 'var(--ai-color-text)' }}
      >
        {heading}
      </h2>
      <NavButton {...aria.nextButtonProps} aria-label={strings.nextMonth}>
        ▶
      </NavButton>
    </div>
  );
};

const NavButton: React.FC<NonNullable<Parameters<typeof useButton>[0]> & { children: React.ReactNode }> = ({ children, ...props }) => {
  const ref = React.useRef<HTMLButtonElement>(null);
  const { buttonProps } = useButton(props, ref);
  return (
    <button {...buttonProps} ref={ref} className="ai-btn" style={NAV_BUTTON_STYLE}>
      {children}
    </button>
  );
};

/**
 * Everything inside a calendar's root element: the visually hidden `<h2>` (the root's formatted label), the nav,
 * the day grid, and the visually hidden next-page button screen readers use. `range` styles a selected span.
 */
export const CalendarBody: React.FC<{ size: ControlSize; state: AnyCalendarState; aria: CalendarAria; range?: boolean }> = ({
  size,
  state,
  aria,
  range = false,
}) => {
  const label = aria.calendarProps['aria-label'];
  return (
    <>
      <VisuallyHidden>
        <h2>{typeof label === 'string' ? normalizeIcuToSpace(label) : label}</h2>
      </VisuallyHidden>
      <CalendarNav size={size} state={state} aria={aria} />
      <CalendarMonthGrid state={state} range={range} />
      <VisuallyHidden>
        <button
          aria-label={aria.nextButtonProps?.['aria-label']}
          disabled={aria.nextButtonProps?.isDisabled}
          onClick={() => state.focusNextPage()}
          tabIndex={-1}
        />
      </VisuallyHidden>
    </>
  );
};

/**
 * The day grid. `range` styles a selected span: the two endpoints get the
 * primary fill (selection identity stays primary everywhere, AGENTS.md's
 * color bucket 1) and the days between get a neutral container tint --
 * a plain palette value rather than a color-mix() of primary, which axe's
 * contrast checker can't parse (see accessibility.spec.ts).
 */
export const CalendarMonthGrid: React.FC<{ state: AnyCalendarState; range?: boolean }> = ({ state, range = false }) => {
  const startDate = state.visibleRange.start;
  const { gridProps, headerProps, weekDays, weeksInMonth } = useCalendarGrid({ startDate, endDate: endOfMonth(startDate) }, state);
  return (
    <table {...normalizeIcuProps(gridProps, ARIA_STRINGS)} cellPadding={0} className="react-aria-CalendarGrid" style={{ borderCollapse: 'collapse' }}>
      <thead {...headerProps} className="react-aria-CalendarGridHeader">
        <tr>
          {weekDays.map((day, i) => (
            <th
              key={i}
              className="react-aria-CalendarHeaderCell"
              style={{ fontSize: '0.75rem', fontWeight: 'var(--ai-font-weight-semibold, 600)', color: 'var(--ai-color-text-muted)', padding: '0.25rem' }}
            >
              {day}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="react-aria-CalendarGridBody">
        {Array.from({ length: weeksInMonth }, (_, weekIndex) => (
          <tr key={weekIndex}>
            {state.getDatesInWeek(weekIndex, startDate).map((date, i) =>
              date ? <CalendarCellView key={i} date={date} state={state} startDate={startDate} range={range} /> : <td key={i} />,
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

type CellStates = {
  isSelected: boolean;
  isSelectionStart: boolean;
  isSelectionEnd: boolean;
  isToday: boolean;
  isDisabled: boolean;
  isOutsideMonth: boolean;
  isUnavailable: boolean;
};

const CalendarCellView: React.FC<{ date: CalendarDate; state: AnyCalendarState; startDate: CalendarDate; range: boolean }> = ({
  date,
  state,
  startDate,
  range,
}) => {
  const isOutsideMonth = state.visibleDuration.days || state.visibleDuration.weeks ? false : !isSameMonth(startDate, date);
  const ref = React.useRef<HTMLDivElement>(null);
  const { cellProps, buttonProps, formattedDate, ...states } = useCalendarCell({ date, isOutsideMonth }, state, ref);
  const { hoverProps, isHovered } = useHover({ isDisabled: states.isDisabled || states.isUnavailable });
  const { focusProps, isFocusVisible: focusVisible } = useFocusRing();
  const isFocusVisible = focusVisible && states.isFocused;
  const highlighted = 'highlightedRange' in state ? state.highlightedRange : null;
  const isSelectionStart = !!highlighted && isSameDay(date, highlighted.start);
  const isSelectionEnd = !!highlighted && isSameDay(date, highlighted.end);
  const today = isToday(date, state.timeZone);
  return (
    <td {...cellProps}>
      <div
        {...mergeProps(normalizeIcuProps(buttonProps, ARIA_STRINGS), focusProps, hoverProps)}
        ref={ref}
        data-focused={states.isFocused || undefined}
        data-hovered={isHovered || undefined}
        data-pressed={states.isPressed || undefined}
        data-unavailable={states.isUnavailable || undefined}
        data-disabled={states.isDisabled || undefined}
        data-focus-visible={isFocusVisible || undefined}
        data-outside-visible-range={states.isOutsideVisibleRange || undefined}
        data-outside-month={isOutsideMonth || undefined}
        data-selected={states.isSelected || undefined}
        data-selection-start={isSelectionStart || undefined}
        data-selection-end={isSelectionEnd || undefined}
        data-invalid={states.isInvalid || undefined}
        data-today={today || undefined}
        // Keyboard focus moves between cells with the arrow keys, so each
        // one needs the ring (the grid itself is never the focus target).
        className={focusRingClassName({ defaultClassName: 'react-aria-CalendarCell' })}
        style={cellStyle(range, { ...states, isSelectionStart, isSelectionEnd, isToday: today, isOutsideMonth })}
      >
        {formattedDate}
      </div>
    </td>
  );
};

function cellStyle(
  range: boolean,
  { isSelected, isSelectionStart, isSelectionEnd, isToday, isDisabled: cellDisabled, isOutsideMonth, isUnavailable }: CellStates,
): React.CSSProperties {
  // In a range, only the endpoints are "filled"; the span between
  // them is tinted. A single-date calendar's selection is always
  // its own endpoint.
  const isEndpoint = isSelected && (!range || isSelectionStart || isSelectionEnd);
  const isInSpan = range && isSelected && !isEndpoint;
  return {
    width: 'var(--ai-datepicker-cell-size)',
    height: 'var(--ai-datepicker-cell-size)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '0.8125rem',
    ...cornerRadius('var(--ai-radius-sm)'),
    cursor: cellDisabled || isUnavailable ? 'not-allowed' : 'pointer',
    opacity: isOutsideMonth ? 0.35 : cellDisabled ? 0.4 : 1,
    textDecoration: isUnavailable ? 'line-through' : 'none',
    background: isEndpoint ? 'var(--ai-color-primary)' : isInSpan ? 'var(--ai-color-surface-container)' : 'transparent',
    // --ai-color-on-primary is the theme's WCAG-computed text color
    // on the primary fill (paletteToCSSVariables emits it); the
    // #ffffff is only the fallback outside a mounted provider.
    color: isEndpoint ? 'var(--ai-color-on-primary)' : 'var(--ai-color-text)',
    // Issue #402: quaternary, not primary, for "today" -- "today"
    // and "selected" are already two different concepts (a ring
    // vs. a fill); giving them two distinct colors makes that
    // existing distinction clearer instead of using the same hue
    // for both. The selected date's own background above is
    // untouched -- selection identity stays primary everywhere.
    border: isToday && !isEndpoint ? 'thin solid var(--ai-color-quaternary)' : 'thin solid transparent',
  };
}
