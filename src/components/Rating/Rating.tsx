'use client';

import React, { type ReactNode, useContext } from 'react';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Radio } from '@base-ui/react/radio';
import { aiBus } from '../../eventBus/eventBus';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { useLocaleStrings } from '../Locale/LocaleContext';
import { getSparseVariables } from '../../theme/slice';
import { useInjectInteractionStyles } from '../../theme/interactionStyles';
import { FieldContext } from '../Form/FieldContext';
import { useFieldsetDisabled } from '../Fieldset/FieldsetContext';
import { useOptionalFormContext } from '../Form/FormContext';
import { useFieldInvalid, INVALID_COLOR } from '../Form/useFieldInvalid';
import { useFieldDescribedBy } from '../Form/useFieldDescribedBy';
import { RatingThemeSlice, type RatingSliceState } from './RatingSlice';

/** Props for the `<Rating>` star control. */
export interface RatingProps extends DataAttributes {
  /** Field name included in emitted `rating:changed` events. Not a visible or accessible label -- see `aria-label`. */
  name?: string;
  /**
   * Accessible name for the control's radiogroup, for a screen-reader user
   * who otherwise has no visual context for what's being rated (e.g. no
   * external heading/label already associated with it). `name` is never
   * used for this -- it's an internal field identifier for emitted events,
   * not human-readable text.
   * @default 'Rating'
   */
  'aria-label'?: string;
  /** Marks the control invalid, overriding the Form-derived state (touched + schema error). Also usable outside a `<Form>`. */
  'aria-invalid'?: boolean;
  /** Ids of elements that describe the control; merged with the field's helper text and error message. */
  'aria-describedby'?: string;
  /** Controlled value. */
  value?: number;
  /** Initial value (uncontrolled). @default 0 */
  defaultValue?: number;
  /** Change handler. Receives the newly selected whole-number rating. Not called in `readOnly` mode. */
  onChange?: (value: number) => void;
  /** Number of icons. @default 5 */
  max?: number;
  /** Icon rendered for a filled position. @default a star glyph */
  icon?: ReactNode;
  /**
   * Renders a non-interactive display instead of a collecting control —
   * for showing an existing (possibly fractional, e.g. an average) rating
   * rather than gathering one. `value` may be fractional in this mode; the
   * icon at a fractional position renders partially filled.
   * @default false
   */
  readOnly?: boolean;
  /** If true, the stars can't be changed. Also set by an enclosing `<Fieldset disabled>`. @default false */
  disabled?: boolean;
  /** Per-instance overrides for icon size and gap. */
  overrides?: Partial<RatingSliceState>;
}

const DEFAULT_ICON = '★';

/**
 * @manifest Star rating control built on a Base UI radio group, or a read-only fractional-fill display
 * @manifestCategory Form Controls
 * @manifestStates default, focused, disabled, invalid, read-only
 * @manifestGuarantees form-contract
 * @manifestAntiPatternAvoid Build a row of clickable star `<span>`s with manual hover/click state for a rating input
 * @manifestAntiPatternInstead Use `<Rating>` — built on a Base UI radio group, inherits real keyboard operability and `aria-checked` semantics instead of approximating them
 * @manifestAntiPatternDetect Grep for a row of star characters or icons mapped from an array with hover/click state; read each match
 */
