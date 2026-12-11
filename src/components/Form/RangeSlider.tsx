'use client';

import React, { useContext, useEffect, useId, useState } from 'react';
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
import { useLocaleStrings } from '../Locale/LocaleContext';

/**
 * Props for the `<RangeSlider>` two-thumb range control.
 *
 * Emits `rangeslider:changed` events on the event bus. A separate component
 * (and channel) from `<Slider>` rather than a `number | [number, number]`
 * overload, so neither component's value type, nor `slider:changed`'s
 * payload, has to be narrowed by every consumer.
 */
export interface RangeSliderProps extends DataAttributes {
  /** Element id, applied to the lower thumb. Auto-derived from `name` (or the inherited `<FormField>` name) if omitted. Each thumb is named through `aria-labelledby` (see `aria-label`). */
  id?: string;
  /** Field name. Auto-inherited from parent `<FormField>` if omitted. Used in event bus payloads. */
  name?: string;
  /** Controlled `[lower, upper]` value. */
  value?: [number, number];
  /** Initial `[lower, upper]` value (uncontrolled). @default [min, max] */
  defaultValue?: [number, number];
  /** Minimum value. @default 0 */
  min?: number;
  /** Maximum value. @default 100 */
  max?: number;
  /** Step increment. @default 1 */
  step?: number;
  /** Minimum number of `step`s the two thumbs must stay apart. `0` lets them meet. @default 0 */
  minStepsBetweenThumbs?: number;
  /** Change handler. Receives the new `[lower, upper]` value. */
  onChange?: (value: [number, number]) => void;
  /** If true, the slider is non-interactive. @default false */
  disabled?: boolean;
  /** Same as `<Slider>`'s `commitOnRelease`: notify only when a drag ends (or on a discrete keyboard step), while the thumbs still track the pointer. @default false */
  commitOnRelease?: boolean;
  /**
   * Accessible name for the control as a whole. Only needed outside a
   * `<FormField label="...">`. Each thumb's name combines this (or the
   * FormField's label) with its own suffix — "Price, Minimum" / "Price,
   * Maximum" — since two thumbs can't share one `<label htmlFor>`.
   */
  'aria-label'?: string;
  /** Marks the control invalid, overriding the Form-derived state (touched + schema error). Also usable outside a `<Form>`. */
  'aria-invalid'?: boolean;
  /** Ids of elements that describe the control; merged with the field's helper text and error message. Applied to both thumbs. */
  'aria-describedby'?: string;
  /** Per-thumb name suffixes. @default the locale's `rangeSlider.minimum` / `rangeSlider.maximum` */
  thumbLabels?: [string, string];
  /**
   * Direction of travel. A vertical slider fills the height of its container
   * (give the parent a height) and is 1.25rem wide; arrow keys follow the
   * orientation. @default 'horizontal'
   */
  orientation?: SliderOrientation;
  /**
   * Sets each thumb's spoken value (`aria-valuetext`) from its numeric value and
   * index (0 = lower, 1 = upper), e.g. to add a unit: `(v) => `$${v}``.
   * Without it each thumb announces the plain number.
   */
  getAriaValueText?: (value: number, index: number) => string;
  /** Per-instance overrides for track height, thumb size and shape, and detent ticks. Shared with `<Slider>`. */
  overrides?: Partial<SliderSliceState>;
}

const sameRange = (a: [number, number] | undefined, b: [number, number] | undefined) =>
  a === b || (!!a && !!b && a[0] === b[0] && a[1] === b[1]);

/**
 * @manifest Two-thumb range control (lower/upper bound) built on Base UI Slider, styled identically to Slider
 * @manifestCategory Form Controls
 * @manifestStates default, focused, disabled, invalid
 * @manifestGuarantees form-contract
 */
