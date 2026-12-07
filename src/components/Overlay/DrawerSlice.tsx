import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE5_STEPS, type Size5, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    drawer: Partial<DrawerSliceState>;
  }
}

/** @barrelExport */
export type DrawerWidth = 'sm' | 'md' | 'lg' | '25vw' | '33vw' | '50vw' | '75vw' | 'full';
export type DrawerPosition = 'right' | 'left' | 'top' | 'bottom';
export type DrawerBackdrop = 'none' | 'subtle' | 'heavy';
export type DrawerHeaderMargin = Size5 | SizeNone;

export interface DrawerSliceState {
  width: DrawerWidth;
  position: DrawerPosition;
  backdropBlur: DrawerBackdrop;
  headerMargin: DrawerHeaderMargin;
  /** Floats the header inset from the drawer edges with rounded corners. */
  detached: boolean;
}

export interface DrawerCSSVariables extends Record<string, string> {
  '--ai-drawer-width': string;
  '--ai-drawer-duration': string;
  '--ai-drawer-easing': string;
  '--ai-drawer-backdrop-blur': string;
  '--ai-drawer-header-margin': string;
  '--ai-drawer-header-border-radius': string;
}

export const defaultDrawerState: DrawerSliceState = {
  width: 'md',
  position: 'right',
  backdropBlur: 'subtle',
  headerMargin: 'none',
  detached: false,
};

const widthMap: Record<DrawerWidth, string> = {
  sm: '20rem',
  md: '26rem',
  lg: '36rem',
  '25vw': '25vw',
  '33vw': '33.333vw',
  '50vw': '50vw',
  '75vw': '75vw',
  full: '100vw',
};

const blurMap: Record<DrawerBackdrop, string> = {
  none: '0rem',
  subtle: '0.125rem',
  heavy: '0.5rem',
};

export function getDrawerVariables(state: DrawerSliceState = defaultDrawerState): DrawerCSSVariables {
  const { width, backdropBlur } = state;
  const detached = state.detached === true;
  const step = fieldStep(state.headerMargin, SIZE5_STEPS, 'none', { none: true });
  // A detached header always floats inset: an unset margin falls back to `md`.
  const margin = detached
    ? spaceTokens(step === 'none' ? 'md' : step, [1.5, 1.5, 1, 1.5])
    : spaceTokens(step, [0, 0, 2, 0]);

  return {
    '--ai-drawer-width': widthMap[width] || widthMap.md,
    '--ai-drawer-duration': 'var(--ai-transition-duration-normal, 250ms)',
    '--ai-drawer-easing': 'var(--ai-transition-easing, cubic-bezier(0.4, 0, 0.2, 1))',
    '--ai-drawer-backdrop-blur': blurMap[backdropBlur] || blurMap.subtle,
    '--ai-drawer-header-margin': margin,
    '--ai-drawer-header-border-radius': detached ? 'var(--ai-radius-md)' : '0',
  };
}

export const DrawerThemeSlice: ThemeSlice<DrawerSliceState, DrawerCSSVariables> = {
  id: 'drawer',
  name: '🪟 Drawer & Retract Dynamics',
  category: 'Overlays',
  defaultState: defaultDrawerState,
  getCSSVariables: getDrawerVariables,
  fieldVars: {
    width: ['--ai-drawer-width'],
    backdropBlur: ['--ai-drawer-backdrop-blur'],
    headerMargin: ['--ai-drawer-header-margin'],
    detached: ['--ai-drawer-header-border-radius', '--ai-drawer-header-margin'],
  },
};
