import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { resolveSize, type Size5, type SizeNone } from '../../theme/scale';
import { constGroup } from '../../theme/groups/constGroup';
import { scaleGroup } from '../../theme/groups/scaleGroup';
import { leafGroup, sumGroup } from '../../theme/groups/sumGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    progress: Partial<ProgressSliceState>;
  }
  interface ToolcribSlicePatchMap {
    progress: ProgressSlicePatch;
  }
}

/** @barrelExport */
export type ProgressTrackRadius = Size5 | SizeNone;

/** Radius unit is 0.375rem; 0.625rem / 0.375rem. */
const ROUND_FACTOR = 0.625 / 0.375;

/**
 * The track corner, a sum: `round` is the old pill (the radius unit at the `md` step times a pill factor) and carries
 * no radius; `rounded` carries the radius step. Both cases own `--ai-progress-radius`.
 */
const corner = /* @__PURE__ */ sumGroup({
  tag: 'kind',
  defaultTag: 'round',
  cases: [
    {
      tag: 'round',
      fields: { fixed:/* @__PURE__ */ constGroup({ '--ai-progress-radius': /* @__PURE__ */ resolveSize('radius', 'md', ROUND_FACTOR) }, 'length') },
    },
    {
      tag: 'rounded',
      fields: {
        radius: /* @__PURE__ */ leafGroup(
          /* @__PURE__ */ scaleGroup({
            sites: { '--ai-progress-radius': { domain: 'radius', factors: [1] } },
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

export const progressGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'progress',
  name: '📶 Progress Bar Track Shape',
  category: 'Data Display',
  groups: { corner },
});

export type ProgressSliceGroups = typeof progressGrouped.groups;
/** The progress slice state: `{ corner }`, `{ kind: 'round' }` or `{ kind: 'rounded', radius }`. */
export type ProgressSliceState = SliceState<ProgressSliceGroups>;
/** A progress override: any subset of the groups; a group replaces the theme's whole. */
export type ProgressSlicePatch = SlicePatch<ProgressSliceGroups>;

export const defaultProgressState: ProgressSliceState = /* @__PURE__ */ (() => progressGrouped.defaultState)();

export function getProgressVariables(state: ProgressSliceState = defaultProgressState): Record<string, string> {
  return progressGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ProgressThemeSlice: ThemeSlice<ProgressSliceState, Record<string, string>, ProgressSlicePatch> = /* @__PURE__ */ (() => ({
  ...progressGrouped.theme,
  id: 'progress',
  name: '📶 Progress Bar Track Shape',
}))();
