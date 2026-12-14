import { type ThemeSlice } from './slice';
import { baseDurations, defaultMotion } from './animation';

declare module './sliceStateMap' {
  interface ToolcribSliceStateMap {
    livingColor: Partial<LivingColorSliceState>;
  }
}

/** @barrelExport */
export type LivingColorEnabled = 'on' | 'off';

export interface LivingColorSliceState {
  enabled: LivingColorEnabled;
  /** Seconds per full breathe/pulse cycle. */
  duration: number;
}

export interface LivingColorCSSVariables extends Record<string, string> {
  '--ai-living-color-duration': string;
  '--ai-living-color-easing': string;
}

export const defaultLivingColorState: LivingColorSliceState = {
  enabled: 'on',
  duration: 6,
};

/**
 * Deliberately mints its own `--ai-living-color-*` scale rather than
 * reusing the tier tokens directly — those are tuned for 100-500ms discrete
 * state transitions (animationKeyframes.ts), not multi-second ambient loops.
 * The loop's duration is a calc() multiple of the slow tier.
 */
export function getLivingColorVariables(
  state: LivingColorSliceState = defaultLivingColorState
): LivingColorCSSVariables {
  const { enabled, duration } = state;

  if (enabled === 'off') {
    // Same early-return idiom as getAnimationVariables's preset:'none'
    // branch: 0s/linear makes the keyframe cycle instantaneous/invisible
    // without needing a second gating variable or JS add/remove-class logic.
    return {
      '--ai-living-color-duration': '0s',
      '--ai-living-color-easing': 'linear',
    };
  }

  // A closed term (#1308 A6): a multiple of the slow tier, so the loop follows
  // the motion preset, speed and reduced motion (the tier is 0s in the zero
  // form). `duration` seconds is converted at the default slow tier
  // (380ms, preset smooth at speed 1), so the default stays 6 seconds.
  const factor = Math.round((duration * 1000 / LIVING_COLOR_REFERENCE_SLOW_MS) * 1000) / 1000;
  return {
    '--ai-living-color-duration': `calc(var(--ai-duration-slow) * ${factor})`,
    '--ai-living-color-easing': 'var(--ai-easing)',
  };
}

/** The `--ai-duration-slow` value at the defaults (preset smooth, speed 1), the reference for `duration` seconds. */
const LIVING_COLOR_REFERENCE_SLOW_MS = /* @__PURE__ */ (() => baseDurations[defaultMotion.preset].slow)();

export const LivingColorThemeSlice: ThemeSlice<LivingColorSliceState, LivingColorCSSVariables> = {
  id: 'livingColor',
  name: '🌊 Living Color (Ambient Breathe & Glow)',
  category: 'Layout Primitives',
  defaultState: defaultLivingColorState,
  getCSSVariables: getLivingColorVariables,
};
