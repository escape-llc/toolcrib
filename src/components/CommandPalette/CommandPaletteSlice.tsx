import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE3_STEPS, type Size3 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    commandpalette: Partial<CommandPaletteSliceState>;
  }
}

/** @barrelExport */
export type CommandPaletteItemDensity = Size3;

export interface CommandPaletteSliceState {
  itemDensity: CommandPaletteItemDensity;
  /** Max height of the scrollable item list before it scrolls internally. */
  maxListHeight: string;
}

export interface CommandPaletteCSSVariables extends Record<string, string> {
  '--ai-commandpalette-item-padding': string;
  '--ai-commandpalette-max-list-height': string;
}

export const defaultCommandPaletteState: CommandPaletteSliceState = {
  itemDensity: 'md',
  maxListHeight: '21.875rem',
};

export function getCommandPaletteVariables(
  state: CommandPaletteSliceState = defaultCommandPaletteState
): CommandPaletteCSSVariables {
  return {
    '--ai-commandpalette-item-padding': spaceTokens(fieldStep(state.itemDensity, SIZE3_STEPS, 'md'), [0.875, 1.5]),
    '--ai-commandpalette-max-list-height': state.maxListHeight,
  };
}

export const CommandPaletteThemeSlice: ThemeSlice<CommandPaletteSliceState, CommandPaletteCSSVariables> = {
  id: 'commandpalette',
  name: '⚙️ Command Palette Density & List Height',
  category: 'Overlays',
  defaultState: defaultCommandPaletteState,
  getCSSVariables: getCommandPaletteVariables,
  fieldVars: {
    itemDensity: ['--ai-commandpalette-item-padding'],
    maxListHeight: ['--ai-commandpalette-max-list-height'],
  },
};
