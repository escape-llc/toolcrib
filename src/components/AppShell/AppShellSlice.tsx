import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size5, type SizeNone } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    appshell: Partial<AppShellSliceState>;
  }
  interface ToolcribSlicePatchMap {
    appshell: AppShellSlicePatch;
  }
}

/**
 * AppShell.Header/.Main already referenced `--ai-appshell-header-padding`/
 * `--ai-appshell-main-padding` as CSS var fallbacks, but nothing ever
 * actually set them — this slice is what makes those variables real
 * instead of permanently falling through to their own hardcoded default.
 */
/** @barrelExport */
export type AppShellDensity = Size5 | SizeNone;

const density = /* @__PURE__ */ spacingGroup({
  sites: {
    '--ai-appshell-header-padding': [1.5, 3],
    '--ai-appshell-main-padding': [2],
    '--ai-appshell-sidebar-padding': [2, 1.5],
    // The sidebar's two sides apart (it writes `padding-block` and `padding-inline` as longhands): the inline one is the
    // inset a container directly inside the sidebar takes over.
    '--ai-appshell-sidebar-padding-block': [2],
    '--ai-appshell-sidebar-inset': [1.5],
    // A sidebar is never zero wide: `none` keeps the `md` width.
    '--ai-appshell-sidebar-width': { factors: [32], noneAs: 'md' },
  },
  none: true,
  defaultStep: 'md',
});

export const appShellGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'appshell',
  name: '🖥️ App Shell Density',
  category: 'Containers',
  groups: { density },
});

export type AppShellSliceGroups = typeof appShellGrouped.groups;
/** The app shell slice state: `{ density }`. */
export type AppShellSliceState = SliceState<AppShellSliceGroups>;
/** An app shell override: any subset of the groups; a group replaces the theme's whole. */
export type AppShellSlicePatch = SlicePatch<AppShellSliceGroups>;

export const defaultAppShellState: AppShellSliceState = /* @__PURE__ */ (() => appShellGrouped.defaultState)();

export function getAppShellVariables(state: AppShellSliceState = defaultAppShellState): Record<string, string> {
  return appShellGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const AppShellThemeSlice: ThemeSlice<AppShellSliceState, Record<string, string>, AppShellSlicePatch> = /* @__PURE__ */ (() => ({
  ...appShellGrouped.theme,
  id: 'appshell',
  name: '🖥️ App Shell Density',
}))();
