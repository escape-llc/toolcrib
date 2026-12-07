import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, resolveSize, SIZE5_STEPS, type Size5, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    appshell: Partial<AppShellSliceState>;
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

export interface AppShellSliceState {
  density: AppShellDensity;
}

export interface AppShellCSSVariables extends Record<string, string> {
  '--ai-appshell-header-padding': string;
  '--ai-appshell-main-padding': string;
  '--ai-appshell-sidebar-padding': string;
  '--ai-appshell-sidebar-width': string;
}

export const defaultAppShellState: AppShellSliceState = {
  density: 'md',
};

export function getAppShellVariables(state: AppShellSliceState = defaultAppShellState): AppShellCSSVariables {
  const step = fieldStep(state.density, SIZE5_STEPS, 'md', { none: true });
  return {
    '--ai-appshell-header-padding': spaceTokens(step, [1.5, 3]),
    '--ai-appshell-main-padding': spaceTokens(step, [2]),
    '--ai-appshell-sidebar-padding': spaceTokens(step, [2, 1.5]),
    // A sidebar is never zero wide: `none` keeps the `md` width.
    '--ai-appshell-sidebar-width': resolveSize('space', step === 'none' ? 'md' : step, 32),
  };
}

export const AppShellThemeSlice: ThemeSlice<AppShellSliceState, AppShellCSSVariables> = {
  id: 'appshell',
  name: '🖥️ App Shell Density',
  category: 'Containers',
  defaultState: defaultAppShellState,
  getCSSVariables: getAppShellVariables,
  fieldVars: {
    density: [
      '--ai-appshell-header-padding',
      '--ai-appshell-main-padding',
      '--ai-appshell-sidebar-padding',
      '--ai-appshell-sidebar-width',
    ],
  },
};
