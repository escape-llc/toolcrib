import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { sizeTokens, type Size3 } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';
import { choiceGroup } from '../../theme/groups/choiceGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    stepper: Partial<StepperSliceState>;
  }
  interface ToolcribSlicePatchMap {
    stepper: StepperSlicePatch;
  }
}

/** @barrelExport */
export type StepperSize = Size3;

export type StepperTransition = 'slide' | 'fade' | 'none';

// Font sizes are typography-owned, so they stay per-step values, not box sizes.
const FONT: Record<Size3, string> = {
  sm: 'var(--ai-font-size-xs)',
  md: 'var(--ai-font-size-md)',
  lg: 'var(--ai-font-size-lg)',
};

const size = /* @__PURE__ */ spacingGroup({
  sites: {
    '--ai-stepper-indicator-size': (step) => sizeTokens('control', step, [0.9375]),
    '--ai-stepper-font-size': (step) => css.length(FONT[step as Size3]),
  },
  ladder: 'size3',
  none: false,
  defaultStep: 'md',
});

const TIMING = 'var(--ai-duration-normal) var(--ai-easing)';
// Forward (Next) enters from the right, Back from the left. The slide
// keyframes are injected by Stepper.tsx; ai-fade-in is global.
const ENTERS: Record<StepperTransition, { forward: string; backward: string }> = {
  slide: { forward: `ai-stepper-slide-from-right ${TIMING}`, backward: `ai-stepper-slide-from-left ${TIMING}` },
  fade: { forward: `ai-fade-in ${TIMING}`, backward: `ai-fade-in ${TIMING}` },
  none: { forward: 'none', backward: 'none' },
};

/** How a step's content enters: sliding in from the direction of travel, fading, or not at all. */
const transition = /* @__PURE__ */ choiceGroup({
  field: 'enter',
  vars: { '--ai-stepper-enter-forward': 'other', '--ai-stepper-enter-backward': 'other' },
  options: ['slide', 'fade', 'none'],
  defaultOption: 'slide',
  emit: (enter) => ({
    '--ai-stepper-enter-forward': css.other(ENTERS[enter].forward),
    '--ai-stepper-enter-backward': css.other(ENTERS[enter].backward),
  }),
});

export const stepperGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'stepper',
  name: '🔢 Stepper Indicator Size',
  category: 'Data Display',
  groups: { size, transition },
});

export type StepperSliceGroups = typeof stepperGrouped.groups;
/** The stepper slice state: `{ size; transition }`. */
export type StepperSliceState = SliceState<StepperSliceGroups>;
/** A stepper override: any subset of the groups; a group replaces the theme's whole. */
export type StepperSlicePatch = SlicePatch<StepperSliceGroups>;

export const defaultStepperState: StepperSliceState = /* @__PURE__ */ (() => stepperGrouped.defaultState)();

export function getStepperVariables(state: StepperSliceState = defaultStepperState): Record<string, string> {
  return stepperGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const StepperThemeSlice: ThemeSlice<StepperSliceState, Record<string, string>, StepperSlicePatch> = /* @__PURE__ */ (() => ({
  ...stepperGrouped.theme,
  id: 'stepper',
  name: '🔢 Stepper Indicator Size',
}))();
