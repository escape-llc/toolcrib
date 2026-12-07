import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE5_STEPS, type Size5 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    collapsible: Partial<CollapsibleSliceState>;
  }
}

/** @barrelExport */
export type CollapsiblePadding = Size5;

export interface CollapsibleSliceState {
  padding: CollapsiblePadding;
}

export interface CollapsibleCSSVariables extends Record<string, string> {
  '--ai-collapsible-header-padding': string;
  '--ai-collapsible-content-padding': string;
}

export const defaultCollapsibleState: CollapsibleSliceState = {
  padding: 'md',
};

export function getCollapsibleVariables(state: CollapsibleSliceState = defaultCollapsibleState): CollapsibleCSSVariables {
  const step = fieldStep(state.padding, SIZE5_STEPS, 'md');
  return {
    '--ai-collapsible-header-padding': spaceTokens(step, [1.75, 2.25]),
    '--ai-collapsible-content-padding': spaceTokens(step, [2, 2.25]),
  };
}

export const CollapsibleThemeSlice: ThemeSlice<CollapsibleSliceState, CollapsibleCSSVariables> = {
  id: 'collapsible',
  name: '📂 Collapsible Padding',
  category: 'Containers',
  defaultState: defaultCollapsibleState,
  getCSSVariables: getCollapsibleVariables,
  fieldVars: {
    padding: ['--ai-collapsible-header-padding', '--ai-collapsible-content-padding'],
  },
};
