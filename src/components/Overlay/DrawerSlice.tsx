import type { Zod } from '../../theme/patchAlgebra';
import { type ThemeSlice } from '../../theme/slice';
import { defineKindedGroup, defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { fieldStep, resolveExtent, SIZE5_STEPS, type Size3, type Size5, type SizeNone } from '../../theme/scale';
import { blurGroup } from '../../theme/groups/blurGroup';
import { constGroup, type Unit } from '../../theme/groups/constGroup';
import { spacingGroup } from '../../theme/groups/spacingGroup';
import { leafGroup, sumGroup } from '../../theme/groups/sumGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    drawer: Partial<DrawerSliceState>;
  }
  interface ToolcribSlicePatchMap {
    drawer: DrawerSlicePatch;
  }
}

/** @barrelExport */
export type DrawerPosition = 'right' | 'left' | 'top' | 'bottom';
export type DrawerBackdrop = Size3 | SizeNone;
export type DrawerHeaderMargin = Size5 | SizeNone;

/**
 * The drawer's size on its own axis, a sum: `fill` takes the whole viewport and ignores the extent and the
 * scale, so a filled drawer carries no extent. Owns `--ai-drawer-width` and `--ai-drawer-height`.
 */
export type DrawerSize = { fill: true } | { fill: false; extent: Size5 };
/** Which screen edge the drawer slides from (a placement, not a size). Owns no variable. */
export interface DrawerPlacement {
  position: DrawerPosition;
}
/**
 * The header, a sum: a detached header floats inset from the drawer edges with rounded corners and its margin
 * is never zero (there is no `none`; an unset margin was always `md`). The margin factors and the radius both
 * follow `detached`, so they are one group. Owns `--ai-drawer-header-margin` and `--ai-drawer-header-border-radius`.
 */
export type DrawerHeader = { detached: false; margin: Size5 | SizeNone } | { detached: true; margin: Size5 };
/** The constant motion tokens: the unit, no field and no state. */
export type DrawerMotion = Unit;

const DEFAULT_SIZE: DrawerSize = { fill: false, extent: 'md' };
const DEFAULT_PLACEMENT: DrawerPlacement = { position: 'right' };
const POSITIONS: [DrawerPosition, ...DrawerPosition[]] = ['right', 'left', 'top', 'bottom'];
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

const size = /* @__PURE__ */ defineKindedGroup({
  vars: { '--ai-drawer-width': 'length', '--ai-drawer-height': 'length' },
  defaultValue: DEFAULT_SIZE,
  emit: (s: DrawerSize) =>
    s.fill
      ? { '--ai-drawer-width': css.length('100vw'), '--ai-drawer-height': css.length('100vh') }
      : { '--ai-drawer-width': css.length(resolveExtent(s.extent, 'inline')), '--ai-drawer-height': css.length(resolveExtent(s.extent, 'block')) },
  normalize: (input): DrawerSize =>
    isRecord(input) && input.fill === true ? { fill: true } : { fill: false, extent: fieldStep(isRecord(input) ? input.extent : undefined, SIZE5_STEPS, 'md') as Size5 },
  schema: (z: Zod) =>
    z.discriminatedUnion('fill', [z.strictObject({ fill: z.literal(true) }), z.strictObject({ fill: z.literal(false), extent: z.enum(SIZE5_STEPS) })]),
});

const placement = /* @__PURE__ */ defineKindedGroup({
  vars: {},
  defaultValue: DEFAULT_PLACEMENT,
  emit: () => ({}),
  normalize: (input): DrawerPlacement => ({
    position: isRecord(input) && POSITIONS.includes(input.position as DrawerPosition) ? (input.position as DrawerPosition) : DEFAULT_PLACEMENT.position,
  }),
  schema: (z: Zod) => z.strictObject({ position: z.enum(POSITIONS) }),
});

const backdrop = /* @__PURE__ */ blurGroup({ var: '--ai-drawer-backdrop-blur', factor: 0.25 });

/**
 * Both cases own the same two variables (the margin and the radius), so switching `detached` never leaves one
 * stale. The margin is a shared spacing group seen as a bare step (`leafGroup`); the radius is a constant of its case.
 * A detached margin is never `none` (its spacing group has no `none`, so `none` normalizes to the default `md`).
 */
const header = /* @__PURE__ */ sumGroup({
  tag: 'detached',
  defaultTag: false,
  cases: [
    {
      tag: false,
      fields: {
        margin: /* @__PURE__ */ leafGroup(/* @__PURE__ */ spacingGroup({ sites: { '--ai-drawer-header-margin': [0, 0, 2, 0] }, none: true, defaultStep: 'none' }), 'step'),
        radius: /* @__PURE__ */ constGroup({ '--ai-drawer-header-border-radius': /* @__PURE__ */ css.length('0') }, 'length'),
      },
    },
    {
      tag: true,
      fields: {
        margin: /* @__PURE__ */ leafGroup(/* @__PURE__ */ spacingGroup({ sites: { '--ai-drawer-header-margin': [1.5, 1.5, 1, 1.5] }, none: false, defaultStep: 'md' }), 'step'),
        radius: /* @__PURE__ */ constGroup({ '--ai-drawer-header-border-radius': /* @__PURE__ */ css.length('var(--ai-radius-md)') }, 'length'),
      },
    },
  ],
});

/** The constant motion tokens: the terminal group (no value), so the slice owns the variables and nothing can override them. */
const motion = /* @__PURE__ */ constGroup({
  '--ai-drawer-duration': /* @__PURE__ */ css.other('var(--ai-duration-normal)'),
  '--ai-drawer-easing': /* @__PURE__ */ css.other('var(--ai-easing)'),
});

export const drawerGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'drawer',
  name: '🪟 Drawer & Retract Dynamics',
  category: 'Overlays',
  groups: { size, placement, backdrop, header, motion },
});

export type DrawerSliceGroups = typeof drawerGrouped.groups;
/** The drawer slice state: `{ size; placement; backdrop; header; motion }`. */
export type DrawerSliceState = SliceState<DrawerSliceGroups>;
/** A drawer override: any subset of the groups; a group replaces the theme's whole. */
export type DrawerSlicePatch = SlicePatch<DrawerSliceGroups>;

export const defaultDrawerState: DrawerSliceState = /* @__PURE__ */ (() => drawerGrouped.defaultState)();

export function getDrawerVariables(state: DrawerSliceState = defaultDrawerState): Record<string, string> {
  return drawerGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const DrawerThemeSlice: ThemeSlice<DrawerSliceState, Record<string, string>, DrawerSlicePatch> = /* @__PURE__ */ (() => ({
  ...drawerGrouped.theme,
  id: 'drawer',
  name: '🪟 Drawer & Retract Dynamics',
}))();
