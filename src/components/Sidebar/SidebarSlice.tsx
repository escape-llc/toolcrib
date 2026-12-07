import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE3_STEPS, type Size3, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    sidebar: Partial<SidebarSliceState>;
  }
}

/** @barrelExport */
export type SidebarItemGap = Size3 | SizeNone;

export interface SidebarSliceState {
  itemGap: SidebarItemGap;
}

export interface SidebarCSSVariables extends Record<string, string> {
  '--ai-sidebar-item-gap': string;
}

export const defaultSidebarState: SidebarSliceState = {
  itemGap: 'sm',
};

export function getSidebarVariables(state: SidebarSliceState = defaultSidebarState): SidebarCSSVariables {
  return {
    '--ai-sidebar-item-gap': spaceTokens(fieldStep(state.itemGap, SIZE3_STEPS, 'sm', { none: true }), [0.75]),
  };
}

export const SidebarThemeSlice: ThemeSlice<SidebarSliceState, SidebarCSSVariables> = {
  id: 'sidebar',
  name: '🧭 Sidebar Nav Item Spacing',
  category: 'Containers',
  defaultState: defaultSidebarState,
  getCSSVariables: getSidebarVariables,
  fieldVars: {
    itemGap: ['--ai-sidebar-item-gap'],
  },
};
