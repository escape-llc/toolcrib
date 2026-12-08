import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, sizeTokens, SIZE3_STEPS, type Size3 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    datepicker: Partial<DatePickerSliceState>;
  }
}

/** @barrelExport */
export type DatePickerCellSize = Size3;

export interface DatePickerSliceState {
  cellSize: DatePickerCellSize;
}

export interface DatePickerCSSVariables extends Record<string, string> {
  '--ai-datepicker-cell-size': string;
  '--ai-datepicker-popover-padding': string;
}

export const defaultDatePickerState: DatePickerSliceState = {
  cellSize: 'md',
};

export function getDatePickerVariables(state: DatePickerSliceState = defaultDatePickerState): DatePickerCSSVariables {
  const step = fieldStep(state.cellSize, SIZE3_STEPS, 'md');
  return {
    '--ai-datepicker-cell-size': sizeTokens('control', step, [1.125]),
    '--ai-datepicker-popover-padding': sizeTokens('control', step, [0.375]),
  };
}

export const DatePickerThemeSlice: ThemeSlice<DatePickerSliceState, DatePickerCSSVariables> = {
  id: 'datepicker',
  name: '📅 Date Picker Grid Cell Size',
  category: 'Form Controls',
  defaultState: defaultDatePickerState,
  getCSSVariables: getDatePickerVariables,
  fieldVars: {
    cellSize: ['--ai-datepicker-cell-size', '--ai-datepicker-popover-padding'],
  },
};
