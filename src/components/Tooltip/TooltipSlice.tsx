import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { type Size3 } from '../../theme/scale';
import { choiceGroup } from '../../theme/groups/choiceGroup';
import { constGroup } from '../../theme/groups/constGroup';
import { scaleGroup } from '../../theme/groups/scaleGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    tooltip: Partial<TooltipSliceState>;
  }
  interface ToolcribSlicePatchMap {
    tooltip: TooltipSlicePatch;
  }
}

/** @barrelExport */
export type TooltipTheme = 'dark' | 'light' | 'accent';
export type TooltipSize = Size3;

/** The surface and text colours: one of three themes (a choice, so no shift). `dark` keeps its fixed literals. */
const theme = /* @__PURE__ */ choiceGroup({
  field: 'theme',
  vars: { '--ai-tooltip-bg': 'color', '--ai-tooltip-color': 'color' },
  options: ['dark', 'light', 'accent'],
  defaultOption: 'dark',
  // Issue #402: `accent` resolves to the harmony palette's accent role, not the primary one.
  emit: (option) =>
    option === 'light'
      ? { '--ai-tooltip-bg': css.color('var(--ai-color-surface)'), '--ai-tooltip-color': css.color('var(--ai-color-text)') }
      : option === 'accent'
        ? { '--ai-tooltip-bg': css.color('var(--ai-color-accent)'), '--ai-tooltip-color': css.color('var(--ai-color-on-accent)') }
        : { '--ai-tooltip-bg': css.color('#111827'), '--ai-tooltip-color': css.color('#ffffff') },
});

/**
 * The size: a control-domain step, so `densityShift` never moves it. Padding is a box size on the control unit; the
 * font size is typography-owned (lg keeps the md face so only the box grows).
 */
const size = /* @__PURE__ */ scaleGroup({
  sites: {
    '--ai-tooltip-padding': { domain: 'control', factors: [0.1875, 0.3125] },
    '--ai-tooltip-font-size': (step) => css.length(step === 'sm' ? 'var(--ai-font-size-xs)' : 'var(--ai-font-size-sm)'),
  },
  none: false,
  ladder: 'size3',
  defaultStep: 'md',
});

/** The corner radius: constant. */
const corner = /* @__PURE__ */ constGroup({ '--ai-tooltip-border-radius': /* @__PURE__ */ css.length('var(--ai-radius-sm)') }, 'length');

export const tooltipGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'tooltip',
  name: '💬 Tooltip Styling & Theme',
  category: 'Overlays',
  groups: { theme, size, corner },
});

export type TooltipSliceGroups = typeof tooltipGrouped.groups;
/** The tooltip slice state: `{ theme; size; corner }`. */
export type TooltipSliceState = SliceState<TooltipSliceGroups>;
/** A tooltip override: any subset of the groups; a group replaces the theme's whole. */
export type TooltipSlicePatch = SlicePatch<TooltipSliceGroups>;

export const defaultTooltipState: TooltipSliceState = /* @__PURE__ */ (() => tooltipGrouped.defaultState)();

export function getTooltipVariables(state: TooltipSliceState = defaultTooltipState): Record<string, string> {
  return tooltipGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const TooltipThemeSlice: ThemeSlice<TooltipSliceState, Record<string, string>, TooltipSlicePatch> = /* @__PURE__ */ (() => ({
  ...tooltipGrouped.theme,
  id: 'tooltip',
  name: '💬 Tooltip Styling & Theme',
}))();
