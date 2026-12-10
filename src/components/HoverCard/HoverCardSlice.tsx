import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, resolveSize, shadowValue, SIZE3_STEPS, type Size3, type Size5, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    hoverCard: Partial<HoverCardSliceState>;
  }
}

/** @barrelExport */
export type HoverCardShadowDepth = Size3 | SizeNone;
export type HoverCardBorderStyle = Size3 | SizeNone;

export interface HoverCardSliceState {
  shadowDepth: HoverCardShadowDepth;
  borderStyle: HoverCardBorderStyle;
}

export interface HoverCardCSSVariables extends Record<string, string> {
  '--ai-hovercard-shadow': string;
  '--ai-hovercard-border': string;
}

export const defaultHoverCardState: HoverCardSliceState = {
  shadowDepth: 'md',
  borderStyle: 'md',
};

/** Border shorthand: the bare word none, else half the thickness unit at the step. */
function borderValue(step: Size5 | SizeNone): string {
  if (step === 'none') return 'none';
  return `${resolveSize('thickness', step, 0.5)} solid var(--ai-color-border, #e5e7eb)`;
}

export function getHoverCardVariables(state: HoverCardSliceState = defaultHoverCardState): HoverCardCSSVariables {
  return {
    '--ai-hovercard-shadow': shadowValue(fieldStep(state.shadowDepth, SIZE3_STEPS, 'md', { none: true }), [[1.25, 3.125, -0.625, 0.3]]),
    '--ai-hovercard-border': borderValue(fieldStep(state.borderStyle, SIZE3_STEPS, 'md', { none: true })),
  };
}

export const HoverCardThemeSlice: ThemeSlice<HoverCardSliceState, HoverCardCSSVariables> = {
  id: 'hoverCard',
  name: '🪧 Hover Card Shadow & Border',
  category: 'Overlays',
  defaultState: defaultHoverCardState,
  getCSSVariables: getHoverCardVariables,
  fieldVars: {
    shadowDepth: ['--ai-hovercard-shadow'],
    borderStyle: ['--ai-hovercard-border'],
  },
};
