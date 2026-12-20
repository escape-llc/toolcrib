import { type ThemeSlice } from './slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from './groupedSlice';
import { css } from './cssKinds';
import { baseDurations, defaultMotion } from './animation';
import { constGroup } from './groups/constGroup';
import { numberGroup } from './groups/numberGroup';
import { leafGroup, sumGroup } from './groups/sumGroup';

declare module './sliceStateMap' {
  interface ToolcribSliceStateMap {
    livingColor: Partial<LivingColorSliceState>;
  }
  interface ToolcribSlicePatchMap {
    livingColor: LivingColorSlicePatch;
  }
}

/** @barrelExport */
export type LivingColorEnabled = 'on' | 'off';

/** The `--ai-duration-slow` value at the defaults (preset smooth, speed 1), the reference for `duration` seconds. */
const LIVING_COLOR_REFERENCE_SLOW_MS = /* @__PURE__ */ (() => baseDurations[defaultMotion.preset].slow)();

/**
 * Seconds per full breathe/pulse cycle. A closed term (#1308 A6): a multiple of the slow tier, so the loop follows
 * the motion preset, speed and reduced motion (the tier is 0s in the zero form). `duration` seconds is converted at
 * the default slow tier (380ms, preset smooth at speed 1), so the default stays 6 seconds.
 */
const duration = /* @__PURE__ */ numberGroup({
  var: '--ai-living-color-duration',
  kind: 'time',
  min: 1,
  max: 60,
  default: 6,
  render: (n) => {
    const factor = Math.round((n * 1000 / LIVING_COLOR_REFERENCE_SLOW_MS) * 1000) / 1000;
    return css.time(`calc(var(--ai-duration-slow) * ${factor})`);
  },
});

/**
 * Deliberately mints its own `--ai-living-color-*` scale rather than reusing the tier tokens directly: those are
 * tuned for 100-500ms discrete state transitions (animationKeyframes.ts), not multi-second ambient loops.
 * `off` writes 0s/linear (the same idiom as getAnimationVariables's preset:'none' branch): the keyframe cycle
 * becomes instantaneous and invisible without a second gating variable or JS add/remove-class logic.
 */
const loop = /* @__PURE__ */ sumGroup({
  tag: 'enabled',
  defaultTag: 'on',
  cases: [
    {
      tag: 'on',
      fields: {
        duration: /* @__PURE__ */ leafGroup(duration, 'value'),
        easing: /* @__PURE__ */ constGroup({ '--ai-living-color-easing': /* @__PURE__ */ css.easing('var(--ai-easing)') }, 'easing'),
      },
    },
    {
      tag: 'off',
      fields: {
        fixed: /* @__PURE__ */ constGroup({
          '--ai-living-color-duration': /* @__PURE__ */ css.time('0s'),
          '--ai-living-color-easing': /* @__PURE__ */ css.easing('linear'),
        }, { '--ai-living-color-duration': 'time', '--ai-living-color-easing': 'easing' }),
      },
    },
  ],
});

export const livingColorGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'livingColor',
  name: '🌊 Living Color (Ambient Breathe & Glow)',
  category: 'Layout Primitives',
  groups: { loop },
});

export type LivingColorSliceGroups = typeof livingColorGrouped.groups;
/** The living color slice state: `{ loop }`, `{ enabled: 'on', duration }` or `{ enabled: 'off' }`. */
export type LivingColorSliceState = SliceState<LivingColorSliceGroups>;
/** A living color override: any subset of the groups; a group replaces the theme's whole. */
export type LivingColorSlicePatch = SlicePatch<LivingColorSliceGroups>;

export const defaultLivingColorState: LivingColorSliceState = /* @__PURE__ */ (() => livingColorGrouped.defaultState)();

export function getLivingColorVariables(state: LivingColorSliceState = defaultLivingColorState): Record<string, string> {
  return livingColorGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const LivingColorThemeSlice: ThemeSlice<LivingColorSliceState, Record<string, string>, LivingColorSlicePatch> = /* @__PURE__ */ (() => ({
  ...livingColorGrouped.theme,
  id: 'livingColor',
  name: '🌊 Living Color (Ambient Breathe & Glow)',
}))();
