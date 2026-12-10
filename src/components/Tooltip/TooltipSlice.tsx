import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, sizeTokens, SIZE3_STEPS, type Size3 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    tooltip: Partial<TooltipSliceState>;
  }
}

/** @barrelExport */
export type TooltipTheme = 'dark' | 'light' | 'accent';
export type TooltipSize = Size3;

export interface TooltipSliceState {
  theme: TooltipTheme;
  size: TooltipSize;
}

export interface TooltipCSSVariables extends Record<string, string> {
  '--ai-tooltip-bg': string;
  '--ai-tooltip-color': string;
  '--ai-tooltip-padding': string;
  '--ai-tooltip-font-size': string;
  '--ai-tooltip-border-radius': string;
}

export const defaultTooltipState: TooltipSliceState = {
  theme: 'dark',
  size: 'md',
};

export function getTooltipVariables(state: TooltipSliceState = defaultTooltipState): TooltipCSSVariables {
  const { theme } = state;
  const step = fieldStep(state.size, SIZE3_STEPS, 'md');

  let bg = '#111827';
  let color = '#ffffff';

  if (theme === 'light') {
    bg = 'var(--ai-bg-surface, #ffffff)';
    color = 'var(--ai-text-primary, #111827)';
  } else if (theme === 'accent') {
    // Issue #402: this was wired to --ai-color-primary despite being named
    // (and labeled in the editor below) "accent" -- a self-documented
    // mismatch the field-row label's own old "(Primary Colour)"
    // parenthetical admitted. Now genuinely resolves to the harmony
    // palette's accent role.
    bg = 'var(--ai-color-accent, #8b5cf6)';
    color = 'var(--ai-color-accent-text, #ffffff)';
  }

  // Padding is a box size on the control unit; the font size is typography-owned
  // (lg keeps the md face so only the box grows).
  const padding = sizeTokens('control', step, [0.1875, 0.3125]);
  const fontSize = step === 'sm' ? 'var(--ai-font-size-xs)' : 'var(--ai-font-size-sm)';

  return {
    '--ai-tooltip-bg': bg,
    '--ai-tooltip-color': color,
    '--ai-tooltip-padding': padding,
    '--ai-tooltip-font-size': fontSize,
    '--ai-tooltip-border-radius': 'var(--ai-radius-sm)',
  };
}

export const TooltipThemeSlice: ThemeSlice<TooltipSliceState, TooltipCSSVariables> = {
  id: 'tooltip',
  name: '💬 Tooltip Styling & Theme',
  category: 'Overlays',
  defaultState: defaultTooltipState,
  getCSSVariables: getTooltipVariables,
  fieldVars: {
    theme: ['--ai-tooltip-bg', '--ai-tooltip-color'],
    size: ['--ai-tooltip-padding', '--ai-tooltip-font-size'],
  },
};
