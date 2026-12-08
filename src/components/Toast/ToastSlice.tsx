import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, resolveSize, shadowValue, SIZE3_STEPS, type Size3, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    toast: Partial<ToastSliceState>;
  }
}

/** @barrelExport */
export type ToastShadowDepth = Size3 | SizeNone;
export type ToastAccentStyle = 'stripe' | 'border-only';

export interface ToastSliceState {
  shadowDepth: ToastShadowDepth;
  accentStyle: ToastAccentStyle;
}

export interface ToastCSSVariables extends Record<string, string> {
  '--ai-toast-shadow': string;
  '--ai-toast-accent-width': string;
}

export const defaultToastState: ToastSliceState = {
  shadowDepth: 'md',
  accentStyle: 'stripe',
};

export function getToastVariables(state: ToastSliceState = defaultToastState): ToastCSSVariables {
  return {
    '--ai-toast-shadow': shadowValue(fieldStep(state.shadowDepth, SIZE3_STEPS, 'md', { none: true }), [
      [1.25, 1.875, -0.375, 0.24],
      [0.5, 0.75, -0.25, 0.12],
    ]),
    '--ai-toast-accent-width': state.accentStyle === 'stripe' ? resolveSize('thickness', 'md', 2.5) : resolveSize('thickness', 'none'),
  };
}

export const ToastThemeSlice: ThemeSlice<ToastSliceState, ToastCSSVariables> = {
  id: 'toast',
  name: '🔔 Toast Shadow & Accent Style',
  category: 'Overlays',
  defaultState: defaultToastState,
  getCSSVariables: getToastVariables,
  fieldVars: {
    shadowDepth: ['--ai-toast-shadow'],
    accentStyle: ['--ai-toast-accent-width'],
  },
};
