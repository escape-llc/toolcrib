import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { resolveSize, type Size3 } from '../../theme/scale';
import { choiceGroup } from '../../theme/groups/choiceGroup';
import { constGroup } from '../../theme/groups/constGroup';
import { scaleGroup } from '../../theme/groups/scaleGroup';
import { leafGroup, sumGroup } from '../../theme/groups/sumGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    slider: Partial<SliderSliceState>;
  }
  interface ToolcribSlicePatchMap {
    slider: SliderSlicePatch;
  }
}

/** @barrelExport */
export type SliderTrackHeight = Size3;
export type SliderThumbSize = Size3;
/**
 * `round`: the classic circular thumb. `cap`: a flat fader cap with a centre
 * line (a mixing-desk look), narrower than it is tall across the track, so
 * the value reads from the line, not the centre of a circle.
 */
export type SliderThumbShape = 'round' | 'cap';

// The thumb is 1.125rem at md (0.5625 of the control unit); the flat cap is 0.6x
// of it wide and 1.2x tall. Each dimension is its own scaled length, not a
// reference to --ai-slider-thumb-size, so a size override re-emits all three.
const THUMB = 0.5625;

const ROUND_FACE = /* @__PURE__ */ css.other('var(--ai-color-surface)');
// A brushed cap: light top edge, surface body, darker bottom, with a primary-coloured line through the middle.
const capFace = (angle: string) =>
  css.other(
    `linear-gradient(${angle}, var(--ai-color-primary) 0 100%) center / ${angle === '90deg' ? `100% ${resolveSize('thickness', 'md')}` : `${resolveSize('thickness', 'md')} 100%`} no-repeat, ` +
      `linear-gradient(${angle === '90deg' ? '90deg' : '180deg'}, color-mix(in srgb, var(--ai-color-surface) 80%, var(--ai-color-text)) 0%, var(--ai-color-surface) 45%, var(--ai-color-surface-container) 100%)`,
  );

/** The track thickness, on the thickness unit (a size on the `step` axis). */
const trackHeight = /* @__PURE__ */ scaleGroup({
  sites: { '--ai-slider-track-height': { domain: 'thickness', factors: [3] } },
  none: false,
  ladder: 'size3',
  defaultStep: 'md',
});

/** The thumb: its shape tags the sum and both shapes carry the size, so a shift of the size never changes the shape. */
const thumb = /* @__PURE__ */ sumGroup({
  tag: 'shape',
  defaultTag: 'round',
  cases: [
    {
      tag: 'round',
      fields: {
        size: /* @__PURE__ */ leafGroup(
          /* @__PURE__ */ scaleGroup({
            sites: {
              '--ai-slider-thumb-size': { domain: 'control', factors: [THUMB] },
              '--ai-slider-thumb-width': { domain: 'control', factors: [THUMB] },
              '--ai-slider-thumb-height': { domain: 'control', factors: [THUMB] },
            },
            none: false,
            ladder: 'size3',
            defaultStep: 'md',
          }),
          'step',
        ),
        fixed: /* @__PURE__ */ constGroup({
          '--ai-slider-thumb-radius': /* @__PURE__ */ css.length('50%'),
          '--ai-slider-thumb-face': ROUND_FACE,
          '--ai-slider-thumb-face-vertical': ROUND_FACE,
        }, { '--ai-slider-thumb-radius': 'length' }),
      },
    },
    {
      tag: 'cap',
      fields: {
        size: /* @__PURE__ */ leafGroup(
          /* @__PURE__ */ scaleGroup({
            sites: {
              '--ai-slider-thumb-size': { domain: 'control', factors: [THUMB] },
              '--ai-slider-thumb-width': { domain: 'control', factors: [THUMB * 0.6] },
              '--ai-slider-thumb-height': { domain: 'control', factors: [THUMB * 1.2] },
            },
            none: false,
            ladder: 'size3',
            defaultStep: 'md',
          }),
          'step',
        ),
        fixed: /* @__PURE__ */ constGroup({
          '--ai-slider-thumb-radius': /* @__PURE__ */ css.length('var(--ai-radius-sm)'),
          '--ai-slider-thumb-face': /* @__PURE__ */ capFace('180deg'),
          '--ai-slider-thumb-face-vertical': /* @__PURE__ */ capFace('90deg'),
        }, { '--ai-slider-thumb-radius': 'length' }),
      },
    },
  ],
});

/**
 * Draw a detent tick on the track at every `step` (only when the slider has at most 32 steps, so a 0 to 100 slider
 * stays clean). The tick colour, or `transparent` when off. Pairs with `cap`.
 */
const detents = /* @__PURE__ */ choiceGroup({
  field: 'mode',
  vars: { '--ai-slider-detents': 'color' },
  options: ['off', 'on'],
  defaultOption: 'off',
  emit: (mode) => ({
    '--ai-slider-detents': css.color(mode === 'on' ? 'color-mix(in srgb, var(--ai-color-text-muted) 75%, transparent)' : 'transparent'),
  }),
});

export const sliderGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'slider',
  name: '🎚️ Slider Track & Thumb',
  category: 'Form Controls',
  groups: { trackHeight, thumb, detents },
});

export type SliderSliceGroups = typeof sliderGrouped.groups;
/** The slider slice state: `{ trackHeight; thumb; detents }`. */
export type SliderSliceState = SliceState<SliderSliceGroups>;
/** A slider override: any subset of the groups; a group replaces the theme's whole. */
export type SliderSlicePatch = SlicePatch<SliderSliceGroups>;

export const defaultSliderState: SliderSliceState = /* @__PURE__ */ (() => sliderGrouped.defaultState)();

export function getSliderVariables(state: SliderSliceState = defaultSliderState): Record<string, string> {
  return sliderGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const SliderThemeSlice: ThemeSlice<SliderSliceState, Record<string, string>, SliderSlicePatch> = /* @__PURE__ */ (() => ({
  ...sliderGrouped.theme,
  id: 'slider',
  name: '🎚️ Slider Track & Thumb',
}))();
