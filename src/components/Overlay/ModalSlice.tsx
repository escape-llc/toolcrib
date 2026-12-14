import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css, withAlpha } from '../../theme/cssKinds';
import { resolveSize, unitlessValue, type Size3, type SizeNone } from '../../theme/scale';
import { blurGroup } from '../../theme/groups/blurGroup';
import { stepGroup } from '../../theme/groups/stepGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    modal: Partial<ModalSliceState>;
  }
  interface ToolcribSlicePatchMap {
    modal: ModalSlicePatch;
  }
}

/** @barrelExport */
export type ModalBackdropBlur = Size3 | SizeNone;
export type ModalOverlayDarkness = Size3;
export type ModalNestedRecede = Size3 | SizeNone;

// Three independent fields (every combination is valid, none is computed from another), so three groups.
/** The backdrop blur step. */
const backdrop = /* @__PURE__ */ blurGroup({ var: '--ai-modal-backdrop-blur', factor: 0.375 });
/** How dark the overlay is: an alpha step, applied to black through `withAlpha` (an alpha is never a color by itself). */
const overlay = /* @__PURE__ */ stepGroup({
  var: '--ai-modal-overlay-bg',
  kind: 'color',
  ladder: 'size3',
  none: false,
  defaultStep: 'md',
  render: (step) => withAlpha(css.color('black'), resolveSize('alpha', step, 1)),
});
/** How far a Modal shrinks back, per level, while a dialog is open on top of it: scale(1 - step * --nested-dialogs). */
const recede = /* @__PURE__ */ stepGroup({
  var: '--ai-modal-nested-scale-step',
  kind: 'ratio',
  ladder: 'size3',
  none: true,
  defaultStep: 'md',
  render: (step) => unitlessValue(step, 0.08),
});

export const modalGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'modal',
  name: '🪧 Modal Backdrop & Overlay',
  category: 'Overlays',
  groups: { backdrop, overlay, recede },
});

export type ModalSliceGroups = typeof modalGrouped.groups;
/** The modal slice state: `{ backdrop; overlay; recede }`, each a `{ step }`. */
export type ModalSliceState = SliceState<ModalSliceGroups>;
/** A modal override: any subset of the groups; a group replaces the theme's whole. */
export type ModalSlicePatch = SlicePatch<ModalSliceGroups>;

export const defaultModalState: ModalSliceState = /* @__PURE__ */ (() => modalGrouped.defaultState)();

export function getModalVariables(state: ModalSliceState = defaultModalState): Record<string, string> {
  return modalGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ModalThemeSlice: ThemeSlice<ModalSliceState, Record<string, string>, ModalSlicePatch> = /* @__PURE__ */ (() => ({
  ...modalGrouped.theme,
  id: 'modal',
  name: '🪧 Modal Backdrop & Overlay',
}))();
