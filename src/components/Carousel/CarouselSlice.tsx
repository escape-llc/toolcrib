import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { type Size3 } from '../../theme/scale';
import { scaleGroup } from '../../theme/groups/scaleGroup';
import { choiceGroup } from '../../theme/groups/choiceGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    carousel: Partial<CarouselSliceState>;
  }
  interface ToolcribSlicePatchMap {
    carousel: CarouselSlicePatch;
  }
}

/** @barrelExport */
export type CarouselArrowSize = Size3;
export type CarouselDotSize = Size3;
export type CarouselDotSubtheme = 'primary' | 'secondary' | 'success' | 'info';

/** The arrow size: a control-domain step, so `densityShift` never moves it. */
const arrow = /* @__PURE__ */ scaleGroup({
  sites: { '--ai-carousel-arrow-size': { domain: 'control', factors: [1.375] } },
  none: false,
  ladder: 'size3',
  defaultStep: 'md',
});

/** The dot size: a control-domain step. */
const dot = /* @__PURE__ */ scaleGroup({
  sites: { '--ai-carousel-dot-size': { domain: 'control', factors: [0.25] } },
  none: false,
  ladder: 'size3',
  defaultStep: 'md',
});

/** The gap between slides: a control-domain step. */
const gap = /* @__PURE__ */ scaleGroup({
  sites: { '--ai-carousel-slide-gap': { domain: 'control', factors: [0.5] } },
  none: false,
  ladder: 'size3',
  defaultStep: 'md',
});

/** The active dot's colour: one of four palette subthemes (a choice, so no shift). */
const dotActive = /* @__PURE__ */ choiceGroup({
  field: 'subtheme',
  vars: { '--ai-carousel-dot-active-color': 'color' },
  options: ['primary', 'secondary', 'success', 'info'],
  defaultOption: 'primary',
  emit: (subtheme) => ({ '--ai-carousel-dot-active-color': css.color(`var(--ai-color-${subtheme})`) }),
});

export const carouselGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'carousel',
  name: '🎠 Carousel Arrows, Dots & Slide Gap',
  category: 'Data Display',
  groups: { arrow, dot, gap, dotActive },
});

export type CarouselSliceGroups = typeof carouselGrouped.groups;
/** The carousel slice state: `{ arrow; dot; gap; dotActive }`. */
export type CarouselSliceState = SliceState<CarouselSliceGroups>;
/** A carousel override: any subset of the groups; a group replaces the theme's whole. */
export type CarouselSlicePatch = SlicePatch<CarouselSliceGroups>;

export const defaultCarouselState: CarouselSliceState = /* @__PURE__ */ (() => carouselGrouped.defaultState)();

export function getCarouselVariables(state: CarouselSliceState = defaultCarouselState): Record<string, string> {
  return carouselGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const CarouselThemeSlice: ThemeSlice<CarouselSliceState, Record<string, string>, CarouselSlicePatch> = /* @__PURE__ */ (() => ({
  ...carouselGrouped.theme,
  id: 'carousel',
  name: '🎠 Carousel Arrows, Dots & Slide Gap',
}))();
