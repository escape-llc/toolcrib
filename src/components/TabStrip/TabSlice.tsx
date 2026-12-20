import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { resolveSize, sizeTokens, type Size3 } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';
import { choiceGroup } from '../../theme/groups/choiceGroup';
import { constGroup } from '../../theme/groups/constGroup';
import { edgeGroup, type EdgeWidth } from '../../theme/groups/edgeGroup';
import { leafGroup, sumGroup } from '../../theme/groups/sumGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    tab: Partial<TabSliceState>;
  }
  interface ToolcribSlicePatchMap {
    tab: TabSlicePatch;
  }
}

/** @barrelExport */
export type TabVariant = 'pills' | 'underline' | 'cards' | 'segment';
export type TabSize = Size3;
export type TabActiveBorderWidth = EdgeWidth;
export type TabPanelTransition = 'fade' | 'scale-fade' | 'none';
type TabSubtheme = 'primary' | 'secondary' | 'success' | 'info';

// Font sizes are typography-owned, so they stay per-step values, not box sizes.
const FONT: Record<Size3, string> = {
  sm: 'var(--ai-font-size-xs)',
  md: 'var(--ai-font-size-md)',
  lg: 'var(--ai-font-size-lg)',
};

const size = /* @__PURE__ */ spacingGroup({
  sites: {
    '--ai-tab-padding': (step) => sizeTokens('control', step, [0.25, 0.4375]),
    '--ai-tab-font-size': (step) => css.length(FONT[step as Size3]),
  },
  ladder: 'size3',
  none: false,
  defaultStep: 'md',
});

/** The active tab's hue, for a line. */
const hue = (subtheme: TabSubtheme) => `var(--ai-color-${subtheme})`;
// Every variant paints the active label on a near-white surface (none fills the tab with the hue), where the raw hue
// is below AA contrast, so text takes the `-readable`/`-text` literal harmonies.ts checks against the surface. A
// border is not held to text contrast, so the underline keeps the hue itself.
const textColor = (subtheme: TabSubtheme) =>
  css.color(`var(--ai-color-${subtheme}-${subtheme === 'primary' || subtheme === 'secondary' ? 'readable' : 'text'})`);

/** The colour role of an active variant whose line, if any, does not follow it. */
const subtheme = /* @__PURE__ */ leafGroup(
  /* @__PURE__ */ choiceGroup({
    field: 'subtheme',
    vars: { '--ai-tab-active-color': 'color' },
    options: ['primary', 'secondary', 'success', 'info'],
    defaultOption: 'primary',
    emit: (s) => ({ '--ai-tab-active-color': textColor(s) }),
  }),
  'subtheme',
);

/** The underline's colour role: its line takes the hue too. */
const underlineSubtheme = /* @__PURE__ */ leafGroup(
  /* @__PURE__ */ choiceGroup({
    field: 'subtheme',
    vars: { '--ai-tab-active-color': 'color', '--ai-tab-active-border': 'border' },
    options: ['primary', 'secondary', 'success', 'info'],
    defaultOption: 'primary',
    emit: (s) => ({
      '--ai-tab-active-color': textColor(s),
      '--ai-tab-active-border': css.border(`${resolveSize('thickness', 'md')} solid ${hue(s)}`),
    }),
  }),
  'subtheme',
);

/** The active tab, a sum on `variant`: only `cards` carries an edge of its own. */
const active = /* @__PURE__ */ sumGroup({
  tag: 'variant',
  defaultTag: 'pills',
  cases: [
    {
      tag: 'pills',
      fields: {
        subtheme,
        look: /* @__PURE__ */ constGroup({
          '--ai-tab-border-radius': /* @__PURE__ */ css.length('var(--ai-radius-md)'),
          '--ai-tab-active-bg': /* @__PURE__ */ css.color('var(--ai-color-surface)'),
          '--ai-tab-active-border': /* @__PURE__ */ css.border('none'),
        }, { '--ai-tab-border-radius': 'length', '--ai-tab-active-bg': 'color', '--ai-tab-active-border': 'border' }),
      },
    },
    {
      tag: 'underline',
      fields: {
        subtheme: underlineSubtheme,
        look: /* @__PURE__ */ constGroup({
          '--ai-tab-border-radius': /* @__PURE__ */ css.length('0'),
          '--ai-tab-active-bg': /* @__PURE__ */ css.color('transparent'),
        }, { '--ai-tab-border-radius': 'length', '--ai-tab-active-bg': 'color' }),
      },
    },
    {
      tag: 'cards',
      fields: {
        subtheme,
        look: /* @__PURE__ */ constGroup({
          '--ai-tab-border-radius': /* @__PURE__ */ css.length('var(--ai-radius-md) var(--ai-radius-md) 0 0'),
          '--ai-tab-active-bg': /* @__PURE__ */ css.color('var(--ai-color-surface)'),
        }, { '--ai-tab-border-radius': 'length', '--ai-tab-active-bg': 'color' }),
        edge: /* @__PURE__ */ edgeGroup({ var: '--ai-tab-active-border', defaultValue: { line: 'solid', width: 'hairline' } }),
      },
    },
    {
      tag: 'segment',
      fields: {
        subtheme,
        look: /* @__PURE__ */ constGroup({
          '--ai-tab-border-radius': /* @__PURE__ */ css.length('var(--ai-radius-sm)'),
          '--ai-tab-active-bg': /* @__PURE__ */ css.color('var(--ai-color-surface)'),
          '--ai-tab-active-border': /* @__PURE__ */ css.border('none'),
        }, { '--ai-tab-border-radius': 'length', '--ai-tab-active-bg': 'color', '--ai-tab-active-border': 'border' }),
      },
    },
  ],
});

const inactive = /* @__PURE__ */ constGroup({ '--ai-tab-inactive-color': /* @__PURE__ */ css.color('var(--ai-color-text-muted)') }, 'color');

const PANEL_ANIMATIONS: Record<TabPanelTransition, string> = {
  fade: 'ai-fade-in var(--ai-duration-normal) var(--ai-easing)',
  'scale-fade': 'ai-scale-in var(--ai-duration-normal) var(--ai-easing)',
  none: 'none',
};

const panel = /* @__PURE__ */ choiceGroup({
  field: 'transition',
  vars: { '--ai-tab-panel-animation': 'other' },
  options: ['fade', 'scale-fade', 'none'],
  defaultOption: 'fade',
  emit: (transition) => ({ '--ai-tab-panel-animation': css.other(PANEL_ANIMATIONS[transition]) }),
});

export const tabGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'tab',
  name: '📑 Tab Group Panels & Variants',
  category: 'Data Display',
  groups: { size, active, inactive, panel },
});

export type TabSliceGroups = typeof tabGrouped.groups;
/** The tab slice state: `{ size; active; inactive; panel }`. */
export type TabSliceState = SliceState<TabSliceGroups>;
/** A tab override: any subset of the groups; a group replaces the theme's whole. */
export type TabSlicePatch = SlicePatch<TabSliceGroups>;

export const defaultTabState: TabSliceState = /* @__PURE__ */ (() => tabGrouped.defaultState)();

export function getTabVariables(state: TabSliceState = defaultTabState): Record<string, string> {
  return tabGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const TabThemeSlice: ThemeSlice<TabSliceState, Record<string, string>, TabSlicePatch> = /* @__PURE__ */ (() => ({
  ...tabGrouped.theme,
  id: 'tab',
  name: '📑 Tab Group Panels & Variants',
}))();
