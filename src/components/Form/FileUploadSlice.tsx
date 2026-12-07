import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE5_STEPS, type Size5 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    fileUpload: Partial<FileUploadSliceState>;
  }
}

/** @barrelExport */
export type FileUploadDensity = Size5;

export interface FileUploadSliceState {
  density: FileUploadDensity;
}

export interface FileUploadCSSVariables extends Record<string, string> {
  '--ai-fileupload-dropzone-padding': string;
}

export const defaultFileUploadState: FileUploadSliceState = {
  density: 'md',
};

export function getFileUploadVariables(state: FileUploadSliceState = defaultFileUploadState): FileUploadCSSVariables {
  return {
    '--ai-fileupload-dropzone-padding': spaceTokens(fieldStep(state.density, SIZE5_STEPS, 'md'), [3]),
  };
}

export const FileUploadThemeSlice: ThemeSlice<FileUploadSliceState, FileUploadCSSVariables> = {
  id: 'fileUpload',
  name: '📤 File Upload Dropzone Density',
  category: 'Form Controls',
  defaultState: defaultFileUploadState,
  getCSSVariables: getFileUploadVariables,
  fieldVars: {
    density: ['--ai-fileupload-dropzone-padding'],
  },
};
