import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type Group, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { resolveSize, unitlessValue, type Size3, type Size5, type SizeNone } from '../../theme/scale';
import { choiceGroup } from '../../theme/groups/choiceGroup';
import { shadowGroup } from '../../theme/groups/shadowGroup';
import { stepGroup, type Step } from '../../theme/groups/stepGroup';
import { mapStep } from '../../theme/groups/mapStep';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    chart: Partial<ChartSliceState>;
  }
  interface ToolcribSlicePatchMap {
    chart: ChartSlicePatch;
  }
}

/** @barrelExport */
export type ChartGridStyle = 'visible' | 'hidden';
export type ChartTooltipShadow = Size3 | SizeNone;
export type ChartHoverEmphasis = Size3;

/** The gridlines: visible or hidden (a choice, so no shift). */
const grid = /* @__PURE__ */ choiceGroup({
  field: 'style',
  vars: { '--ai-chart-grid-opacity': 'alpha' },
  options: ['visible', 'hidden'],
  defaultOption: 'visible',
  emit: (style) => ({ '--ai-chart-grid-opacity': css.alpha(style === 'hidden' ? '0' : '1') }),
});

/** The tooltip shadow depth, or `none`. */
const tooltip = /* @__PURE__ */ shadowGroup({ var: '--ai-chart-tooltip-shadow', layers: [[0.5, 1.5, -0.25, 0.3]] });

/** The hover emphasis: one step drives the brightness (an alpha-unit ratio) and, through `mapStep`, the ring width (a blur-unit length). */
const hover = /* @__PURE__ */ (() => {
  const brightness = stepGroup({
    var: '--ai-chart-hover-brightness',
    kind: 'ratio',
    ladder: 'size3',
    none: false,
    defaultStep: 'md',
    render: (step) => unitlessValue(step, 0.2, 1),
  });
  // `mapStep` takes a Size5 step group; this one is on the Size3 ladder, and the map is its own (the carrier is the group's).
  return mapStep(brightness as unknown as Group<Step<Size5>, '--ai-chart-hover-brightness', true>, {
    var: '--ai-chart-hover-ring-width',
    kind: 'length',
    f: (step) => css.length(resolveSize('blur', step, 0.25)),
  }) as unknown as Group<Step<Size3>, '--ai-chart-hover-brightness' | '--ai-chart-hover-ring-width', true>;
})();

export const chartGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'chart',
  name: '📊 Chart Gridlines, Tooltip & Hover',
  category: 'Data Display',
  groups: { grid, tooltip, hover },
});

export type ChartSliceGroups = typeof chartGrouped.groups;
/** The chart slice state: `{ grid; tooltip; hover }`. */
export type ChartSliceState = SliceState<ChartSliceGroups>;
/** A chart override: any subset of the groups; a group replaces the theme's whole. */
export type ChartSlicePatch = SlicePatch<ChartSliceGroups>;

export const defaultChartState: ChartSliceState = /* @__PURE__ */ (() => chartGrouped.defaultState)();

export function getChartVariables(state: ChartSliceState = defaultChartState): Record<string, string> {
  return chartGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ChartThemeSlice: ThemeSlice<ChartSliceState, Record<string, string>, ChartSlicePatch> = /* @__PURE__ */ (() => ({
  ...chartGrouped.theme,
  id: 'chart',
  name: '📊 Chart Gridlines, Tooltip & Hover',
}))();
