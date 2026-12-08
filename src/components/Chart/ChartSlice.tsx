import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, resolveSize, shadowValue, unitlessValue, SIZE3_STEPS, type Size3, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    chart: Partial<ChartSliceState>;
  }
}

/** @barrelExport */
export type ChartGridStyle = 'visible' | 'hidden';
export type ChartTooltipShadow = Size3 | SizeNone;
export type ChartHoverEmphasis = Size3;

export interface ChartSliceState {
  gridStyle: ChartGridStyle;
  tooltipShadow: ChartTooltipShadow;
  hoverEmphasis: ChartHoverEmphasis;
}

export interface ChartCSSVariables extends Record<string, string> {
  '--ai-chart-grid-opacity': string;
  '--ai-chart-tooltip-shadow': string;
  '--ai-chart-hover-brightness': string;
  '--ai-chart-hover-ring-width': string;
}

export const defaultChartState: ChartSliceState = {
  gridStyle: 'visible',
  tooltipShadow: 'md',
  hoverEmphasis: 'md',
};

export function getChartVariables(state: ChartSliceState = defaultChartState): ChartCSSVariables {
  const shadow = fieldStep(state.tooltipShadow, SIZE3_STEPS, 'md', { none: true });
  const emphasis = fieldStep(state.hoverEmphasis, SIZE3_STEPS, 'md');
  return {
    '--ai-chart-grid-opacity': state.gridStyle === 'hidden' ? '0' : '1',
    '--ai-chart-tooltip-shadow': shadowValue(shadow, [[0.5, 1.5, -0.25, 0.3]]),
    '--ai-chart-hover-brightness': unitlessValue(emphasis, 0.2, 1),
    '--ai-chart-hover-ring-width': resolveSize('blur', emphasis, 0.25),
  };
}

export const ChartThemeSlice: ThemeSlice<ChartSliceState, ChartCSSVariables> = {
  id: 'chart',
  name: '📊 Chart Gridlines, Tooltip & Hover',
  category: 'Data Display',
  defaultState: defaultChartState,
  getCSSVariables: getChartVariables,
  fieldVars: {
    gridStyle: ['--ai-chart-grid-opacity'],
    tooltipShadow: ['--ai-chart-tooltip-shadow'],
    hoverEmphasis: ['--ai-chart-hover-brightness', '--ai-chart-hover-ring-width'],
  },
};
