'use client';

import React, { useContext } from 'react';
import { DateFieldStateContext } from 'react-aria-components/DateField';
import { TimeFieldStateContext } from 'react-aria-components/TimeField';
import { useDateSegment } from 'react-aria/useDateField';
import { useFocusRing } from 'react-aria/useFocusRing';
import { useHover } from 'react-aria/useHover';
import { mergeProps } from 'react-aria/mergeProps';
import { dateSegmentClassName } from './focusRing';
import { normalizeIcuWhitespace } from './icuWhitespace';

type SegmentArg = Parameters<typeof useDateSegment>[0];
type StateArg = Parameters<typeof useDateSegment>[1];

/**
 * One editable segment of a `<TimeField>`, `<DatePicker>` or `<DateRangePicker>`, built on React Aria's `useDateSegment` instead of its `DateSegment`
 * component so the strings it formats from `Intl` (the literal text and `aria-valuetext`) go through one
 * whitespace normaliser. Node and browser ICU disagree on those spaces, which broke hydration (#1305, #1351).
 */
export const DateTimeSegment: React.FC<{ segment: SegmentArg }> = ({ segment }) => {
  const dateState = useContext(DateFieldStateContext);
  const timeState = useContext(TimeFieldStateContext);
  const state = (dateState ?? timeState) as StateArg;
  const ref = React.useRef<HTMLSpanElement>(null);
  const { segmentProps } = useDateSegment(segment, state, ref);
  const { focusProps, isFocused, isFocusVisible } = useFocusRing();
  const { hoverProps, isHovered } = useHover({ isDisabled: state.isDisabled || segment.type === 'literal' });

  const aria: Record<string, unknown> = {};
  for (const key of ['aria-valuetext', 'aria-label'] as const) {
    const v = segmentProps[key];
    if (typeof v === 'string') aria[key] = normalizeIcuWhitespace(v);
  }

  return (
    <span
      {...mergeProps(segmentProps, focusProps, hoverProps)}
      {...aria}
      style={segmentProps.style}
      ref={ref}
      className={dateSegmentClassName({ defaultClassName: 'react-aria-DateSegment' })}
      data-placeholder={segment.isPlaceholder || undefined}
      data-invalid={state.isInvalid || undefined}
      data-readonly={state.isReadOnly || undefined}
      data-disabled={state.isDisabled || undefined}
      data-type={segment.type}
      data-hovered={isHovered || undefined}
      data-focused={isFocused || undefined}
      data-focus-visible={isFocusVisible || undefined}
    >
      {/* ICU disagrees on the space before AM/PM (U+202F vs U+0020), so a literal renders one fixed
          non-collapsing space on server and client alike (#1305). */}
      {segment.type === 'literal' ? normalizeIcuWhitespace(segment.text) : segment.text}
    </span>
  );
};
