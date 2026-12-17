import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size3, type Size4 } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    commandpalette: Partial<CommandPaletteSliceState>;
  }
  interface ToolcribSlicePatchMap {
    commandpalette: CommandPaletteSlicePatch;
  }
}

/** @barrelExport */
export type CommandPaletteItemDensity = Size3;
/** The max height of the scrollable item list before it scrolls internally: four steps of the space domain. */
export type CommandPaletteListHeight = Size4;

/** The item padding: three steps of the spacing scale, so it moves with `densityShift`. */
const item = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-commandpalette-item-padding': [0.875, 1.5] },
  none: false,
  ladder: 'size3',
  defaultStep: 'md',
});

/** The max list height: four steps (`sm`..`xl`) of the space domain; `md` is 21.875rem at scale 1 (the space unit is 0.5rem). */
const list = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-commandpalette-max-list-height': [43.75] },
  none: false,
  ladder: 'size4',
  defaultStep: 'md',
});

export const commandPaletteGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'commandpalette',
  name: '⚙️ Command Palette Density & List Height',
  category: 'Overlays',
  groups: { item, list },
});

export type CommandPaletteSliceGroups = typeof commandPaletteGrouped.groups;
/** The command palette slice state: `{ item; list }`, each a `{ step }`. */
export type CommandPaletteSliceState = SliceState<CommandPaletteSliceGroups>;
/** A command palette override: any subset of the groups; a group replaces the theme's whole. */
export type CommandPaletteSlicePatch = SlicePatch<CommandPaletteSliceGroups>;

export const defaultCommandPaletteState: CommandPaletteSliceState = /* @__PURE__ */ (() => commandPaletteGrouped.defaultState)();

export function getCommandPaletteVariables(state: CommandPaletteSliceState = defaultCommandPaletteState): Record<string, string> {
  return commandPaletteGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const CommandPaletteThemeSlice: ThemeSlice<CommandPaletteSliceState, Record<string, string>, CommandPaletteSlicePatch> = /* @__PURE__ */ (() => ({
  ...commandPaletteGrouped.theme,
  id: 'commandpalette',
  name: '⚙️ Command Palette Density & List Height',
}))();
