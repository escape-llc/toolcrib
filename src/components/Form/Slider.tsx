'use client';

import React, { useContext, useEffect, useState } from 'react';
import { useFieldsetDisabled } from '../Fieldset/FieldsetContext';
import { Slider as BaseSlider } from '@base-ui/react/slider';
import { aiBus } from '../../eventBus/eventBus';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { getSparseVariables } from '../../theme/slice';
import { useInjectInteractionStyles } from '../../theme/interactionStyles';
import { useSeparation } from '../../theme/SurfaceContext';
import { FieldContext } from './FieldContext';
import { useOptionalFormContext } from './FormContext';
import { useFieldInvalid } from './useFieldInvalid';
import { useFieldDescribedBy } from './useFieldDescribedBy';
import { SliderThemeSlice, type SliderSliceState } from './SliderSlice';
import { sliderRootStyle, sliderControlStyle, sliderTrackStyle, sliderRangeStyle, sliderThumbStyle, type SliderOrientation } from './sliderStyles';

// The `orientation` prop's type, public through this file's barrel export
// (sliderStyles.ts itself stays internal).
export type { SliderOrientation };

/**
 * Props for the `<Slider>` range input control.
 *
 * Emits `slider:changed` events on the event bus.
 */
export interface SliderProps extends DataAttributes {
  /** Element id for the thumb. Auto-derived from `name` (or the inherited `<FormField>` name) if omitted. Inside a `<FormField label>`, the thumb's accessible name comes from that label via `aria-labelledby`. */
  id?: string;
  /** Field name. Auto-inherited from parent `<FormField>` if omitted. Used in event bus payloads. */
  name?: string;
  /** Controlled current value. */
  value?: number;
  /** Initial value (uncontrolled). @default 50 */
  defaultValue?: number;
  /** Minimum value. @default 0 */
  min?: number;
  /** Maximum value. @default 100 */
  max?: number;
  /** Step increment. @default 1 */
  step?: number;
  /** Change handler. Receives the new numeric value. */
  onChange?: (value: number) => void;
  /** If true, the slider is non-interactive. @default false */
  disabled?: boolean;
  /**
   * If true, `onChange`/`slider:changed` only fire once, when the drag
   * ends (or on a discrete keyboard step) — not continuously on every
   * tick while dragging. The thumb still tracks the pointer smoothly
   * either way (an internal buffer drives its visual position); this only
   * changes when the *consumer* is notified. Opt-in, not the default —
   * live per-tick updates are the right choice for most sliders (e.g. a
   * real-time value preview), including most of the Theme Designer's own
   * (color/timing values, which don't feed back into layout). It matters
   * for a specific narrower case: a slider whose value feeds back into
   * the page's own layout — the Theme Designer's Master Font Size above
   * all, since every `rem` value in the whole UI derives from it —  where
   * recalculating on every tick can resize or reposition the very slider
   * being dragged out from under the pointer mid-gesture, not just waste
   * a render. Deferring to release keeps the drag itself trackable
   * regardless of what the eventual committed value ends up changing.
   * @default false
   */
  commitOnRelease?: boolean;
  /**
   * Accessible name announced by screen readers. Only needed when this
   * `Slider` isn't inside a `<FormField label="...">` — the `<label
   * htmlFor>` that renders provides the accessible name already in that
   * case, the same way it does for `Input`/`Select`/`Combobox`.
   */
  'aria-label'?: string;
  /** Marks the control invalid, overriding the Form-derived state (touched + schema error). Also usable outside a `<Form>`. */
  'aria-invalid'?: boolean;
  /** Id of the element that names this control. Used instead of the inherited `<FormField>` label when set. */
  'aria-labelledby'?: string;
  /** Ids of elements that describe the control; merged with the field's helper text and error message. */
  'aria-describedby'?: string;
  /**
   * Direction of travel. A vertical slider fills the height of its container
   * (give the parent a height) and is 1.25rem wide; arrow keys follow the
   * orientation. @default 'horizontal'
   */
  orientation?: SliderOrientation;
  /**
   * Sets the thumb's spoken value (`aria-valuetext`) from its numeric value, for
   * when the number alone isn't what a screen reader should say, e.g. a unit:
   * `(v) => `${v}ms``. Without it the thumb announces the plain number.
   */
  getAriaValueText?: (value: number) => string;
  /** Per-instance overrides for track height, thumb size and shape, and detent ticks. */
  overrides?: Partial<SliderSliceState>;
}

/**
 * @manifest Range input control built on Base UI Slider
 * @manifestCategory Form Controls
 * @manifestStates default, focused, disabled, invalid
 * @manifestGuarantees form-contract
 */
