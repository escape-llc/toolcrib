import { type ThemeSlice } from './slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from './groupedSlice';
import { css } from './cssKinds';
import { fontSizeVariables } from './scale';
import { defaultParameters } from './defaultParameters';
import { choiceGroup } from './groups/choiceGroup';
import { numberGroup } from './groups/numberGroup';

declare module './sliceStateMap' {
  interface ToolcribSliceStateMap {
    typography: Partial<TypographySliceState>;
  }
  interface ToolcribSlicePatchMap {
    typography: TypographySlicePatch;
  }
}

/** @barrelExport */
export type FontFamilyPreset = 'system' | 'serif' | 'monospace';

/** @barrelExport */
export type MonoFamilyPreset = 'system' | 'cascadia' | 'fira' | 'courier';

// 'system' matches the stack the demo previously hardcoded directly in its
// own index.css, unconditionally, preserved here as the default so moving
// font-family into the theme system doesn't change anyone's default look.
const SYSTEM_MONO_STACK = 'ui-monospace, "SF Mono", "Cascadia Code", "Fira Code", Consolas, "Courier New", monospace';

/**
 * The 'system' monospace stack, the fallback every reader of
 * `--ai-font-mono` passes to `var()` so it still resolves outside a
 * mounted provider.
 * @barrelExport
 */
export const FONT_MONO_FALLBACK = SYSTEM_MONO_STACK;

const fontFamilyMap: Record<FontFamilyPreset, string> = {
  system: 'Inter, system-ui, Avenir, Helvetica, Arial, sans-serif',
  serif: 'Georgia, Cambria, "Times New Roman", Times, serif',
  monospace: SYSTEM_MONO_STACK,
};

const monoFamilyMap: Record<MonoFamilyPreset, string> = {
  system: SYSTEM_MONO_STACK,
  cascadia: '"Cascadia Code", "Cascadia Mono", Consolas, ui-monospace, monospace',
  fira: '"Fira Code", "Fira Mono", ui-monospace, Consolas, monospace',
  courier: '"Courier New", Courier, monospace',
};

/** The sans stack behind `--ai-font-sans`. */
const fontFamily = /* @__PURE__ */ choiceGroup({
  field: 'family',
  vars: { '--ai-font-sans': 'other' },
  options: ['system', 'serif', 'monospace'],
  defaultOption: 'system',
  emit: (option) => ({ '--ai-font-sans': css.other(fontFamilyMap[option]) }),
});

/** The monospace stack behind `--ai-font-mono`, read by `<Text mono>`, `<Kbd>`, `<VuMeter>` and `font="mono"` on `<Input>`/`<Textarea>`. */
const monoFamily = /* @__PURE__ */ choiceGroup({
  field: 'family',
  vars: { '--ai-font-mono': 'other' },
  options: ['system', 'cascadia', 'fira', 'courier'],
  defaultOption: 'system',
  emit: (option) => ({ '--ai-font-mono': css.other(monoFamilyMap[option]) }),
});

// The standardized sm/md/lg font-size scale every sized interactive control
// (Button, Input, Select, Combobox, ToggleGroup, ...) reads from (see
// `src/theme/controlSize.ts`) is the font ladder's `xs`/`md`/`lg` (`FONT_RATIOS`
// in `scale.ts`, the only ratio table), so the whole scale tracks one slider.
// `@property` rules supply the default outside a mounted provider.

/**
 * Base font size in px, controlling all rem-based scaling throughout the toolkit: one number driving the base size,
 * the three control sizes and the five ladder sizes.
 */
const masterFontSize = /* @__PURE__ */ numberGroup({
  vars: {
    '--ai-font-size-base': 'length',
    '--ai-font-size-control-sm': 'length',
    '--ai-font-size-control-md': 'length',
    '--ai-font-size-control-lg': 'length',
    '--ai-font-size-xs': 'length',
    '--ai-font-size-sm': 'length',
    '--ai-font-size-md': 'length',
    '--ai-font-size-lg': 'length',
    '--ai-font-size-xl': 'length',
  },
  min: 6,
  max: 72,
  default: defaultParameters.masterFontSize,
  render: (n) => {
    const ladder = fontSizeVariables(n);
    return {
      '--ai-font-size-base': css.length(`${n}px`),
      '--ai-font-size-control-sm': css.length(ladder['--ai-font-size-xs']),
      '--ai-font-size-control-md': css.length(ladder['--ai-font-size-md']),
      '--ai-font-size-control-lg': css.length(ladder['--ai-font-size-lg']),
      '--ai-font-size-xs': css.length(ladder['--ai-font-size-xs']),
      '--ai-font-size-sm': css.length(ladder['--ai-font-size-sm']),
      '--ai-font-size-md': css.length(ladder['--ai-font-size-md']),
      '--ai-font-size-lg': css.length(ladder['--ai-font-size-lg']),
      '--ai-font-size-xl': css.length(ladder['--ai-font-size-xl']),
    };
  },
});

/**
 * Unitless line-height multiplier for body/prose text (e.g. `Card.Content`).
 * Controls reading density, NOT a general-purpose line-height. Icon
 * glyphs wrapped via `ICON_WRAPPER_STYLE` (`src/theme/iconWrapperStyle.ts`)
 * deliberately stay hardcoded at `1` regardless of this value: that's a
 * structural fix (clipping a fallback font's taller line box) not a
 * density preference, and must not vary with it.
 */
const baseLineHeight = /* @__PURE__ */ numberGroup({
  var: '--ai-line-height',
  kind: 'ratio',
  min: 1,
  max: 3,
  default: 1.5,
  render: (n) => css.ratio(`${n}`),
});

export const typographyGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'typography',
  name: '🔤 Typography (Font Family, Size & Line Height)',
  category: 'Layout Primitives',
  groups: { fontFamily, monoFamily, masterFontSize, baseLineHeight },
});

export type TypographySliceGroups = typeof typographyGrouped.groups;
/** The typography slice state: `{ fontFamily: { family }, monoFamily: { family }, masterFontSize: { value }, baseLineHeight: { value } }`. */
export type TypographySliceState = SliceState<TypographySliceGroups>;
/** A typography override: any subset of the groups; a group replaces the theme's whole. */
export type TypographySlicePatch = SlicePatch<TypographySliceGroups>;

export const defaultTypographyState: TypographySliceState = /* @__PURE__ */ (() => typographyGrouped.defaultState)();

export function getTypographyVariables(state: TypographySliceState = defaultTypographyState): Record<string, string> {
  return typographyGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const TypographyThemeSlice: ThemeSlice<TypographySliceState, Record<string, string>, TypographySlicePatch> = /* @__PURE__ */ (() => ({
  ...typographyGrouped.theme,
  id: 'typography',
  name: '🔤 Typography (Font Family, Size & Line Height)',
}))();
