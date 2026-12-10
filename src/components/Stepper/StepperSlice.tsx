import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, sizeTokens, SIZE3_STEPS, type Size3 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    stepper: Partial<StepperSliceState>;
  }
}

/** @barrelExport */
export type StepperSize = Size3;

export type StepperTransition = 'slide' | 'fade' | 'none';

export interface StepperSliceState {
  size: StepperSize;
  /** How a step's content enters: sliding in from the direction of travel, fading, or not at all. */
  stepTransition: StepperTransition;
}

export interface StepperCSSVariables extends Record<string, string> {
  '--ai-stepper-indicator-size': string;
  '--ai-stepper-font-size': string;
  '--ai-stepper-enter-forward': string;
  '--ai-stepper-enter-backward': string;
}

export const defaultStepperState: StepperSliceState = {
  size: 'md',
  stepTransition: 'slide',
};

const TIMING = 'var(--ai-transition-duration-normal, 0.22s) var(--ai-transition-easing, ease)';
// Forward (Next) enters from the right, Back from the left. The slide
// keyframes are injected by Stepper.tsx; ai-fade-in is global.
const transitionMap: Record<StepperTransition, { forward: string; backward: string }> = {
  slide: { forward: `ai-stepper-slide-from-right ${TIMING}`, backward: `ai-stepper-slide-from-left ${TIMING}` },
  fade: { forward: `ai-fade-in ${TIMING}`, backward: `ai-fade-in ${TIMING}` },
  none: { forward: 'none', backward: 'none' },
};

// Font sizes are typography-owned, so they stay per-step values, not box sizes.
const fontMap: Record<StepperSize, string> = {
  sm: 'var(--ai-font-size-xs)',
  md: 'var(--ai-font-size-md)',
  lg: 'var(--ai-font-size-lg)',
};

export function getStepperVariables(state: StepperSliceState = defaultStepperState): StepperCSSVariables {
  const step = fieldStep(state.size, SIZE3_STEPS, 'md') as StepperSize;
  const transition = transitionMap[state.stepTransition] ?? transitionMap.slide;
  return {
    '--ai-stepper-indicator-size': sizeTokens('control', step, [0.9375]),
    '--ai-stepper-font-size': fontMap[step],
    '--ai-stepper-enter-forward': transition.forward,
    '--ai-stepper-enter-backward': transition.backward,
  };
}

export const StepperThemeSlice: ThemeSlice<StepperSliceState, StepperCSSVariables> = {
  id: 'stepper',
  name: '🔢 Stepper Indicator Size',
  category: 'Data Display',
  defaultState: defaultStepperState,
  getCSSVariables: getStepperVariables,
  fieldVars: {
    size: ['--ai-stepper-indicator-size', '--ai-stepper-font-size'],
    stepTransition: ['--ai-stepper-enter-forward', '--ai-stepper-enter-backward'],
  },
};
