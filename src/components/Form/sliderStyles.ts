import type React from 'react';
import { INVALID_COLOR } from './useFieldInvalid';
import { controlBorderColor } from '../../theme/SurfaceContext';
import { cornerRadius } from '../../theme/ruleReads';
import type { Separation } from '../../theme/defaultParameters';

// Shared by Slider and RangeSlider so the two render identically -- a
// single-thumb and a two-thumb slider side by side in the same form must
// not drift apart in track height, fill color, or thumb shape. The style
// functions are internal, not public API, so this file is not tagged
// @barrelExport. `SliderOrientation` is public (it's the type of the
// `orientation` prop) and reaches `#toolcrib` through Slider.tsx's re-export.

export type SliderOrientation = 'horizontal' | 'vertical';

/** `vars` is a slice's CSS-custom-property map (`getSparseVariables`'s result), spread last so a per-instance override wins. */
export function sliderRootStyle(disabled: boolean, vars: object, orientation: SliderOrientation = 'horizontal'): React.CSSProperties {
  return {
    ...(orientation === 'vertical' ? { height: '100%' } : { width: '100%' }),
    opacity: disabled ? 0.6 : 1,
    ...vars,
  };
}

/** The pointer area (Base UI's `Slider.Control`): the whole row a press or drag lands on, not just the thin track. */
export function sliderControlStyle(disabled: boolean, orientation: SliderOrientation = 'horizontal'): React.CSSProperties {
  const vertical = orientation === 'vertical';
  return {
    position: 'relative',
    display: 'flex',
    flexDirection: vertical ? 'column' : 'row',
    alignItems: 'center',
    userSelect: 'none',
    touchAction: 'none',
    ...(vertical ? { height: '100%', width: '1.25rem' } : { width: '100%', height: '1.25rem' }),
    cursor: disabled ? 'not-allowed' : 'pointer',
  };
}

/**
 * The track, with an error ring when the slider is invalid (the thumb's focus
 * ring owns `outline`). `detents` is (max − min) / step, unrounded: with the
 * slice's `detents` on and a whole number of steps up to 32, a tick is drawn
 * at every step (behind the fill), the way a stepped fader shows its positions.
 */
export function sliderTrackStyle(invalid: boolean, orientation: SliderOrientation = 'horizontal', detents?: number, separation: Separation = 'border'): React.CSSProperties {
  const vertical = orientation === 'vertical';
  const tick = 'var(--ai-slider-detents, transparent)';
  // `detents` is the raw (max - min) / step. Only a whole number of steps gets
  // ticks: a repeating gradient spaces them evenly, so a range that isn't a
  // multiple of the step (0–10 by 3) would put ticks where the thumb can't
  // stop. The tolerance absorbs float error (0.3 / 0.1 = 2.9999999999999996).
  const steps = detents === undefined ? undefined : Math.round(detents);
  const whole = steps !== undefined && Math.abs((detents as number) - steps) < 1e-9;
  const ticks = whole && steps >= 2 && steps <= 32
    ? `repeating-linear-gradient(${vertical ? 'to top' : 'to right'}, ${tick} 0 0.0625rem, transparent 0.0625rem calc((100% - 0.0625rem) / ${steps}))`
    : undefined;
  return {
    // Longhands only, and backgroundImage always set: a `background` shorthand
    // plus a sometimes-present `backgroundImage` makes React warn (and can
    // leave a stale image) when detents toggle on a live slider.
    // In surface mode the track reads the domain's 3:1 `input-border`, like every control outline.
    backgroundColor: controlBorderColor(separation, '#d1d5db'),
    backgroundImage: ticks ?? 'none',
    position: 'relative',
    flexGrow: 1,
    ...cornerRadius('var(--ai-radius-lg)'),
    ...(vertical ? { width:'var(--ai-slider-track-height)' } : { height: 'var(--ai-slider-track-height)' }),
    ...(invalid ? { boxShadow: `0 0 0 0.125rem ${INVALID_COLOR}` } : {}),
  };
}

export function sliderRangeStyle(orientation: SliderOrientation = 'horizontal'): React.CSSProperties {
  return {
    position: 'absolute',
    background: 'var(--ai-color-primary, #3b82f6)',
    ...cornerRadius('var(--ai-radius-lg)'),
    ...(orientation === 'vertical' ? { width: '100%' } : { height: '100%' }),
  };
}

// No position/offset here: Base UI positions the thumb itself (absolute,
// inset along the track, translated -50% to center on the value).
// Width is across the track and height along it for a horizontal slider;
// a vertical slider swaps them, and takes the face whose centre line runs
// across the track (see SliderSlice's `thumbShape`).
export function sliderThumbStyle(disabled: boolean, orientation: SliderOrientation = 'horizontal'): React.CSSProperties {
  const vertical = orientation === 'vertical';
  return {
    display: 'block',
    boxSizing: 'border-box',
    width: vertical ? 'var(--ai-slider-thumb-height)' : 'var(--ai-slider-thumb-width)',
    height: vertical ? 'var(--ai-slider-thumb-width)' : 'var(--ai-slider-thumb-height)',
    background: vertical ? 'var(--ai-slider-thumb-face-vertical, var(--ai-color-surface, #ffffff))' : 'var(--ai-slider-thumb-face, var(--ai-color-surface, #ffffff))',
    border: '0.125rem solid var(--ai-color-primary, #3b82f6)',
    ...cornerRadius('var(--ai-slider-thumb-radius, 50%)'),
    boxShadow: 'var(--ai-shadow-sm)',
    cursor: disabled ? 'not-allowed' : 'pointer',
  };
}