export const Rating: React.FC<RatingProps> = ({
  name: propName,
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  value: externalValue,
  defaultValue = 0,
  onChange,
  max = 5,
  icon,
  readOnly = false,
  disabled: disabledProp = false,
  overrides,
  ...rest
}) => {
  const disabled = useFieldsetDisabled(disabledProp);
  const strings = useLocaleStrings().rating;
  const fieldCtx = useContext(FieldContext);
  const name = propName || fieldCtx.name || undefined;
  const isError = useFieldInvalid(name, ariaInvalid);
  const describedBy = useFieldDescribedBy(ariaDescribedBy, isError, name ? `${name}-error` : undefined);
  const [internalValue, setInternalValue] = React.useState(defaultValue);
  // Bound to its Form field like every other Form control (a read-only
  // display isn't an input, so it stays out of the Form).
  const formContext = useOptionalFormContext();
  const registerField = formContext?.registerField;
  const isFormBound = !!(name && formContext && !readOnly);
  React.useEffect(() => {
    if (name && registerField && !readOnly) registerField(name, defaultValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a seed is read once, like any default
  }, [name, registerField]);
  const formValue = isFormBound ? (formContext!.values[name!] as number | undefined) : undefined;
  const isControlled = externalValue !== undefined || isFormBound;
  const value = externalValue !== undefined ? externalValue : isFormBound ? formValue ?? internalValue : internalValue;
  const ratingVars = getSparseVariables(RatingThemeSlice, overrides ?? {});
  useInjectInteractionStyles();

  const handleChange = (val: unknown) => {
    const numeric = Number(val);
    if (!isControlled) setInternalValue(numeric);
    if (isFormBound) {
      formContext!.setFieldValue(name!, numeric);
      formContext!.setFieldTouched(name!, true);
    }
    onChange?.(numeric);
    aiBus.emit('rating:changed', { name, value: numeric });
  };

  const iconStyle: React.CSSProperties = {
    width: 'var(--ai-rating-icon-size, 1.375rem)',
    height: 'var(--ai-rating-icon-size, 1.375rem)',
    fontSize: 'var(--ai-rating-icon-size, 1.375rem)',
    lineHeight: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };

  if (readOnly) {
    return (
      <div
        {...pickDataAttributes(rest)}
        role="img"
        aria-label={strings.outOf(value, max)}
        style={{ display: 'inline-flex', gap: 'var(--ai-rating-gap, 0.125rem)', ...ratingVars }}
      >
        {Array.from({ length: max }, (_, i) => {
          // Position i (0-indexed) is fully filled once `value` reaches
          // i + 1; between i and i + 1 it's partially filled, clipped via
          // an absolutely-positioned overlay rather than a CSS mask, since
          // mask-image support isn't guaranteed for arbitrary custom `icon`
          // content the way clip-path on a wrapping box is.
          const fillFraction = Math.max(0, Math.min(1, value - i));
          return (
            <span key={i} style={{ ...iconStyle, position: 'relative', color: 'var(--ai-border, #d1d5db)' }}>
              <span aria-hidden="true">{icon ?? DEFAULT_ICON}</span>
              {fillFraction > 0 && (
                <span
                  aria-hidden="true"
                  style={{
                    ...iconStyle,
                    position: 'absolute',
                    inset: 0,
                    overflow: 'hidden',
                    width: `${fillFraction * 100}%`,
                    color: 'var(--ai-color-primary, #3b82f6)',
                  }}
                >
                  {icon ?? DEFAULT_ICON}
                </span>
              )}
            </span>
          );
        })}
      </div>
    );
  }

  return (
    <RadioGroup
      {...pickDataAttributes(rest)}
      value={String(value)}
      onValueChange={handleChange}
      disabled={disabled}
      className="ai-focus-ring"
      // Named by the FormField label when there is one, as other controls are.
      aria-label={ariaLabel ?? (fieldCtx.labelId ? undefined : strings.label)}
      aria-labelledby={ariaLabel ? undefined : fieldCtx.labelId}
      aria-invalid={isError || undefined}
      aria-describedby={describedBy}
      style={{ display: 'inline-flex', gap: 'var(--ai-rating-gap, 0.125rem)', outline: 'none', ...ratingVars }}
    >
      {Array.from({ length: max }, (_, i) => {
        const position = i + 1;
        const isFilled = position <= value;
        return (
          <Radio.Root
            key={position}
            value={String(position)}
            aria-label={strings.starCount(position)}
            className="ai-focus-ring"
            style={{
              all: 'unset',
              ...iconStyle,
              cursor: disabled ? 'not-allowed' : 'pointer',
              opacity: disabled ? 0.5 : 1,
              color: isFilled ? 'var(--ai-color-primary, #3b82f6)' : isError ? INVALID_COLOR : 'var(--ai-border, #d1d5db)',
              // No inline transition -- .ai-focus-ring's own shared rule
              // (interactionStyles.ts) already covers color and is
              // !important, so this (like the `all: 'unset'` above) would
              // be silently discarded outright, not just redundant
              // (issue #411).
            }}
          >
            {icon ?? DEFAULT_ICON}
          </Radio.Root>
        );
      })}
    </RadioGroup>
  );
};
