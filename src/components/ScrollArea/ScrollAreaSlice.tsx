import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, resolveSize, sizeTokens, SIZE3_STEPS, type Size3, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    scrollArea: Partial<ScrollAreaSliceState>;
  }
}

/** @barrelExport */
export type ScrollbarWidth = Size3;

/** @barrelExport */
export type ScrollAreaEdgeFade = Size3 | SizeNone;

export interface ScrollAreaSliceState {
  thumbWidth: ScrollbarWidth;
  /** How far the edges with more content to scroll fade out. */
  edgeFade: ScrollAreaEdgeFade;
}

export interface ScrollAreaCSSVariables extends Record<string, string> {
  '--ai-scrollarea-thumb-size': string;
  '--ai-scrollarea-fade-size': string;
}

export const defaultScrollAreaState: ScrollAreaSliceState = {
  thumbWidth: 'md',
  edgeFade: 'md',
};

export function getScrollAreaVariables(state: ScrollAreaSliceState = defaultScrollAreaState): ScrollAreaCSSVariables {
  return {
    '--ai-scrollarea-thumb-size': sizeTokens('thickness', fieldStep(state.thumbWidth, SIZE3_STEPS, 'md'), [4]),
    // 'none' is a bare 0 fade rather than a separate code path: the mask's
    // min(fade, overflow) stops then collapse to the edge.
    '--ai-scrollarea-fade-size': resolveSize('blur', fieldStep(state.edgeFade, SIZE3_STEPS, 'md', { none: true }), 3),
  };
}

export const ScrollAreaThemeSlice: ThemeSlice<ScrollAreaSliceState, ScrollAreaCSSVariables> = {
  id: 'scrollArea',
  name: '📜 Scrollbar Width',
  category: 'Containers',
  defaultState: defaultScrollAreaState,
  getCSSVariables: getScrollAreaVariables,
  fieldVars: {
    thumbWidth: ['--ai-scrollarea-thumb-size'],
    edgeFade: ['--ai-scrollarea-fade-size'],
  },
};
