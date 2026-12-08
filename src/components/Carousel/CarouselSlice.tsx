import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, sizeTokens, SIZE3_STEPS, type Size3 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    carousel: Partial<CarouselSliceState>;
  }
}

/** @barrelExport */
export type CarouselArrowSize = Size3;
export type CarouselDotSize = Size3;
export type CarouselDotSubtheme = 'primary' | 'secondary' | 'success' | 'info';

export interface CarouselSliceState {
  arrowSize: CarouselArrowSize;
  dotSize: CarouselDotSize;
  dotActiveSubtheme: CarouselDotSubtheme;
  slideGap: Size3;
}

export interface CarouselCSSVariables extends Record<string, string> {
  '--ai-carousel-arrow-size': string;
  '--ai-carousel-dot-size': string;
  '--ai-carousel-dot-active-color': string;
  '--ai-carousel-slide-gap': string;
}

export const defaultCarouselState: CarouselSliceState = {
  arrowSize: 'md',
  dotSize: 'md',
  dotActiveSubtheme: 'primary',
  slideGap: 'md',
};

export function getCarouselVariables(state: CarouselSliceState = defaultCarouselState): CarouselCSSVariables {
  let dotActiveColor = 'var(--ai-color-primary, #3b82f6)';
  if (state.dotActiveSubtheme === 'secondary') dotActiveColor = 'var(--ai-color-secondary, #64748b)';
  if (state.dotActiveSubtheme === 'success') dotActiveColor = 'var(--ai-subtheme-success, #10b981)';
  if (state.dotActiveSubtheme === 'info') dotActiveColor = 'var(--ai-subtheme-info, #0284c7)';

  return {
    '--ai-carousel-arrow-size': sizeTokens('control', fieldStep(state.arrowSize, SIZE3_STEPS, 'md'), [1.375]),
    '--ai-carousel-dot-size': sizeTokens('control', fieldStep(state.dotSize, SIZE3_STEPS, 'md'), [0.25]),
    '--ai-carousel-dot-active-color': dotActiveColor,
    '--ai-carousel-slide-gap': sizeTokens('control', fieldStep(state.slideGap, SIZE3_STEPS, 'md'), [0.5]),
  };
}

export const CarouselThemeSlice: ThemeSlice<CarouselSliceState, CarouselCSSVariables> = {
  id: 'carousel',
  name: '🎠 Carousel Arrows, Dots & Slide Gap',
  category: 'Data Display',
  defaultState: defaultCarouselState,
  getCSSVariables: getCarouselVariables,
  fieldVars: {
    arrowSize: ['--ai-carousel-arrow-size'],
    dotSize: ['--ai-carousel-dot-size'],
    dotActiveSubtheme: ['--ai-carousel-dot-active-color'],
    slideGap: ['--ai-carousel-slide-gap'],
  },
};
