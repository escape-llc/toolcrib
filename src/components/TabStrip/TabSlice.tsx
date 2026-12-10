import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, resolveSize, sizeTokens, SIZE3_STEPS, SIZE5_STEPS, type Size3, type Size5, type SizeHairline, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    tab: Partial<TabSliceState>;
  }
}

/** @barrelExport */
export type TabVariant = 'pills' | 'underline' | 'cards' | 'segment';
export type TabSize = Size3;
export type TabActiveBorderWidth = Size5 | SizeNone | SizeHairline;
export type TabPanelTransition = 'fade' | 'scale-fade' | 'none';

export interface TabSliceState {
  variant: TabVariant;
  size: TabSize;
  activeSubtheme: 'primary' | 'secondary' | 'success' | 'info';
  panelTransition: TabPanelTransition;
  activeBorderWidth: TabActiveBorderWidth;
}

export interface TabCSSVariables extends Record<string, string> {
  '--ai-tab-padding': string;
  '--ai-tab-font-size': string;
  '--ai-tab-border-radius': string;
  '--ai-tab-active-bg': string;
  '--ai-tab-active-color': string;
  '--ai-tab-active-border': string;
  '--ai-tab-inactive-color': string;
  '--ai-tab-panel-animation': string;
}

export const defaultTabState: TabSliceState = {
  variant: 'pills',
  size: 'md',
  activeSubtheme: 'primary',
  panelTransition: 'fade',
  activeBorderWidth: 'hairline',
};

const fontSizeMap: Record<TabSize, string> = {
  sm: 'var(--ai-font-size-xs)',
  md: 'var(--ai-font-size-md)',
  lg: 'var(--ai-font-size-lg)',
};

export function getTabVariables(state: TabSliceState = defaultTabState): TabCSSVariables {
  const { variant, size, activeSubtheme, panelTransition, activeBorderWidth } = state;

  const step = fieldStep(size, SIZE3_STEPS, 'md') as TabSize;
  const padding = sizeTokens('control', step, [0.25, 0.4375]);
  const fontSize = fontSizeMap[step];

  let activeColor = 'var(--ai-color-primary, #3b82f6)';
  if (activeSubtheme === 'secondary') activeColor = 'var(--ai-color-secondary, #64748b)';
  if (activeSubtheme === 'success') activeColor = 'var(--ai-subtheme-success, #10b981)';
  if (activeSubtheme === 'info') activeColor = 'var(--ai-subtheme-info, #0284c7)';

  // For TEXT specifically -- every variant here renders the active tab's
  // label in `activeColor` sitting on a near-white/neutral surface
  // background (none of the four variants below fill the tab with a solid
  // `activeColor` background), and the raw hue on its own measures under AA
  // contrast (axe: color-contrast) against that surface. `-readable`/`-text`
  // are harmonies.ts-generated, WCAG-AA-checked-against-bgSurface hsl()
  // literals (see GeneratedPalette.primaryReadable's own doc comment) --
  // not a live color-mix()/relative-color CSS expression (tried first):
  // those compute to a `color(srgb ...)` value in this Chromium/axe-core
  // combination, which axe's contrast checker doesn't parse reliably,
  // reporting a false failure even once the actual ratio measured well
  // above 4.5:1 by hand. `activeColor` itself stays undarkened for the
  // 'underline' variant's border below, which doesn't have this problem (a
  // border isn't held to text contrast rules).
  let activeTextColor = 'var(--ai-color-primary-readable, #1e3a8a)';
  if (activeSubtheme === 'secondary') activeTextColor = 'var(--ai-color-secondary-readable, #334155)';
  if (activeSubtheme === 'success') activeTextColor = 'var(--ai-subtheme-success-text, #047857)';
  if (activeSubtheme === 'info') activeTextColor = 'var(--ai-subtheme-info-text, #075985)';

  let borderRadius = 'var(--ai-radius-md)';
  let activeBg = 'var(--ai-bg-surface, #ffffff)';
  let activeBorder = 'none';

  if (variant === 'underline') {
    borderRadius = '0';
    activeBg = 'transparent';
    activeBorder = `${resolveSize('thickness', 'md')} solid ${activeColor}`;
  } else if (variant === 'cards') {
    borderRadius = 'var(--ai-radius-md) var(--ai-radius-md) 0 0';
    activeBg = 'var(--ai-bg-surface, #ffffff)';
    const width = sizeTokens('thickness', fieldStep(activeBorderWidth, SIZE5_STEPS, 'hairline', { none: true, hairline: true }), [1]);
    activeBorder = `${width} solid var(--ai-border, #e5e7eb)`;
  } else if (variant === 'segment') {
    borderRadius = 'var(--ai-radius-sm)';
    activeBg = 'var(--ai-bg-surface, #ffffff)';
    activeBorder = 'none';
  }

  let panelAnimation = 'none';
  if (panelTransition === 'fade') {
    panelAnimation = 'ai-fade-in var(--ai-transition-duration-normal, 0.22s) var(--ai-transition-easing, ease)';
  } else if (panelTransition === 'scale-fade') {
    panelAnimation = 'ai-scale-in var(--ai-transition-duration-normal, 0.22s) var(--ai-transition-easing, ease)';
  }

  return {
    '--ai-tab-padding': padding,
    '--ai-tab-font-size': fontSize,
    '--ai-tab-border-radius': borderRadius,
    '--ai-tab-active-bg': activeBg,
    '--ai-tab-active-color': activeTextColor,
    '--ai-tab-active-border': activeBorder,
    '--ai-tab-inactive-color': 'var(--ai-text-secondary, #6b7280)',
    '--ai-tab-panel-animation': panelAnimation,
  };
}

export const TabThemeSlice: ThemeSlice<TabSliceState, TabCSSVariables> = {
  id: 'tab',
  name: '📑 Tab Group Panels & Variants',
  category: 'Data Display',
  defaultState: defaultTabState,
  getCSSVariables: getTabVariables,
  fieldVars: {
    // variant and activeSubtheme both feed the "active tab" cluster —
    // e.g. the 'underline' variant's border colour is derived from
    // activeSubtheme's colour, so either field touches all three.
    variant: ['--ai-tab-border-radius', '--ai-tab-active-bg', '--ai-tab-active-color', '--ai-tab-active-border'],
    activeSubtheme: ['--ai-tab-active-bg', '--ai-tab-active-color', '--ai-tab-active-border'],
    activeBorderWidth: ['--ai-tab-active-border'],
    size: ['--ai-tab-padding', '--ai-tab-font-size'],
    panelTransition: ['--ai-tab-panel-animation'],
  },
};
