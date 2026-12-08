import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, sizeTokens, SIZE3_STEPS, type Size3 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    togglecontrol: Partial<ToggleControlSliceState>;
  }
}

/** Shared by `<Checkbox>` and `<Switch>` — both are small bounded toggle controls sized off the same scale. */
/** @barrelExport */
export type ToggleControlSize = Size3;

export interface ToggleControlSliceState {
  size: ToggleControlSize;
}

export interface ToggleControlCSSVariables extends Record<string, string> {
  '--ai-togglecontrol-checkbox-size': string;
  '--ai-togglecontrol-switch-width': string;
  '--ai-togglecontrol-switch-height': string;
  '--ai-togglecontrol-switch-thumb-size': string;
  '--ai-togglecontrol-switch-thumb-inset': string;
  '--ai-togglecontrol-switch-thumb-travel': string;
}

export const defaultToggleControlState: ToggleControlSliceState = {
  size: 'md',
};

// Factors of the control unit (2rem) at md; every step scales them all by the
// same ladder multiplier, so the geometry holds on every step. The thumb's
// travel is *computed* from the others (width - thumb - 2*inset) instead of
// authored separately, so it can never drift out of sync with them.
const CHECKBOX = 0.5625;
const SWITCH = { width: 1.1875, height: 0.625, thumb: 0.5, inset: 0.0625 };

export function getToggleControlVariables(state: ToggleControlSliceState = defaultToggleControlState): ToggleControlCSSVariables {
  const step = fieldStep(state.size, SIZE3_STEPS, 'md');
  const travel = SWITCH.width - SWITCH.thumb - SWITCH.inset * 2;
  return {
    '--ai-togglecontrol-checkbox-size': sizeTokens('control', step, [CHECKBOX]),
    '--ai-togglecontrol-switch-width': sizeTokens('control', step, [SWITCH.width]),
    '--ai-togglecontrol-switch-height': sizeTokens('control', step, [SWITCH.height]),
    '--ai-togglecontrol-switch-thumb-size': sizeTokens('control', step, [SWITCH.thumb]),
    '--ai-togglecontrol-switch-thumb-inset': sizeTokens('control', step, [SWITCH.inset]),
    '--ai-togglecontrol-switch-thumb-travel': sizeTokens('control', step, [travel]),
  };
}

export const ToggleControlThemeSlice: ThemeSlice<ToggleControlSliceState, ToggleControlCSSVariables> = {
  id: 'togglecontrol',
  name: '☑️ Checkbox & Switch Size',
  category: 'Form Controls',
  defaultState: defaultToggleControlState,
  getCSSVariables: getToggleControlVariables,
  fieldVars: {
    size: [
      '--ai-togglecontrol-checkbox-size',
      '--ai-togglecontrol-switch-width',
      '--ai-togglecontrol-switch-height',
      '--ai-togglecontrol-switch-thumb-size',
      '--ai-togglecontrol-switch-thumb-inset',
      '--ai-togglecontrol-switch-thumb-travel',
    ],
  },
};
