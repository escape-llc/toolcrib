import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE5_STEPS, type Size5 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    breadcrumb: Partial<BreadcrumbSliceState>;
  }
}

/** @barrelExport */
export type BreadcrumbGap = Size5;

export interface BreadcrumbSliceState {
  gap: BreadcrumbGap;
}

export interface BreadcrumbCSSVariables extends Record<string, string> {
  '--ai-breadcrumb-gap': string;
}

export const defaultBreadcrumbState: BreadcrumbSliceState = {
  gap: 'sm',
};

export function getBreadcrumbVariables(state: BreadcrumbSliceState = defaultBreadcrumbState): BreadcrumbCSSVariables {
  return {
    '--ai-breadcrumb-gap': spaceTokens(fieldStep(state.gap, SIZE5_STEPS, 'sm'), [1]),
  };
}

export const BreadcrumbThemeSlice: ThemeSlice<BreadcrumbSliceState, BreadcrumbCSSVariables> = {
  id: 'breadcrumb',
  name: '🍞 Breadcrumb Item Gap',
  category: 'Data Display',
  defaultState: defaultBreadcrumbState,
  getCSSVariables: getBreadcrumbVariables,
  fieldVars: {
    gap: ['--ai-breadcrumb-gap'],
  },
};
