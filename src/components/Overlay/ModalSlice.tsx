import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, resolveSize, unitlessValue, SIZE3_STEPS, type Size3, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    modal: Partial<ModalSliceState>;
  }
}

/** @barrelExport */
export type ModalBackdropBlur = Size3 | SizeNone;
export type ModalOverlayDarkness = Size3;
export type ModalNestedRecede = Size3 | SizeNone;

export interface ModalSliceState {
  backdropBlur: ModalBackdropBlur;
  overlayDarkness: ModalOverlayDarkness;
  /** How far a Modal shrinks back, per level, while a dialog is open on top of it. */
  nestedRecede: ModalNestedRecede;
}

export interface ModalCSSVariables extends Record<string, string> {
  '--ai-modal-backdrop-blur': string;
  '--ai-modal-overlay-bg': string;
  '--ai-modal-nested-scale-step': string;
}

export const defaultModalState: ModalSliceState = {
  backdropBlur: 'md',
  overlayDarkness: 'md',
  nestedRecede: 'md',
};

export function getModalVariables(state: ModalSliceState = defaultModalState): ModalCSSVariables {
  const blur = fieldStep(state.backdropBlur, SIZE3_STEPS, 'md', { none: true });
  const dark = fieldStep(state.overlayDarkness, SIZE3_STEPS, 'md');
  const recede = fieldStep(state.nestedRecede, SIZE3_STEPS, 'md', { none: true });
  return {
    '--ai-modal-backdrop-blur': resolveSize('blur', blur, 0.375),
    '--ai-modal-overlay-bg': `rgba(0, 0, 0, ${resolveSize('alpha', dark, 1)})`,
    // Scale lost per open child dialog: scale(1 - step * --nested-dialogs).
    '--ai-modal-nested-scale-step': unitlessValue(recede, 0.08),
  };
}

export const ModalThemeSlice: ThemeSlice<ModalSliceState, ModalCSSVariables> = {
  id: 'modal',
  name: '🪧 Modal Backdrop & Overlay',
  category: 'Overlays',
  defaultState: defaultModalState,
  getCSSVariables: getModalVariables,
  fieldVars: {
    backdropBlur: ['--ai-modal-backdrop-blur'],
    overlayDarkness: ['--ai-modal-overlay-bg'],
    nestedRecede: ['--ai-modal-nested-scale-step'],
  },
};
