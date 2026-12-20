import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { resolveSize } from '../../theme/scale';
import { choiceGroup } from '../../theme/groups/choiceGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    kbd: Partial<KbdSliceState>;
  }
  interface ToolcribSlicePatchMap {
    kbd: KbdSlicePatch;
  }
}

/** @barrelExport */
export type KbdAppearance = 'raised' | 'flat';

/** `'raised'` draws a thicker bottom edge, like a physical key cap; `'flat'` is an even hairline. */
const bottomEdge = /* @__PURE__ */ choiceGroup({
  field: 'appearance',
  vars: { '--ai-kbd-border-bottom-width': 'length' },
  options: ['raised', 'flat'],
  defaultOption: 'raised',
  emit: (appearance) => ({
    '--ai-kbd-border-bottom-width': resolveSize('thickness', appearance === 'raised' ? 'md' : 'hairline'),
  }),
});

export const kbdGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'kbd',
  name: '⌨️ Keyboard Key Appearance',
  category: 'Data Display',
  groups: { bottomEdge },
});

export type KbdSliceGroups = typeof kbdGrouped.groups;
/** The Kbd slice state: `{ bottomEdge }`. */
export type KbdSliceState = SliceState<KbdSliceGroups>;
/** A Kbd override: any subset of the groups; a group replaces the theme's whole. */
export type KbdSlicePatch = SlicePatch<KbdSliceGroups>;

export const defaultKbdState: KbdSliceState = /* @__PURE__ */ (() => kbdGrouped.defaultState)();

export function getKbdVariables(state: KbdSliceState = defaultKbdState): Record<string, string> {
  return kbdGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const KbdThemeSlice: ThemeSlice<KbdSliceState, Record<string, string>, KbdSlicePatch> = /* @__PURE__ */ (() => ({
  ...kbdGrouped.theme,
  id: 'kbd',
  name: '⌨️ Keyboard Key Appearance',
}))();
