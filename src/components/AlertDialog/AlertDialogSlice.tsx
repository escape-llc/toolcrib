import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, resolveSize, SIZE3_STEPS, type Size3, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    alertdialog: Partial<AlertDialogSliceState>;
  }
}

/** Same shape as ModalSlice — AlertDialog is structurally the same overlay, kept as its own slice per the one-slice-per-component convention rather than sharing Modal's. */
/** @barrelExport */
export type AlertDialogBackdropBlur = Size3 | SizeNone;
export type AlertDialogOverlayDarkness = Size3;

export interface AlertDialogSliceState {
  backdropBlur: AlertDialogBackdropBlur;
  overlayDarkness: AlertDialogOverlayDarkness;
}

export interface AlertDialogCSSVariables extends Record<string, string> {
  '--ai-alertdialog-backdrop-blur': string;
  '--ai-alertdialog-overlay-bg': string;
}

export const defaultAlertDialogState: AlertDialogSliceState = {
  backdropBlur: 'md',
  overlayDarkness: 'md',
};

export function getAlertDialogVariables(state: AlertDialogSliceState = defaultAlertDialogState): AlertDialogCSSVariables {
  const blur = fieldStep(state.backdropBlur, SIZE3_STEPS, 'md', { none: true });
  const dark = fieldStep(state.overlayDarkness, SIZE3_STEPS, 'md');
  return {
    '--ai-alertdialog-backdrop-blur': resolveSize('blur', blur, 0.375),
    '--ai-alertdialog-overlay-bg': `rgba(0, 0, 0, ${resolveSize('alpha', dark, 1)})`,
  };
}

export const AlertDialogThemeSlice: ThemeSlice<AlertDialogSliceState, AlertDialogCSSVariables> = {
  id: 'alertdialog',
  name: '⚠️ Alert Dialog Backdrop & Overlay',
  category: 'Overlays',
  defaultState: defaultAlertDialogState,
  getCSSVariables: getAlertDialogVariables,
  fieldVars: {
    backdropBlur: ['--ai-alertdialog-backdrop-blur'],
    overlayDarkness: ['--ai-alertdialog-overlay-bg'],
  },
};
