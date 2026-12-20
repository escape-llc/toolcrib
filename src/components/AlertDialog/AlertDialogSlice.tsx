import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css, withAlpha } from '../../theme/cssKinds';
import { resolveSize, type Size3, type SizeNone } from '../../theme/scale';
import { blurGroup } from '../../theme/groups/blurGroup';
import { stepGroup } from '../../theme/groups/stepGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    alertdialog: Partial<AlertDialogSliceState>;
  }
  interface ToolcribSlicePatchMap {
    alertdialog: AlertDialogSlicePatch;
  }
}

/** Same shape as ModalSlice: AlertDialog is structurally the same overlay, kept as its own slice per the one-slice-per-component convention rather than sharing Modal's. */
/** @barrelExport */
export type AlertDialogBackdropBlur = Size3 | SizeNone;
export type AlertDialogOverlayDarkness = Size3;

/** The backdrop blur step. */
const backdrop = /* @__PURE__ */ blurGroup({ var: '--ai-alertdialog-backdrop-blur', factor: 0.375 });
/** How dark the overlay is: an alpha step, applied to black through `withAlpha` (an alpha is never a color by itself). */
const overlay = /* @__PURE__ */ stepGroup({
  var: '--ai-alertdialog-overlay-bg',
  kind: 'color',
  ladder: 'size3',
  none: false,
  defaultStep: 'md',
  render: (step) => withAlpha(css.color('black'), resolveSize('alpha', step, 1)),
});

export const alertDialogGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'alertdialog',
  name: '⚠️ Alert Dialog Backdrop & Overlay',
  category: 'Overlays',
  groups: { backdrop, overlay },
});

export type AlertDialogSliceGroups = typeof alertDialogGrouped.groups;
/** The alert dialog slice state: `{ backdrop; overlay }`, each a `{ step }`. */
export type AlertDialogSliceState = SliceState<AlertDialogSliceGroups>;
/** An alert dialog override: any subset of the groups; a group replaces the theme's whole. */
export type AlertDialogSlicePatch = SlicePatch<AlertDialogSliceGroups>;

export const defaultAlertDialogState: AlertDialogSliceState = /* @__PURE__ */ (() => alertDialogGrouped.defaultState)();

export function getAlertDialogVariables(state: AlertDialogSliceState = defaultAlertDialogState): Record<string, string> {
  return alertDialogGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const AlertDialogThemeSlice: ThemeSlice<AlertDialogSliceState, Record<string, string>, AlertDialogSlicePatch> = /* @__PURE__ */ (() => ({
  ...alertDialogGrouped.theme,
  id: 'alertdialog',
  name: '⚠️ Alert Dialog Backdrop & Overlay',
}))();
