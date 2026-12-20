import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { resolveSize, type Size3, type SizeNone } from '../../theme/scale';
import { choiceGroup } from '../../theme/groups/choiceGroup';
import { shadowGroup } from '../../theme/groups/shadowGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    toast: Partial<ToastSliceState>;
  }
  interface ToolcribSlicePatchMap {
    toast: ToastSlicePatch;
  }
}

/** @barrelExport */
export type ToastShadowDepth = Size3 | SizeNone;
export type ToastAccentStyle = 'stripe' | 'border-only';

/** The shadow depth step: two layers. */
const shadow = /* @__PURE__ */ shadowGroup({
  var: '--ai-toast-shadow',
  layers: [
    [1.25, 1.875, -0.375, 0.24],
    [0.5, 0.75, -0.25, 0.12],
  ],
});
/** `'stripe'` draws a thick accent bar on the toast's leading edge; `'border-only'` leaves just the thin status border. */
const accent = /* @__PURE__ */ choiceGroup({
  field: 'style',
  vars: { '--ai-toast-accent-width': 'length' },
  options: ['stripe', 'border-only'],
  defaultOption: 'stripe',
  emit: (style) => ({
    '--ai-toast-accent-width': style === 'stripe' ? resolveSize('thickness', 'md', 2.5) : resolveSize('thickness', 'none'),
  }),
});

export const toastGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'toast',
  name: '🔔 Toast Shadow & Accent Style',
  category: 'Overlays',
  groups: { shadow, accent },
});

export type ToastSliceGroups = typeof toastGrouped.groups;
/** The toast slice state: `{ shadow; accent }`. */
export type ToastSliceState = SliceState<ToastSliceGroups>;
/** A toast override: any subset of the groups; a group replaces the theme's whole. */
export type ToastSlicePatch = SlicePatch<ToastSliceGroups>;

export const defaultToastState: ToastSliceState = /* @__PURE__ */ (() => toastGrouped.defaultState)();

export function getToastVariables(state: ToastSliceState = defaultToastState): Record<string, string> {
  return toastGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ToastThemeSlice: ThemeSlice<ToastSliceState, Record<string, string>, ToastSlicePatch> = /* @__PURE__ */ (() => ({
  ...toastGrouped.theme,
  id: 'toast',
  name: '🔔 Toast Shadow & Accent Style',
}))();
