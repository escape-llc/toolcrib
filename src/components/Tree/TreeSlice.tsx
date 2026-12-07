import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE3_STEPS, SIZE5_STEPS, type Size3, type Size5, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    tree: Partial<TreeSliceState>;
  }
}

/** @barrelExport */
export type TreeIndent = Size5 | SizeNone;
export type TreeItemGap = Size3 | SizeNone;

export interface TreeSliceState {
  indent: TreeIndent;
  itemGap: TreeItemGap;
}

export interface TreeCSSVariables extends Record<string, string> {
  '--ai-tree-indent': string;
  '--ai-tree-item-gap': string;
}

export const defaultTreeState: TreeSliceState = {
  indent: 'md',
  itemGap: 'none',
};

export function getTreeVariables(state: TreeSliceState = defaultTreeState): TreeCSSVariables {
  return {
    '--ai-tree-indent': spaceTokens(fieldStep(state.indent, SIZE5_STEPS, 'md', { none: true }), [2.5]),
    '--ai-tree-item-gap': spaceTokens(fieldStep(state.itemGap, SIZE3_STEPS, 'none', { none: true }), [0.5]),
  };
}

export const TreeThemeSlice: ThemeSlice<TreeSliceState, TreeCSSVariables> = {
  id: 'tree',
  name: '🌳 Tree Indent & Row Spacing',
  category: 'Data Display',
  defaultState: defaultTreeState,
  getCSSVariables: getTreeVariables,
  fieldVars: {
    indent: ['--ai-tree-indent'],
    itemGap: ['--ai-tree-item-gap'],
  },
};
