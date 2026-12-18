'use client';

import React, { useEffect } from 'react';
import { Progress as BaseProgress } from '@base-ui/react/progress';
import { aiBus } from '../../eventBus/eventBus';
import { useResolvedSubtheme } from '../../theme/useSliceOverrides';
import { useInstanceScopedOverrides } from '../../theme/instanceScope';
import { type DataAttributes, pickDataAttributes } from '../../theme/safeProps';
import { cornerRadius } from '../../theme/ruleReads';
import { resolveSubtheme, type SubthemeName } from '../../theme/subtheme';
import { progressGrouped, type ProgressSlicePatch } from './ProgressSlice';

/**
 * Props for the `<Progress>` bar.
 *
 * Purely controlled by `value` — there's no internal state to drive it, so
 * it emits `progress:changed` whenever `value`/`max` change rather than in
 * response to any user interaction of its own.
 */
export interface ProgressProps extends DataAttributes {
  /** Unique identifier included in emitted `progress:changed` events. */
  id?: string;
  /**
   * Accessible name for the underlying `role="progressbar"` element.
   * Required, not optional: unlike a `<button>`, a progressbar has no
   * visible text content ARIA can derive a name from, and unlike
   * `Slider`/`Input`, Progress has no `FormField`/`htmlFor` fallback
   * labeling path — there is no case where omitting this yields a real,
   * correctly-named instance.
   */
  'aria-label': string;
  /** Current progress value, between 0 and `max`. */
  value: number;
  /** Value representing 100% completion. @default 100 */
  max?: number;
  /** Bar thickness. @default 'md' */
  size?: 'sm' | 'md' | 'lg';
  /** Apply a subtheme colour. Falls back to the nearest `<StyleDomainProvider>`'s if omitted. */
  subtheme?: SubthemeName;
  /** Per-instance override for the track's corner shape. */
  overrides?: ProgressSlicePatch;
}

const SIZE_HEIGHT: Record<NonNullable<ProgressProps['size']>, string> = {
  sm: '0.375rem',
  md: '0.5rem',
  lg: '0.75rem',
};

/**
 * @manifest Determinate progress bar
 * @manifestCategory Data Display
 */
export const Progress: React.FC<ProgressProps> = ({
  id,
  'aria-label': ariaLabel,
  value,
  max = 100,
  size = 'md',
  subtheme: instanceSubtheme,
  overrides,
  ...rest
}) => {
  const subtheme = useResolvedSubtheme(instanceSubtheme);
  const subthemeColors = subtheme ? resolveSubtheme(subtheme) : undefined;
  const { vars: progressVars } = useInstanceScopedOverrides(progressGrouped, overrides);
  const clampedValue = Math.min(Math.max(value, 0), max);

  useEffect(() => {
    aiBus.emit('progress:changed', { id, value: clampedValue, max });
  }, [id, clampedValue, max]);

  return (
    <BaseProgress.Root {...pickDataAttributes(rest)} aria-label={ariaLabel} value={clampedValue} max={max} style={{ width: '100%' }}>
      <BaseProgress.Track
      style={{
        position: 'relative',
        overflow: 'hidden',
        width: '100%',
        height: SIZE_HEIGHT[size],
        ...cornerRadius('var(--ai-progress-radius)'),
        background: 'var(--ai-color-surface-container, #f3f4f6)',
        ...progressVars,
      }}
    >
      {/* Base UI sizes the fill itself (width: N%, #702). */}
      <BaseProgress.Indicator
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          background: subthemeColors ? subthemeColors.main : 'var(--ai-color-primary, #3b82f6)',
          ...cornerRadius('inherit'),
          // Base UI sizes the fill by `width`; the subtheme can change its color.
          transitionProperty: 'width, background-color',
          transitionDuration: 'var(--ai-duration-normal)',
          transitionTimingFunction: 'var(--ai-easing)',
        }}
      />
      </BaseProgress.Track>
    </BaseProgress.Root>
  );
};
