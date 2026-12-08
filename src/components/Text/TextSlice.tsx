import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, SIZE3_STEPS, type Size3 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    text: Partial<TextSliceState>;
  }
}

/** @barrelExport */
export type TextSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
/** @barrelExport */
export type TextScale = Size3;

export interface TextSliceState {
  /** How big the whole `<Text>` size ramp runs, relative to the master font size. */
  scale: TextScale;
}

export interface TextCSSVariables extends Record<string, string> {
  '--ai-text-size-xs': string;
  '--ai-text-size-sm': string;
  '--ai-text-size-md': string;
  '--ai-text-size-lg': string;
  '--ai-text-size-xl': string;
}

export const defaultTextState: TextSliceState = {
  scale: 'md',
};

// rem, so the whole ramp already tracks the Typography slice's master font
// size; `scale` only stretches or tightens the ramp around it. The 'normal'
// steps are the sizes the demo had been hand-typing (0.75/0.8125/0.875rem
// secondary text, 1rem body).
const SIZE_REM: Record<TextSize, number> = { xs: 0.75, sm: 0.8125, md: 0.875, lg: 1, xl: 1.125 };
const SCALE_FACTOR: Record<TextScale, number> = { sm: 0.9, md: 1, lg: 1.125 };

export function getTextVariables(state: TextSliceState = defaultTextState): TextCSSVariables {
  const factor = SCALE_FACTOR[fieldStep(state.scale, SIZE3_STEPS, 'md') as TextScale];
  const size = (s: TextSize) => `${+(SIZE_REM[s] * factor).toFixed(4)}rem`;
  return {
    '--ai-text-size-xs': size('xs'),
    '--ai-text-size-sm': size('sm'),
    '--ai-text-size-md': size('md'),
    '--ai-text-size-lg': size('lg'),
    '--ai-text-size-xl': size('xl'),
  };
}

/** Fallback for each size's CSS variable, so `<Text>` sizes correctly outside a mounted provider. */
export const TEXT_SIZE_FALLBACK: Record<TextSize, string> = {
  xs: `${SIZE_REM.xs}rem`,
  sm: `${SIZE_REM.sm}rem`,
  md: `${SIZE_REM.md}rem`,
  lg: `${SIZE_REM.lg}rem`,
  xl: `${SIZE_REM.xl}rem`,
};

export const TextThemeSlice: ThemeSlice<TextSliceState, TextCSSVariables> = {
  id: 'text',
  name: '🔡 Text Size Ramp',
  category: 'Layout Primitives',
  defaultState: defaultTextState,
  getCSSVariables: getTextVariables,
  fieldVars: {
    scale: ['--ai-text-size-xs', '--ai-text-size-sm', '--ai-text-size-md', '--ai-text-size-lg', '--ai-text-size-xl'],
  },
};
