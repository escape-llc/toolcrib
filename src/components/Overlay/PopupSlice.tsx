import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, shadowValue, SIZE3_STEPS, type Size3, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    popup: Partial<PopupSliceState>;
  }
}

/** @barrelExport */
export type PopupShadowDepth = Size3 | SizeNone;
export type PopupBorderStyle = 'bordered' | 'borderless';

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
  borderStyle: 'bordered',
};

export function getPopupVariables(state: PopupSliceState = defaultPopupState): PopupCSSVariables {
  return {
    '--ai-popup-shadow': shadowValue(fieldStep(state.shadowDepth, SIZE3_STEPS, 'md', { none: true }), [[1.25, 3.125, -0.625, 0.3]]),
    '--ai-popup-border': state.borderStyle === 'borderless' ? 'none' : '0.0625rem solid var(--ai-border, #e5e7eb)',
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
