import { getAi } from './testUtils/aiTestId';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CalendarDate } from '@internationalized/date';
import { DatePicker } from '../components/DatePicker/DatePicker';
import { Modal } from '../components/Overlay/Modal';
import { UIGroup } from '../components/UIGroup/UIGroup';
import { aiBus } from '../eventBus/eventBus';
import { actAndSettle } from './testUtils/overlay';
import { readStyle } from './testUtils/ruleReads';

function openCalendar() {
  return actAndSettle(() => {
    fireEvent.click(screen.getByLabelText('Open calendar'));
  });
}

function getDayCell(container: HTMLElement, day: number): HTMLElement {
  const cells = Array.from(container.querySelectorAll('[role="button"].react-aria-CalendarCell'));
  const match = cells.find(cell => cell.textContent === String(day));
  if (!match) throw new Error(`No visible day cell found for ${day}`);
  return match as HTMLElement;
}

describe('DatePicker', () => {
  it('renders a label and the calendar-toggle button, with the calendar closed by default', () => {
    render(<DatePicker name="meetingDate" label="Meeting date" />);
    expect(screen.getByText('Meeting date')).toBeInTheDocument();
    expect(screen.getByLabelText('Open calendar')).toBeInTheDocument();
    expect(document.querySelector('.react-aria-Calendar')).not.toBeInTheDocument();
  });

  // Regression test: reported directly (a real browser trace, Chromium and
  // WebKit both) -- Tab correctly moved focus onto this button, but
  // `all: 'unset'` reset its outline to invisible with nothing to replace
  // it, so a keyboard user tabbing here saw no indicator at all.
  it('the calendar-toggle button has a real focus indicator, surviving its own all: unset reset', () => {
    render(<DatePicker name="meetingDate" label="Meeting date" />);
    expect(screen.getByLabelText('Open calendar').className).toContain('ai-focus-ring');
  });

  it('opens the calendar via the toggle button, hosted in <Popup> (not a react-aria-components Popover)', async () => {
    render(<DatePicker name="meetingDate" aria-label="Meeting date" defaultValue={new CalendarDate(2026, 3, 15)} />);
    await openCalendar();
    const calendar = document.querySelector('.react-aria-Calendar');
    expect(calendar).toBeInTheDocument();
    // Confirms the calendar is inside *our* overlay primitive's popup, not
    // react-aria-components' own Popover.
    expect(calendar!.closest('.ai-popup-content')).not.toBeNull();
  });

  it('selects a date, closes the calendar, and calls onChange with a CalendarDate', async () => {
    const onChange = vi.fn();
    render(<DatePicker name="meetingDate" aria-label="Meeting date" defaultValue={new CalendarDate(2026, 3, 15)} onChange={onChange} />);
    await openCalendar();

    const grid = document.querySelector('.react-aria-Calendar') as HTMLElement;
    await actAndSettle(() => {
      fireEvent.click(getDayCell(grid, 20));
    });

    expect(onChange).toHaveBeenCalled();
    const emitted = onChange.mock.calls[0][0];
    expect(emitted).toBeInstanceOf(CalendarDate);
    expect(emitted.day).toBe(20);
    expect(document.querySelector('.react-aria-Calendar')).not.toBeInTheDocument();
    // The field's own segments must actually reflect the new selection, not
    // just fire onChange -- assert on the displayed value too, not only the
    // callback. See the standalone-defaultValue regression test below for
    // why this distinction matters.
    expect(document.querySelector('[data-type="day"]')).toHaveTextContent('20');
  });

  // Regression: a standalone <DatePicker defaultValue={...}> (no Form
  // ancestor, no `value` prop) has no live source that ever re-feeds the
  // date back into the field after an edit -- passing `defaultValue`
  // through the `value` prop (the previous implementation) made the field
  // look controlled from the very first render, so React Aria's own
  // internal state update on each keyboard edit was silently discarded and
  // the segment snapped back to the original `defaultValue` every time.
  // Found live in the demo app: the field could never be edited via the
  // keyboard at all. This drives the actual DateInput segment, not the
  // calendar grid, and asserts on the segment's own displayed text
  // afterward -- exactly the assertion the previous "selects a date..."
  // test above never made, which is why this regressed silently.
  it('is keyboard-editable via its own segments when only defaultValue is set (no Form ancestor, no value prop)', () => {
    render(<DatePicker name="meetingDate" aria-label="Meeting date" defaultValue={new CalendarDate(2026, 3, 15)} />);
    const daySegment = document.querySelector('[data-type="day"]') as HTMLElement;
    expect(daySegment).toHaveTextContent('15');

    act(() => {
      daySegment.focus();
      fireEvent.keyDown(daySegment, { key: 'ArrowUp' });
    });
    expect(daySegment).toHaveTextContent('16');

    act(() => {
      fireEvent.keyDown(daySegment, { key: 'ArrowUp' });
    });
    expect(daySegment).toHaveTextContent('17');
  });

  it('emits datepicker:changed with an ISO date string', async () => {
    const changedFn = vi.fn();
    const unsub = aiBus.on('datepicker:changed', changedFn);
    render(<DatePicker name="meetingDate" aria-label="Meeting date" defaultValue={new CalendarDate(2026, 3, 15)} />);
    await openCalendar();
    const grid = document.querySelector('.react-aria-Calendar') as HTMLElement;
    await actAndSettle(() => {
      fireEvent.click(getDayCell(grid, 20));
    });
    expect(changedFn).toHaveBeenLastCalledWith({ name: 'meetingDate', value: '2026-03-20' });
    unsub();
  });

  // The doc's own Shell/Content acceptance test: open a DatePicker inside a
  // Modal, press Escape once, confirm only the calendar popover closes --
  // proving Popup (not react-aria-components' own Escape handling) owns
  // the calendar's dismissal, so it doesn't compound with Modal's.
  it('pressing Escape once with the calendar open closes only the calendar, not an enclosing Modal', async () => {
    render(
      <Modal isOpen>
        <DatePicker name="meetingDate" aria-label="Meeting date" defaultValue={new CalendarDate(2026, 3, 15)} />
      </Modal>
    );
    expect(getAi('modal-container')).toBeInTheDocument();

    await openCalendar();
    expect(document.querySelector('.react-aria-Calendar')).toBeInTheDocument();

    await actAndSettle(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(document.querySelector('.react-aria-Calendar')).not.toBeInTheDocument();
    // Whether the Modal also asked to close isn't checkable here: jsdom
    // doesn't move focus into a popover nested in a Base UI dialog, so it
    // can't tell which overlay is topmost. e2e/nested-overlay-escape.spec.ts
    // checks that in a real browser.
    expect(getAi('modal-container')).toBeInTheDocument();
  });

  it('disables dates outside minValue/maxValue', async () => {
    render(
      <DatePicker
        name="meetingDate"
        aria-label="Meeting date"
        defaultValue={new CalendarDate(2026, 3, 15)}
        minValue={new CalendarDate(2026, 3, 10)}
        maxValue={new CalendarDate(2026, 3, 20)}
      />
    );
    await openCalendar();
    const grid = document.querySelector('.react-aria-Calendar') as HTMLElement;
    expect(getDayCell(grid, 25)).toHaveAttribute('aria-disabled', 'true');
  });

  it('applies aria-label when no visible label is given -- the gap that let React Aria log its own "you must specify an aria-label" warning', () => {
    render(<DatePicker name="meetingDate" aria-label="Meeting date" />);
    expect(document.querySelector('[aria-label="Meeting date"]')).toBeInTheDocument();
    expect(screen.queryByText('Meeting date')).not.toBeInTheDocument(); // no visible <Label> rendered
  });

  it('ignores aria-label once a visible label is set, so the two can never disagree', () => {
    render(<DatePicker name="meetingDate" label="Meeting date" aria-label="Something else" />);
    expect(document.querySelector('[aria-label="Something else"]')).not.toBeInTheDocument();
  });

  // "components should integrate seamlessly inside ui group with outer
  // border squaring" -- same jsdom-observable-inline-style convention as
  // UIGroup.test.tsx's own "automatic corner-squaring via context" suite.
  describe('UIGroup awareness', () => {
    it('squares its field group corners as an ambient UIGroup member', () => {
      render(
        <UIGroup>
          <DatePicker name="meetingDate" aria-label="Meeting date" />
          <button>Clear</button>
        </UIGroup>
      );
      const group = document.querySelector('.react-aria-Group') as HTMLElement;
      // First/leading member -- squares its own trailing (right) side only.
      expect(readStyle(group).borderTopRightRadius).toBe('0px');
      expect(readStyle(group).borderBottomRightRadius).toBe('0px');
      expect(readStyle(group).borderTopLeftRadius).not.toBe('0px');
    });

    it('lets an explicit squareCorners prop win over the automatic UIGroup value', () => {
      render(<DatePicker name="meetingDate" aria-label="Meeting date" squareCorners="all" />);
      const group = document.querySelector('.react-aria-Group') as HTMLElement;
      expect(readStyle(group).borderTopLeftRadius).toBe('0px');
      expect(readStyle(group).borderTopRightRadius).toBe('0px');
    });
  });
});
