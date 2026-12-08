import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, resolveSize, SIZE5_STEPS, type Size5, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    progress: Partial<ProgressSliceState>;
  }
}

/** @barrelExport */
export type ProgressTrackRadius = Size5 | SizeNone;

export interface ProgressSliceState {
  /** Track corner radius step; ignored while `round` is true. */
  trackRadius: ProgressTrackRadius;
  /** Fully rounded track (the old pill); the ladder is ignored while true. */
  round: boolean;
}

export interface ProgressCSSVariables extends Record<string, string> {
  '--ai-progress-radius': string;
}

export const defaultProgressState: ProgressSliceState = {
  trackRadius: 'md',
  round: true,
};

/** Radius unit is 0.375rem; 0.625rem / 0.375rem. */
const ROUND_FACTOR = 0.625 / 0.375;

export function getProgressVariables(state: ProgressSliceState = defaultProgressState): ProgressCSSVariables {
  const round = typeof state.round === 'boolean' ? state.round : defaultProgressState.round;
  const radius = round
    ? resolveSize('radius', 'md', ROUND_FACTOR)
    : resolveSize('radius', fieldStep(state.trackRadius, SIZE5_STEPS, 'md', { none: true }), 1);
  return { '--ai-progress-radius': radius };
}

export const ProgressThemeSlice: ThemeSlice<ProgressSliceState, ProgressCSSVariables> = {
  id: 'progress',
  name: '📶 Progress Bar Track Shape',
  category: 'Data Display',
  defaultState: defaultProgressState,
  getCSSVariables: getProgressVariables,
  fieldVars: {
    trackRadius: ['--ai-progress-radius'],
    round: ['--ai-progress-radius'],
  },
};
