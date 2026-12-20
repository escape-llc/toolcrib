import { type ThemeSlice } from './slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from './groupedSlice';
import { css } from './cssKinds';
import { constGroup } from './groups/constGroup';
import { numberGroup } from './groups/numberGroup';
import { leafGroup, sumGroup } from './groups/sumGroup';

declare module './sliceStateMap' {
  interface ToolcribSliceStateMap {
    viewport: Partial<ViewportSliceState>;
  }
  interface ToolcribSlicePatchMap {
    viewport: ViewportSlicePatch;
  }
}

/**
 * How the viewport insets are derived. `auto` reads the platform: the
 * Window Controls Overlay title bar (`env(titlebar-area-height)`) and the
 * device safe areas (`env(safe-area-inset-*)`), all 0 in a plain browser,
 * with the four rem values as a minimum under them.
 * `manual` uses only the four rem values. `none` disables insets.
 * @barrelExport
 */
export type ViewportMode = 'auto' | 'manual' | 'none';

/** The four inset variable names, in top/right/bottom/left order. */
export const VIEWPORT_INSET_VARS = {
  top: '--ai-viewport-inset-top',
  right: '--ai-viewport-inset-right',
  bottom: '--ai-viewport-inset-bottom',
  left: '--ai-viewport-inset-left',
} as const;

/**
 * The `var()` reads full-window overlays position with. The `0px` fallback
 * keeps everything unchanged outside a provider.
 * @barrelExport
 */
export const VIEWPORT_INSET = {
  top: 'var(--ai-viewport-inset-top, 0px)',
  right: 'var(--ai-viewport-inset-right, 0px)',
  bottom: 'var(--ai-viewport-inset-bottom, 0px)',
  left: 'var(--ai-viewport-inset-left, 0px)',
} as const;

/**
 * `top`/`right`/`bottom`/`left` set to the viewport insets, for a
 * `position: fixed` layer that fills the window inside them.
 * @barrelExport
 */
export const VIEWPORT_EDGES = { ...VIEWPORT_INSET };

/** Distance in rem, 0 to 24: a finite, non-negative length. */
const INSET_MIN = 0;
const INSET_MAX = 24;

const inset = <const V extends string>(v: V, render: (n: number) => string) =>
  leafGroup(numberGroup({ var: v, kind: 'length', min: INSET_MIN, max: INSET_MAX, default: 0, render: (n) => css.length(render(n)) }), 'value');

// The rem values act as a minimum under the platform's own value, so one
// theme (auto + top 2.5rem) covers Window Controls Overlay, where env()
// reports the title bar, and a macOS inset-traffic-lights window, where
// no env value exists.
const autoFields = () => ({
  top: /* @__PURE__ */ inset('--ai-viewport-inset-top', (n) => `max(env(titlebar-area-height, 0px), env(safe-area-inset-top, 0px), ${n}rem)`),
  right: /* @__PURE__ */ inset('--ai-viewport-inset-right', (n) => `max(env(safe-area-inset-right, 0px), ${n}rem)`),
  bottom: /* @__PURE__ */ inset('--ai-viewport-inset-bottom', (n) => `max(env(safe-area-inset-bottom, 0px), ${n}rem)`),
  left: /* @__PURE__ */ inset('--ai-viewport-inset-left', (n) => `max(env(safe-area-inset-left, 0px), ${n}rem)`),
});
const manualFields = () => ({
  top: /* @__PURE__ */ inset('--ai-viewport-inset-top', (n) => `${n}rem`),
  right: /* @__PURE__ */ inset('--ai-viewport-inset-right', (n) => `${n}rem`),
  bottom: /* @__PURE__ */ inset('--ai-viewport-inset-bottom', (n) => `${n}rem`),
  left: /* @__PURE__ */ inset('--ai-viewport-inset-left', (n) => `${n}rem`),
});

/**
 * The four insets, a sum over how they are derived: `auto` and `manual` carry the four rem numbers, `none` carries
 * nothing and writes `0rem`. Every case owns the four variables, so a switch never leaves one stale.
 */
const insetGroup = /* @__PURE__ */ sumGroup({
  tag: 'mode',
  defaultTag: 'auto',
  cases: [
    { tag: 'auto', fields: autoFields() },
    { tag: 'manual', fields: manualFields() },
    {
      tag: 'none',
      fields: {
        fixed: /* @__PURE__ */ constGroup({
          '--ai-viewport-inset-top': /* @__PURE__ */ css.length('0rem'),
          '--ai-viewport-inset-right': /* @__PURE__ */ css.length('0rem'),
          '--ai-viewport-inset-bottom': /* @__PURE__ */ css.length('0rem'),
          '--ai-viewport-inset-left': /* @__PURE__ */ css.length('0rem'),
        }, 'length'),
      },
    },
  ],
});

export const viewportGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'viewport',
  name: '🖥️ Viewport (Title Bar & Safe Areas)',
  category: 'Layout Primitives',
  groups: { inset: insetGroup },
});

export type ViewportSliceGroups = typeof viewportGrouped.groups;
/** The viewport slice state: `{ inset }`, `{ mode: 'auto' | 'manual', top, right, bottom, left }` or `{ mode: 'none' }`. */
export type ViewportSliceState = SliceState<ViewportSliceGroups>;
/** A viewport override: any subset of the groups; a group replaces the theme's whole. */
export type ViewportSlicePatch = SlicePatch<ViewportSliceGroups>;

export const defaultViewportState: ViewportSliceState = /* @__PURE__ */ (() => viewportGrouped.defaultState)();

export function getViewportVariables(state: ViewportSliceState = defaultViewportState): Record<string, string> {
  return viewportGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const ViewportThemeSlice: ThemeSlice<ViewportSliceState, Record<string, string>, ViewportSlicePatch> = /* @__PURE__ */ (() => ({
  ...viewportGrouped.theme,
  id: 'viewport',
  name: '🖥️ Viewport (Title Bar & Safe Areas)',
}))();
