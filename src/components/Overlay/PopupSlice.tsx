import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, resolveSize, shadowValue, SIZE3_STEPS, type Size3, type Size5, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    popup: Partial<PopupSliceState>;
  }
}

/** @barrelExport */
export type PopupShadowDepth = Size3 | SizeNone;
export type PopupBorderStyle = Size3 | SizeNone;

export interface PopupSliceState {
  shadowDepth: PopupShadowDepth;
  borderStyle: PopupBorderStyle;
}

export interface PopupCSSVariables extends Record<string, string> {
  '--ai-popup-shadow': string;
  '--ai-popup-border': string;
}

export const defaultPopupState: PopupSliceState = {
  shadowDepth: 'md',
  borderStyle: 'md',
};

/** Border shorthand: the bare word none, else half the thickness unit at the step. */
function borderValue(step: Size5 | SizeNone): string {
  if (step === 'none') return 'none';
  return `${resolveSize('thickness', step, 0.5)} solid var(--ai-color-border, #e5e7eb)`;
}

export function getPopupVariables(state: PopupSliceState = defaultPopupState): PopupCSSVariables {
  return {
    '--ai-popup-shadow': shadowValue(fieldStep(state.shadowDepth, SIZE3_STEPS, 'md', { none: true }), [[1.25, 3.125, -0.625, 0.3]]),
    '--ai-popup-border': borderValue(fieldStep(state.borderStyle, SIZE3_STEPS, 'md', { none: true })),
  };
}

export const PopupThemeSlice: ThemeSlice<PopupSliceState, PopupCSSVariables> = {
  id: 'popup',
  name: '💬 Popup Shadow & Border',
  category: 'Overlays',
  defaultState: defaultPopupState,
  getCSSVariables: getPopupVariables,
  fieldVars: {
    shadowDepth: ['--ai-popup-shadow'],
    borderStyle: ['--ai-popup-border'],
  },
};
