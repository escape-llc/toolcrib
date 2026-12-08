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
  trackRadius: ProgressTrackRadius;
  /** Fully rounded track (pill). While true the ladder step is ignored. */
  round: boolean;
}

export interface ProgressCSSVariables extends Record<string, string> {
  '--ai-progress-radius': string;
}

export const defaultProgressState: ProgressSliceState = {
  trackRadius: 'md',
  round: true,
};

// Pill is the md radius step times 5/3, i.e. exactly 0.625rem at scale 1.
const PILL_RADIUS = 'calc(var(--ai-unit-radius) * var(--ai-scale) * var(--ai-scale-md) * 5 / 3)';

export function getProgressVariables(state: ProgressSliceState = defaultProgressState): ProgressCSSVariables {
  const round = typeof state.round === 'boolean' ? state.round : defaultProgressState.round;
  const step = fieldStep(state.trackRadius, SIZE5_STEPS, 'md', { none: true });
  return {
    '--ai-progress-radius': round ? PILL_RADIUS : resolveSize('radius', step, 1),
  };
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