export const Slider: React.FC<SliderProps> = ({
  id,
  name: propName,
  value: externalValue,
  defaultValue = 50,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  disabled: disabledProp = false,
  commitOnRelease = false,
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  orientation = 'horizontal',
  getAriaValueText,
  overrides,
  ...rest
}) => {
  const disabled = useFieldsetDisabled(disabledProp);
  const fieldCtx = useContext(FieldContext);
  const name = propName || fieldCtx.name || '';
  const isError = useFieldInvalid(name, ariaInvalid);
  const describedBy = useFieldDescribedBy(ariaDescribedBy, isError, name ? `${name}-error` : undefined);
  // Inside a Form the field's value is the controlled value, like every
  // other Form control: registered on mount, written on change (#880's
  // contract, src/__tests__/formControlContract.test.tsx).
  const formContext = useOptionalFormContext();
  const registerField = formContext?.registerField;
  const isFormBound = !!(name && formContext);
  useEffect(() => {
    if (name && registerField) registerField(name, defaultValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a seed is read once, like any default
  }, [name, registerField]);
  const formValue = isFormBound ? (formContext!.values[name] as number | undefined) : undefined;
  // Before the seed commits, formValue is undefined and the local buffer
  // (seeded from defaultValue) renders instead.
  const value = externalValue !== undefined ? externalValue : isFormBound ? formValue : undefined;
  const effectiveId = id ?? (name || undefined);
  // A local buffer, not just `value ?? defaultValue` read directly, is
  // what lets the thumb keep tracking the pointer smoothly during a drag
  // in commitOnRelease mode: the *external* `value` prop only advances
  // once the consumer's onChange fires (i.e. on release), so rendering
  // straight from it would freeze the thumb at the pre-drag position for
  // the whole gesture. Synced back to the external value below whenever
  // it changes from outside (e.g. a programmatic reset), just not on
  // every internal drag tick.
  const [localValue, setLocalValue] = useState(value !== undefined ? value : defaultValue);
  // Adjusted during render, not via a useEffect -- React's own documented
  // pattern for "sync state when a prop changes" (react.dev/learn/you-
  // might-not-need-an-effect#adjusting-some-state-when-a-prop-changes).
  // Calling setState here (not inside an effect) lets React apply it
  // before committing this render, avoiding the extra
  // render-then-effect-then-rerender cascade a useEffect version would
  // cause -- same external behavior (localValue tracks value), one fewer
  // render pass.
  const [prevValue, setPrevValue] = useState(value);
  if (value !== undefined && value !== prevValue) {
    setPrevValue(value);
    setLocalValue(value);
  }

  // Uncontrolled (no `value` prop) always renders from `localValue` --
  // controlled reads the external `value` directly UNLESS commitOnRelease
  // is deferring it (see that prop's own doc comment: the external value
  // only advances on release, so rendering straight from it mid-drag would
  // freeze the thumb, which is exactly what `localValue` exists to avoid).
  // Previously this read `defaultValue` (a fixed prop, never updated by a
  // drag) instead of `localValue` for the uncontrolled + !commitOnRelease
  // case -- the common case for a bare `<Slider defaultValue={...} />` --
  // so the thumb never visually moved even though onChange/aiBus fired
  // correctly on every tick (reported directly: "messages indicate the
  // value is changing" but nothing on screen does).
  const currentVal = commitOnRelease ? localValue : (value !== undefined ? value : localValue);
  const sliderVars = getSparseVariables(SliderThemeSlice, overrides ?? {});
  const separation = useSeparation();
  useInjectInteractionStyles();

  const commitValue = (newVal: number) => {
    if (isFormBound) {
      formContext!.setFieldValue(name, newVal);
      formContext!.setFieldTouched(name, true);
    }
    if (onChange) onChange(newVal);
    aiBus.emit('slider:changed', { name, value: newVal });
  };

  return (
    <BaseSlider.Root
      {...pickDataAttributes(rest)}
      value={currentVal}
      onValueChange={(val) => {
        // Always kept in sync, live, regardless of commitOnRelease -- it's
        // what the thumb's own position (currentVal, above) renders from
        // in every uncontrolled/deferred-commit case.
        setLocalValue(val);
        if (!commitOnRelease) {
          commitValue(val);
        }
      }}
      onValueCommitted={commitOnRelease ? (val) => commitValue(val) : undefined}
      min={min}
      max={max}
      step={step}
      orientation={orientation}
      disabled={disabled}
      style={sliderRootStyle(disabled, sliderVars, orientation)}
    >
      <BaseSlider.Control style={sliderControlStyle(disabled, orientation)}>
        <BaseSlider.Track style={sliderTrackStyle(isError, orientation, step > 0 ? (max - min) / step : undefined, separation)}>
          <BaseSlider.Indicator style={sliderRangeStyle(orientation)} />
          {/* The thumb wraps a real <input type="range">, which carries the
              name. Base UI generates that input's id, so a FormField's
              <label htmlFor> can't target it; the label names it through
              aria-labelledby instead (#701). */}
          <BaseSlider.Thumb
            id={effectiveId}
            aria-label={ariaLabel}
            aria-labelledby={ariaLabel ? undefined : (ariaLabelledBy ?? fieldCtx.labelId)}
            aria-invalid={isError || undefined}
            // The range input only carries native min/max, and Base UI sends
            // aria-* props to the thumb wrapper, not the input; state the range
            // in ARIA on the input itself (the element with role slider).
            inputRef={(el) => {
              el?.setAttribute('aria-valuemin', String(min));
              el?.setAttribute('aria-valuemax', String(max));
            }}
            // Points at the FormField error it's invalid for, like every other
            // control; spread in only when set (an explicit undefined would
            // override anything Base UI sets itself).
            {...(describedBy ? { 'aria-describedby': describedBy } : {})}
            // Base UI's thumb prop is (formattedValue, value, index); only
            // the numeric value is exposed. Spread only when set.
            {...(getAriaValueText ? { getAriaValueText: (_formatted: string, v: number) => getAriaValueText(v) } : {})}
            className="ai-focus-ring"
            style={sliderThumbStyle(disabled, orientation)}
          />
        </BaseSlider.Track>
      </BaseSlider.Control>
    </BaseSlider.Root>
  );
};
