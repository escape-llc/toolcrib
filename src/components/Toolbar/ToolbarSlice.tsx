import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE5_STEPS, type Size5, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    toolbar: Partial<ToolbarSliceState>;
  }
}

/** @barrelExport */
export type ToolbarSlotGap = Size5 | SizeNone;

export interface ToolbarSliceState {
  slotGap: ToolbarSlotGap;
}

export interface ToolbarCSSVariables extends Record<string, string> {
  '--ai-toolbar-slot-gap': string;
}

export const defaultToolbarState: ToolbarSliceState = {
  slotGap: 'md',
};

export function getToolbarVariables(state: ToolbarSliceState = defaultToolbarState): ToolbarCSSVariables {
  return {
    '--ai-toolbar-slot-gap': spaceTokens(fieldStep(state.slotGap, SIZE5_STEPS, 'md', { none: true }), [1]),
  };
}

export const ToolbarThemeSlice: ThemeSlice<ToolbarSliceState, ToolbarCSSVariables> = {
  id: 'toolbar',
  name: '🧰 Toolbar Slot Gap',
  category: 'Layout Primitives',
  defaultState: defaultToolbarState,
  getCSSVariables: getToolbarVariables,
  fieldVars: {
    slotGap: ['--ai-toolbar-slot-gap'],
  },
};
