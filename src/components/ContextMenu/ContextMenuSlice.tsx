import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, shadowValue, spaceTokens, SIZE3_STEPS, type Size3, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    contextmenu: Partial<ContextMenuSliceState>;
  }
}

/** Same shape as DropdownMenuSlice — ContextMenu shares DropdownMenu's visual structure entirely (see ContextMenu.tsx's own comment on reusing MenuItemData), kept as its own slice per the one-slice-per-component convention. */
/** @barrelExport */
export type ContextMenuShadowDepth = Size3 | SizeNone;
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
  shadowDepth: 'md',
  itemDensity: 'md',
};

export function getContextMenuVariables(state: ContextMenuSliceState = defaultContextMenuState): ContextMenuCSSVariables {
  return {
    '--ai-contextmenu-shadow': shadowValue(fieldStep(state.shadowDepth, SIZE3_STEPS, 'md', { none: true }), [[1.25, 3.125, -0.625, 0.3]]),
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
