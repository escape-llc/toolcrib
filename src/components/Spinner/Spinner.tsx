'use client';

import React from 'react';
import { type StyleFreeAttributes } from '../../theme/safeProps';
import { cornerRadius } from '../../theme/ruleReads';
import { useResolvedSubtheme } from '../../theme/useSliceOverrides';
import { resolveSubtheme, type SubthemeName } from '../../theme/subtheme';
import { useLocaleStrings } from '../Locale/LocaleContext';

/** Props for the `<Spinner>` indeterminate loading indicator. */
export interface SpinnerProps extends StyleFreeAttributes<HTMLDivElement> {
  /** Spinner diameter. @default 'md' */
  size?: 'sm' | 'md' | 'lg';
  /** Apply a subtheme colour. Falls back to the nearest `<StyleDomainProvider>`'s if omitted, then the theme's primary colour. */
  subtheme?: SubthemeName;
}

const SIZE_DIAMETER: Record<NonNullable<SpinnerProps['size']>, string> = {
  sm: '1rem',
  md: '1.5rem',
  lg: '2.25rem',
};

/**
 * @manifest Indeterminate circular loading indicator, same subtheme colouring as `<Progress>`
 * @manifestCategory Data Display
 * @manifestAntiPatternAvoid Hand-roll a spinning-border `<div>` for indeterminate loading
 * @manifestAntiPatternInstead Use `<Spinner>` — already animates off the shared keyframes, not a one-off duration
 * @manifestAntiPatternDetect Grep for `animation: spin`, `@keyframes spin` and `border-top-color` on a rounded `<div>`; read each match
 */
export const Spinner: React.FC<SpinnerProps> = ({ size = 'md', subtheme: instanceSubtheme, ...props }) => {
  const strings = useLocaleStrings().spinner;
  const subtheme = useResolvedSubtheme(instanceSubtheme);
  const subthemeColors = subtheme ? resolveSubtheme(subtheme) : undefined;
  const diameter = SIZE_DIAMETER[size];

  return (
    <div
      role="status"
      aria-label={strings.loading}
      {...props}
      style={{
        display: 'inline-block',
        width: diameter,
        height: diameter,
        ...cornerRadius('999rem'),
        border: '0.1875rem solid var(--ai-color-surface-container, #e5e7eb)',
        borderTopColor: subthemeColors ? subthemeColors.main : 'var(--ai-color-primary, #3b82f6)',
        animation: 'ai-spin var(--ai-duration-loop-spin) linear infinite',
      }}
    />
  );
};
