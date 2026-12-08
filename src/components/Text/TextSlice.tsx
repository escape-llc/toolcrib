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

// The font ladder variable (`--ai-font-size-<step>`, which follows the live
// master font size) x this slice's own scale factor, applied once.
const SCALE_FACTOR: Record<TextScale, number> = { sm: 0.9, md: 1, lg: 1.125 };

export function getTextVariables(state: TextSliceState = defaultTextState): TextCSSVariables {
  const factor = SCALE_FACTOR[fieldStep(state.scale, SIZE3_STEPS, 'md') as TextScale];
  const size = (s: TextSize) =>
    factor === 1 ? `var(--ai-font-size-${s})` : `calc(var(--ai-font-size-${s}) * ${factor})`;
  return {
    '--ai-text-size-xs': size('xs'),
    '--ai-text-size-sm': size('sm'),
    '--ai-text-size-md': size('md'),
    '--ai-text-size-lg': size('lg'),
    '--ai-text-size-xl': size('xl'),
  };
}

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
