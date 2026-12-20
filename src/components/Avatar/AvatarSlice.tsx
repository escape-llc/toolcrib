import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { type Size5, type SizeNone } from '../../theme/scale';
import { constGroup } from '../../theme/groups/constGroup';
import { scaleGroup } from '../../theme/groups/scaleGroup';
import { leafGroup, sumGroup } from '../../theme/groups/sumGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    avatar: Partial<AvatarSliceState>;
  }
  interface ToolcribSlicePatchMap {
    avatar: AvatarSlicePatch;
  }
}

/** @barrelExport */
export type AvatarRadius = Size5 | SizeNone;

/**
 * The corner, a sum: `round` is the one fully-round radius (a percentage, so not on the rem ladder) and carries no
 * radius; `rounded` carries the radius step. Both cases own `--ai-avatar-radius`, so a flip never leaves it stale.
 */
const corner = /* @__PURE__ */ sumGroup({
  tag: 'kind',
  defaultTag: 'round',
  cases: [
    {
      tag: 'round',
      fields: { fixed:/* @__PURE__ */ constGroup({ '--ai-avatar-radius': /* @__PURE__ */ css.length('50%') }, 'length') },
    },
    {
      tag: 'rounded',
      fields: {
        radius: /* @__PURE__ */ leafGroup(
          /* @__PURE__ */ scaleGroup({
            sites: { '--ai-avatar-radius': { domain: 'radius', factors: [1] } },
            none: true,
            ladder: 'size5',
            defaultStep: 'md',
          }),
          'step',
        ),
      },
    },
  ],
});

export const avatarGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'avatar',
  name: '🖼️ Avatar Radius',
  category: 'Data Display',
  groups: { corner },
});

export type AvatarSliceGroups = typeof avatarGrouped.groups;
/** The avatar slice state: `{ corner }`, `{ kind: 'round' }` or `{ kind: 'rounded', radius }`. */
export type AvatarSliceState = SliceState<AvatarSliceGroups>;
/** An avatar override: any subset of the groups; a group replaces the theme's whole. */
export type AvatarSlicePatch = SlicePatch<AvatarSliceGroups>;

export const defaultAvatarState: AvatarSliceState = /* @__PURE__ */ (() => avatarGrouped.defaultState)();

export function getAvatarVariables(state: AvatarSliceState = defaultAvatarState): Record<string, string> {
  return avatarGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const AvatarThemeSlice: ThemeSlice<AvatarSliceState, Record<string, string>, AvatarSlicePatch> = /* @__PURE__ */ (() => ({
  ...avatarGrouped.theme,
  id: 'avatar',
  name: '🖼️ Avatar Radius',
}))();