export const RangeSlider: React.FC<RangeSliderProps> = ({
  id,
  name: propName,
  value: externalValue,
  min = 0,
  max = 100,
  defaultValue,
  step = 1,
  minStepsBetweenThumbs = 0,
  onChange,
  disabled: disabledProp = false,
  commitOnRelease = false,
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  thumbLabels,
  orientation = 'horizontal',
  getAriaValueText,
  overrides,
  ...rest
}) => {
  const disabled = useFieldsetDisabled(disabledProp);
  const fieldCtx = useContext(FieldContext);
  const name = propName || fieldCtx.name || '';
  const isError = useFieldInvalid(name, ariaInvalid);
  // Bound to its Form field like Slider (see there).
  const formContext = useOptionalFormContext();
  const registerField = formContext?.registerField;
  const isFormBound = !!(name && formContext);
  useEffect(() => {
    if (name && registerField) registerField(name, defaultValue ?? [min, max]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a seed is read once, like any default
  }, [name, registerField]);
  const formValue = isFormBound ? (formContext!.values[name] as [number, number] | undefined) : undefined;
  // Before the seed commits, formValue is undefined and the local buffer renders.
  const value = externalValue !== undefined ? externalValue : isFormBound ? formValue : undefined;
  const effectiveId = id ?? (name || undefined);
  const strings = useLocaleStrings().rangeSlider;
  const [lowerLabel, upperLabel] = thumbLabels ?? [strings.minimum, strings.maximum];
  const baseId = useId();

  // Same local-buffer + render-time prop sync as Slider (see its comments):
  // the buffer keeps the thumbs tracking the pointer in commitOnRelease
  // mode. Compared by content, not identity -- a consumer passing a fresh
  // `[a, b]` literal every render must not re-trigger the sync forever.
  const [localValue, setLocalValue] = useState<[number, number]>(value ?? defaultValue ?? [min, max]);
  const [prevValue, setPrevValue] = useState(value);
  if (value !== undefined && !sameRange(value, prevValue)) {
    setPrevValue(value);
    setLocalValue(value);
  }
  const currentVal = commitOnRelease ? localValue : (value ?? localValue);
  const sliderVars = getSparseVariables(SliderThemeSlice, overrides ?? {});
  const separation = useSeparation();
  useInjectInteractionStyles();

  // Each thumb points at the FormField error it's invalid for (see Slider).
  const mergedDescribedBy = useFieldDescribedBy(ariaDescribedBy, isError, name ? `${name}-error` : undefined);
  const describedBy = mergedDescribedBy ? { 'aria-describedby': mergedDescribedBy } : {};
  // Spread only when set: an explicit undefined would override Base UI's own.
  const valueText = getAriaValueText
    ? { getAriaValueText: (_formatted: string, v: number, i: number) => getAriaValueText(v, i) }
    : {};

  const commitValue = (newVal: [number, number]) => {
    if (isFormBound) {
      formContext!.setFieldValue(name, newVal);
      formContext!.setFieldTouched(name, true);
    }
    if (onChange) onChange(newVal);
    aiBus.emit('rangeslider:changed', { name, value: newVal });
  };

  // aria-labelledby = [control name source] + [this thumb's suffix]. The
  // name source is the FormField's real label when there is one, else a
  // hidden span carrying `ariaLabel`, else nothing (suffix alone).
  // `hidden` elements are still valid aria-labelledby targets.
  const nameSourceId = fieldCtx.labelId ?? (ariaLabel ? `${baseId}-name` : undefined);
  const labelledBy = (suffixId: string) => [nameSourceId, suffixId].filter(Boolean).join(' ');

  return (
    <>
      {!fieldCtx.labelId && ariaLabel && <span id={`${baseId}-name`} hidden>{ariaLabel}</span>}
      <span id={`${baseId}-lower`} hidden>{lowerLabel}</span>
      <span id={`${baseId}-upper`} hidden>{upperLabel}</span>
      <BaseSlider.Root
        {...pickDataAttributes(rest)}
        value={currentVal}
        onValueChange={(vals) => {
          const next: [number, number] = [vals[0], vals[1]];
          setLocalValue(next);
          if (!commitOnRelease) commitValue(next);
        }}
        onValueCommitted={commitOnRelease ? (vals) => commitValue([vals[0], vals[1]]) : undefined}
        min={min}
        max={max}
        step={step}
        minStepsBetweenValues={minStepsBetweenThumbs}
        orientation={orientation}
        disabled={disabled}
        style={sliderRootStyle(disabled, sliderVars, orientation)}
      >
        <BaseSlider.Control style={sliderControlStyle(disabled, orientation)}>
          <BaseSlider.Track style={sliderTrackStyle(isError, orientation, step > 0 ? (max - min) / step : undefined, separation)}>
            <BaseSlider.Indicator style={sliderRangeStyle(orientation)} />
            {/* index: required for a multi-thumb slider to render on the server. */}
            <BaseSlider.Thumb
              index={0}
              id={effectiveId}
              aria-labelledby={labelledBy(`${baseId}-lower`)}
              aria-invalid={isError || undefined}
              {...describedBy}
              {...valueText}
              className="ai-focus-ring"
              style={sliderThumbStyle(disabled, orientation)}
            />
            <BaseSlider.Thumb
              index={1}
              aria-labelledby={labelledBy(`${baseId}-upper`)}
              aria-invalid={isError || undefined}
              {...describedBy}
              {...valueText}
              className="ai-focus-ring"
              style={sliderThumbStyle(disabled, orientation)}
            />
          </BaseSlider.Track>
        </BaseSlider.Control>
      </BaseSlider.Root>
    </>
  );
};
