import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, resolveExtent, resolveSize, spaceTokens, SIZE3_STEPS, SIZE5_STEPS, type Size3, type Size5, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    drawer: Partial<DrawerSliceState>;
  }
}

export type DrawerPosition = 'right' | 'left' | 'top' | 'bottom';
export type DrawerBackdrop = Size3 | SizeNone;
export type DrawerHeaderMargin = Size5 | SizeNone;

export interface DrawerSliceState {
  /** The drawer's size on its own axis: a step of the extent domain (viewport-relative). */
  extent: Size5;
  /** Fills the whole viewport on the drawer's axis, ignoring `extent` and the scale. */
  fill: boolean;
  position: DrawerPosition;
  backdropBlur: DrawerBackdrop;
  headerMargin: DrawerHeaderMargin;
  /** Floats the header inset from the drawer edges with rounded corners. */
  detached: boolean;
}

export interface DrawerCSSVariables extends Record<string, string> {
  '--ai-drawer-width': string;
  '--ai-drawer-height': string;
  '--ai-drawer-duration': string;
  '--ai-drawer-easing': string;
  '--ai-drawer-backdrop-blur': string;
  '--ai-drawer-header-margin': string;
  '--ai-drawer-header-border-radius': string;
}

export const defaultDrawerState: DrawerSliceState = {
  extent: 'md',
  fill: false,
  position: 'right',
  backdropBlur: 'md',
  headerMargin: 'none',
  detached: false,
};

export function getDrawerVariables(state: DrawerSliceState = defaultDrawerState): DrawerCSSVariables {
  const extent = fieldStep(state.extent, SIZE5_STEPS, 'md') as Size5;
  const fill = state.fill === true;
  const blur = fieldStep(state.backdropBlur, SIZE3_STEPS, 'md', { none: true });
  const detached = state.detached === true;
  const step = fieldStep(state.headerMargin, SIZE5_STEPS, 'none', { none: true });
  // A detached header always floats inset: an unset margin falls back to `md`.
  const margin = detached
    ? spaceTokens(step === 'none' ? 'md' : step, [1.5, 1.5, 1, 1.5])
    : spaceTokens(step, [0, 0, 2, 0]);

  return {
    '--ai-drawer-width': fill ? '100vw' : resolveExtent(extent, 'inline'),
    '--ai-drawer-height': fill ? '100vh' : resolveExtent(extent, 'block'),
    '--ai-drawer-duration': 'var(--ai-transition-duration-normal, 250ms)',
    '--ai-drawer-easing': 'var(--ai-transition-easing, cubic-bezier(0.4, 0, 0.2, 1))',
    '--ai-drawer-backdrop-blur': resolveSize('blur', blur, 0.25),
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
    extent: ['--ai-drawer-width', '--ai-drawer-height'],
    fill: ['--ai-drawer-width', '--ai-drawer-height'],
    backdropBlur: ['--ai-drawer-backdrop-blur'],
    headerMargin: ['--ai-drawer-header-margin'],
    detached: ['--ai-drawer-header-border-radius', '--ai-drawer-header-margin'],
  },
};
