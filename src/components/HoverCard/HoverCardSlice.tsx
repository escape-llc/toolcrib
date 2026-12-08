import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, shadowValue, SIZE3_STEPS, type Size3, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    hoverCard: Partial<HoverCardSliceState>;
  }
}

/** @barrelExport */
export type HoverCardShadowDepth = Size3 | SizeNone;
export type HoverCardBorderStyle = 'bordered' | 'borderless';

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
  borderStyle: 'bordered',
};

export function getHoverCardVariables(state: HoverCardSliceState = defaultHoverCardState): HoverCardCSSVariables {
  return {
    '--ai-hovercard-shadow': shadowValue(fieldStep(state.shadowDepth, SIZE3_STEPS, 'md', { none: true }), [[1.25, 3.125, -0.625, 0.3]]),
    '--ai-hovercard-border': state.borderStyle === 'borderless' ? 'none' : '0.0625rem solid var(--ai-border, #e5e7eb)',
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
