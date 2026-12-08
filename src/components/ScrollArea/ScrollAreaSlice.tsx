import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, sizeTokens, SIZE3_STEPS, type Size3 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    scrollArea: Partial<ScrollAreaSliceState>;
  }
}

/** @barrelExport */
export type ScrollbarWidth = Size3;

/** @barrelExport */
export type ScrollAreaEdgeFade = 'none' | 'subtle' | 'strong';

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
  edgeFade: 'subtle',
};

// 'none' is a 0px fade rather than a separate code path: the mask's
// min(fade, overflow) stops then collapse to the edge.
const fadeMap: Record<ScrollAreaEdgeFade, string> = {
  none: '0px',
  subtle: '1.5rem',
  strong: '3rem',
};

export function getScrollAreaVariables(state: ScrollAreaSliceState = defaultScrollAreaState): ScrollAreaCSSVariables {
  return {
    '--ai-scrollarea-thumb-size': sizeTokens('thickness', fieldStep(state.thumbWidth, SIZE3_STEPS, 'md'), [4]),
    '--ai-scrollarea-fade-size': fadeMap[state.edgeFade] ?? fadeMap.subtle,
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
