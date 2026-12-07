import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE3_STEPS, type Size3 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    contextmenu: Partial<ContextMenuSliceState>;
  }
}

/** Same shape as DropdownMenuSlice — ContextMenu shares DropdownMenu's visual structure entirely (see ContextMenu.tsx's own comment on reusing MenuItemData), kept as its own slice per the one-slice-per-component convention. */
/** @barrelExport */
export type ContextMenuShadowDepth = 'subtle' | 'elevated';
export type ContextMenuItemDensity = Size3;

export interface ContextMenuSliceState {
  shadowDepth: ContextMenuShadowDepth;
  itemDensity: ContextMenuItemDensity;
}

export interface ContextMenuCSSVariables extends Record<string, string> {
  '--ai-contextmenu-shadow': string;
  '--ai-contextmenu-item-padding': string;
}

export const defaultContextMenuState: ContextMenuSliceState = {
  shadowDepth: 'subtle',
  itemDensity: 'md',
};

const shadowMap: Record<ContextMenuShadowDepth, string> = {
  subtle: '0 0.625rem 1.5625rem -0.3125rem rgba(0,0,0,0.15)',
  elevated: '0 1.25rem 2.5rem -0.5rem rgba(0,0,0,0.28)',
};

export function getContextMenuVariables(state: ContextMenuSliceState = defaultContextMenuState): ContextMenuCSSVariables {
  return {
    '--ai-contextmenu-shadow': shadowMap[state.shadowDepth] || shadowMap.subtle,
    '--ai-contextmenu-item-padding': spaceTokens(fieldStep(state.itemDensity, SIZE3_STEPS, 'md'), [0.875, 1.5]),
  };
}

export const ContextMenuThemeSlice: ThemeSlice<ContextMenuSliceState, ContextMenuCSSVariables> = {
  id: 'contextmenu',
  name: '🖱️ Context Menu Shadow & Density',
  category: 'Overlays',
  defaultState: defaultContextMenuState,
  getCSSVariables: getContextMenuVariables,
  fieldVars: {
    shadowDepth: ['--ai-contextmenu-shadow'],
    itemDensity: ['--ai-contextmenu-item-padding'],
  },
};
