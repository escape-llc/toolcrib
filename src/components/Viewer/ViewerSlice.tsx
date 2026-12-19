import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { type Size3 } from '../../theme/scale';
import { choiceGroup } from '../../theme/groups/choiceGroup';
import { scaleGroup } from '../../theme/groups/scaleGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    viewer: Partial<ViewerSliceState>;
  }
  interface ToolcribSlicePatchMap {
    viewer: ViewerSlicePatch;
  }
}

/** @barrelExport */
export type ViewerNavButtonSize = Size3;
export type ViewerCaptionStyle = 'plain' | 'contrast';

/** The nav button size: a control-domain step, so `densityShift` never moves it. */
const navButtonSize = /* @__PURE__ */ scaleGroup({
  sites: { '--ai-viewer-nav-button-size': { domain: 'control', factors: [1.375] } },
  none: false,
  ladder: 'size3',
  defaultStep: 'md',
});

/** `'plain'` sits flush with the surrounding surface; `'contrast'` gets a dark bar + light text, for viewers hosted over busy/light media. */
const captionStyle = /* @__PURE__ */ choiceGroup({
  field: 'style',
  vars: { '--ai-viewer-caption-bg': 'color', '--ai-viewer-caption-color': 'color' },
  options: ['plain', 'contrast'],
  defaultOption: 'plain',
  emit: (style) =>
    style === 'contrast'
      ? { '--ai-viewer-caption-bg': css.color('rgba(0, 0, 0, 0.75)'), '--ai-viewer-caption-color': css.color('#ffffff') }
      : { '--ai-viewer-caption-bg': css.color('transparent'), '--ai-viewer-caption-color': css.color('var(--ai-color-text)') },
});

export const viewerGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'viewer',
  name: '🖼️ Viewer Nav Buttons & Caption',
  category: 'Overlays',
  groups: { navButtonSize, captionStyle },
});

export type ViewerSliceGroups = typeof viewerGrouped.groups;
/** The viewer slice state: `{ navButtonSize; captionStyle }`. */
export type ViewerSliceState = SliceState<ViewerSliceGroups>;
/** A viewer override: any subset of the groups; a group replaces the theme's whole. */
export type ViewerSlicePatch = SlicePatch<ViewerSliceGroups>;

export const defaultViewerState: ViewerSliceState = /* @__PURE__ */ (() => viewerGrouped.defaultState)();

export function getViewerVariables(state: ViewerSliceState = defaultViewerState): Record<string, string> {
  return viewerGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ViewerThemeSlice: ThemeSlice<ViewerSliceState, Record<string, string>, ViewerSlicePatch> = /* @__PURE__ */ (() => ({
  ...viewerGrouped.theme,
  id: 'viewer',
  name: '🖼️ Viewer Nav Buttons & Caption',
}))();
