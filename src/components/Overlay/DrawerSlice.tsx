import { z } from 'zod';
import { type ThemeSlice } from '../../theme/slice';
import { defineKindedGroup, defineGroupedSlice, assertNever, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { fieldStep, resolveExtent, spaceTokens, SIZE5_STEPS, type Size3, type Size5, type SizeNone } from '../../theme/scale';
import { blurGroup } from '../../theme/groups/blurGroup';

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
/** The constant motion tokens. No field, so no state; the group exists so the slice owns the variables. */
export type DrawerMotion = Record<string, never>;

const DEFAULT_SIZE: DrawerSize = { fill: false, extent: 'md' };
const DEFAULT_PLACEMENT: DrawerPlacement = { position: 'right' };
const DEFAULT_HEADER: DrawerHeader = { detached: false, margin: 'none' };
const POSITIONS: [DrawerPosition, ...DrawerPosition[]] = ['right', 'left', 'top', 'bottom'];
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

const size = defineKindedGroup({
  vars: { '--ai-drawer-width': 'length', '--ai-drawer-height': 'length' },
  defaultValue: DEFAULT_SIZE,
  emit: (s: DrawerSize) =>
    s.fill
      ? { '--ai-drawer-width': css.length('100vw'), '--ai-drawer-height': css.length('100vh') }
      : { '--ai-drawer-width': css.length(resolveExtent(s.extent, 'inline')), '--ai-drawer-height': css.length(resolveExtent(s.extent, 'block')) },
  normalize: (input): DrawerSize =>
    isRecord(input) && input.fill === true ? { fill: true } : { fill: false, extent: fieldStep(isRecord(input) ? input.extent : undefined, SIZE5_STEPS, 'md') as Size5 },
  schema: () =>
    z.discriminatedUnion('fill', [z.strictObject({ fill: z.literal(true) }), z.strictObject({ fill: z.literal(false), extent: z.enum(SIZE5_STEPS) })]),
});

const placement = defineKindedGroup({
  vars: {},
  defaultValue: DEFAULT_PLACEMENT,
  emit: () => ({}),
  normalize: (input): DrawerPlacement => ({
    position: isRecord(input) && POSITIONS.includes(input.position as DrawerPosition) ? (input.position as DrawerPosition) : DEFAULT_PLACEMENT.position,
  }),
  schema: () => z.strictObject({ position: z.enum(POSITIONS) }),
});

const backdrop = blurGroup({ var: '--ai-drawer-backdrop-blur', factor: 0.25 });

const header = defineKindedGroup({
  vars: { '--ai-drawer-header-margin': 'length', '--ai-drawer-header-border-radius': 'length' },
  defaultValue: DEFAULT_HEADER,
  emit: (h: DrawerHeader) => {
    // An override reaches `emit` unparsed, so the margin is coerced here too (an unknown step is the default `none`).
    const margin = fieldStep(h.margin, SIZE5_STEPS, 'none', { none: true });
    switch (h.detached) {
      case true:
        return { '--ai-drawer-header-margin': spaceTokens(margin === 'none' ? 'md' : margin, [1.5, 1.5, 1, 1.5]), '--ai-drawer-header-border-radius': css.length('var(--ai-radius-md)') };
      case false:
        return { '--ai-drawer-header-margin': spaceTokens(margin, [0, 0, 2, 0]), '--ai-drawer-header-border-radius': css.length('0') };
      default:
        return assertNever(h);
    }
  },
  normalize: (input): DrawerHeader => {
    const margin = fieldStep(isRecord(input) ? input.margin : undefined, SIZE5_STEPS, 'none', { none: true });
    // A detached header always floats inset: a missing margin is `md`.
    return isRecord(input) && input.detached === true ? { detached: true, margin: margin === 'none' ? 'md' : margin } : { detached: false, margin };
  },
  schema: () =>
    z.discriminatedUnion('detached', [
      z.strictObject({ detached: z.literal(false), margin: z.enum([...SIZE5_STEPS, 'none']) }),
      z.strictObject({ detached: z.literal(true), margin: z.enum(SIZE5_STEPS) }),
    ]),
});

const motion = defineKindedGroup({
  vars: { '--ai-drawer-duration': 'other', '--ai-drawer-easing': 'other' },
  defaultValue: {} as DrawerMotion,
  emit: () => ({
    '--ai-drawer-duration': css.other('var(--ai-duration-normal, 250ms)'),
    '--ai-drawer-easing': css.other('var(--ai-easing, cubic-bezier(0.4, 0, 0.2, 1))'),
  }),
  normalize: (): DrawerMotion => ({}),
  schema: () => z.strictObject({}) as unknown as z.ZodType<DrawerMotion>,
});

export const drawerGrouped = defineGroupedSlice({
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

export const defaultDrawerState: DrawerSliceState = drawerGrouped.defaultState;

export function getDrawerVariables(state: DrawerSliceState = defaultDrawerState): Record<string, string> {
  return drawerGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const DrawerThemeSlice: ThemeSlice<DrawerSliceState, Record<string, string>, DrawerSlicePatch> = {
  ...drawerGrouped.theme,
  id: 'drawer',
  name: '🪟 Drawer & Retract Dynamics',
};
