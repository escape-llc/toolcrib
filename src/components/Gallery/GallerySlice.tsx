import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { choiceGroup } from '../../theme/groups/choiceGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    gallery: Partial<GallerySliceState>;
  }
  interface ToolcribSlicePatchMap {
    gallery: GallerySlicePatch;
  }
}

/** @barrelExport */
export type GalleryThumbnailAspectRatio = 'square' | 'landscape' | 'portrait' | 'auto';

const ASPECT_RATIOS: Record<GalleryThumbnailAspectRatio, string> = {
  square: '1 / 1',
  landscape: '16 / 9',
  portrait: '3 / 4',
  auto: 'auto',
};

/** The thumbnails' shape: one of a few named aspect ratios. */
const thumbnail = /* @__PURE__ */ choiceGroup({
  field: 'aspectRatio',
  vars: { '--ai-gallery-thumbnail-aspect-ratio': 'other' },
  options: ['square', 'landscape', 'portrait', 'auto'],
  defaultOption: 'square',
  emit: (aspectRatio) => ({ '--ai-gallery-thumbnail-aspect-ratio': css.other(ASPECT_RATIOS[aspectRatio]) }),
});

export const galleryGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'gallery',
  name: '🖼️ Gallery Thumbnail Aspect Ratio',
  category: 'Data Display',
  groups: { thumbnail },
});

export type GallerySliceGroups = typeof galleryGrouped.groups;
/** The gallery slice state: `{ thumbnail }`. */
export type GallerySliceState = SliceState<GallerySliceGroups>;
/** A gallery override: any subset of the groups; a group replaces the theme's whole. */
export type GallerySlicePatch = SlicePatch<GallerySliceGroups>;

export const defaultGalleryState: GallerySliceState = /* @__PURE__ */ (() => galleryGrouped.defaultState)();

export function getGalleryVariables(state: GallerySliceState = defaultGalleryState): Record<string, string> {
  return galleryGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const GalleryThemeSlice: ThemeSlice<GallerySliceState, Record<string, string>, GallerySlicePatch> = /* @__PURE__ */ (() => ({
  ...galleryGrouped.theme,
  id: 'gallery',
  name: '🖼️ Gallery Thumbnail Aspect Ratio',
}))();
