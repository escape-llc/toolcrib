import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size5 } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    fileUpload: Partial<FileUploadSliceState>;
  }
  interface ToolcribSlicePatchMap {
    fileUpload: FileUploadSlicePatch;
  }
}

/** @barrelExport */
export type FileUploadDensity = Size5;

/** The dropzone padding: one step of the spacing scale, so it moves with `densityShift`. */
const density = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-fileupload-dropzone-padding': [3] },
  none: false,
  defaultStep: 'md',
});

export const fileUploadGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'fileUpload',
  name: '📤 File Upload Dropzone Density',
  category: 'Form Controls',
  groups: { density },
});

export type FileUploadSliceGroups = typeof fileUploadGrouped.groups;
/** The file upload slice state: `{ density }`, a `{ step }`. */
export type FileUploadSliceState = SliceState<FileUploadSliceGroups>;
/** A file upload override: any subset of the groups; a group replaces the theme's whole. */
export type FileUploadSlicePatch = SlicePatch<FileUploadSliceGroups>;

export const defaultFileUploadState: FileUploadSliceState = /* @__PURE__ */ (() => fileUploadGrouped.defaultState)();

export function getFileUploadVariables(state: FileUploadSliceState = defaultFileUploadState): Record<string, string> {
  return fileUploadGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const FileUploadThemeSlice: ThemeSlice<FileUploadSliceState, Record<string, string>, FileUploadSlicePatch> = /* @__PURE__ */ (() => ({
  ...fileUploadGrouped.theme,
  id: 'fileUpload',
  name: '📤 File Upload Dropzone Density',
}))();
