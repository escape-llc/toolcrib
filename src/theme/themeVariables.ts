// The theme computation `ThemeProvider` and `computeServerThemeCSS` share, so
// the provider's sheets and the server text cannot drift apart. Pure, no
// 'use client' (a Server Component may call it), not part of the barrel.

import { type ThemeParameters, type GeneratedPalette, paletteToCSSVariables } from './harmonies';
import { type ShadowMode } from './shadow';
import { defaultParameters, resolveSurfaceContrast, resolveSeparation, type Separation } from './defaultParameters';
import { globalThemeSliceRegistry } from './slice';
import { scaleVariables, toStepFactors, extentGroup, type StepFactors, type Size3 } from './scale';
import { type ToolcribSlicePatches, type ToolcribSliceStates } from './sliceStateMap';
import { resolveBaseMode } from './responsive';
import { paddingGroup } from './padding';
import { marginGroup } from './margin';
import { radiusGroup } from './radius';
import { UNIT } from './groups/constGroup';
import { groupBlocks, sortBlocks, type MediaBlock } from './sections';
import { contrastRootVariables } from './contrastDomains';
import { ensureThemeSlicesRegistered } from './registerThemeSlices';

export type ResolvedThemeParameters = ThemeParameters & {
  shadowMode?: ShadowMode;
  stepFactors: StepFactors;
  surfaceContrast: Size3;
  separation: Separation;
};

// These four slices are driven by `parameters`/`initialParameters` instead
// of `sliceStates`/`initialSliceStates` -- a distinct, pre-existing
// category (global HSV/spacing/corner-radius parameters), not a
// per-component override slice. Excluded here, and from
// `ToolcribSliceStateMap` (see sliceStateMap.ts), for the same reason.
export const PARAMETER_DRIVEN_SLICE_IDS = /* @__PURE__ */ new Set(['padding', 'margin', 'radius', 'shadow']);

export function resolveThemeParameters(
  initialParameters?: Partial<ThemeParameters & { shadowMode?: ShadowMode }>
): ResolvedThemeParameters {
  return {
    ...defaultParameters,
    ...initialParameters,
    stepFactors: toStepFactors(initialParameters?.stepFactors),
    surfaceContrast: resolveSurfaceContrast(initialParameters?.surfaceContrast),
    separation: resolveSeparation(initialParameters?.separation),
  };
}

/** Every registered slice's state: its own `defaultState` merged with the matching initial override. */
export function initialSliceStatesFor(initialSliceStates?: ToolcribSlicePatches): ToolcribSliceStates {
  // Registration is lazy (#1033); this is the first registry read.
  ensureThemeSlicesRegistered();
  const states = {} as Record<string, unknown>;
  for (const slice of globalThemeSliceRegistry.getAll()) {
    if (PARAMETER_DRIVEN_SLICE_IDS.has(slice.id)) continue;
    const override = (initialSliceStates as Record<string, unknown> | undefined)?.[slice.id];
    // A grouped slice's initial value is a patch on its default (parse, don't validate), so a stale or bad group never reaches `emit`
    // and a relative patch (`shift`) is relative to the default.
    states[slice.id] = slice.applyPatch && override !== undefined ? slice.applyPatch(slice.defaultState, override as never) : { ...slice.defaultState, ...(override as object | undefined) };
  }
  return states as ToolcribSliceStates;
}

/**
 * The `@media` blocks of every section of the theme (#1308, A10): the spacing families (padding, margin, corner
 * radius) and the extent units over the viewport `W`, and every slice group that varies over a factor (motion over
 * `R`). Each block carries variables of one group only, in rule order (`W` tiers ascending, then `R`, then `F`).
 * The base values are in `themeVariables`; the root sheet is the base rule followed by these blocks.
 */
export function themeMediaBlocks(
  parameters: Pick<ThemeParameters, 'paddingMode' | 'marginMode' | 'cornerRadiusMode'>,
  sliceStates: ToolcribSliceStates,
  palette: GeneratedPalette,
  isDarkMode: boolean,
  separation: Separation
): MediaBlock[] {
  const ctx = { palette, isDarkMode, separation };
  const blocks: MediaBlock[] = [
    ...groupBlocks(paddingGroup, paddingGroup.normalize(parameters.paddingMode), ctx),
    ...groupBlocks(marginGroup, marginGroup.normalize(parameters.marginMode ?? 'md'), ctx),
    ...groupBlocks(radiusGroup, radiusGroup.normalize(parameters.cornerRadiusMode), ctx),
    ...groupBlocks(extentGroup, UNIT, ctx),
  ];
  ensureThemeSlicesRegistered();
  for (const slice of globalThemeSliceRegistry.getAll()) {
    const state = (sliceStates as Record<string, unknown>)[slice.id];
    if (slice.mediaBlocks && state !== undefined) blocks.push(...slice.mediaBlocks(state, ctx));
  }
  return sortBlocks(blocks);
}

/** Every custom property of the theme, responsive ones included (their `base` tier). */
export function themeVariables(
  parameters: ResolvedThemeParameters,
  sliceStates: ToolcribSliceStates,
  palette: GeneratedPalette
): Record<string, string> {
  const padding = resolveBaseMode(parameters.paddingMode);
  // marginMode is optional on ThemeParameters (unlike paddingMode/cornerRadiusMode).
  const margin = resolveBaseMode(parameters.marginMode || 'md');
  const radius = resolveBaseMode(parameters.cornerRadiusMode);

  const baseVars = paletteToCSSVariables(palette, padding, radius, margin, parameters.isDarkMode, parameters.surfaceContrast);
  const sliceVars = globalThemeSliceRegistry.computeAllVariables(
    { padding: { mode: padding }, margin: { mode: margin }, radius: { mode: radius }, shadow: { mode: parameters.shadowMode }, ...sliceStates },
    { palette, isDarkMode: parameters.isDarkMode, separation: parameters.separation }
  );
  const domainVars = contrastRootVariables(palette, parameters.isDarkMode, parameters.surfaceContrast);
  return { ...baseVars, ...domainVars, ...sliceVars, ...scaleVariables(parameters.scale, parameters.stepFactors), ...(extentGroup.emit(UNIT) as Record<string, string>) };
}

// Brackets, quotes and comments must close inside the value, or the value
// swallows the declarations after it (CSS Syntax 3, component values).
function isBalancedValue(value: string): boolean {
  const open: string[] = [];
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === '\\') {
      // A trailing backslash would escape the declaration's own `;`.
      if (i === value.length - 1) return false;
      i++;
    } else if (ch === '/' && value[i + 1] === '*') {
      const end = value.indexOf('*/', i + 2);
      if (end < 0) return false;
      i = end + 1;
    } else if (ch === '"' || ch === "'") {
      let j = i + 1;
      for (; j < value.length && value[j] !== ch; j++) {
        if (value[j] === '\n' || value[j] === '\r' || value[j] === '\f') return false;
        if (value[j] === '\\') j++;
      }
      if (j >= value.length) return false;
      i = j;
    } else if (ch === '(' || ch === '[') {
      // An unquoted url() is one token: quotes and comment marks are not read
      // inside it, and most of them make it a bad url.
      if (ch === '(' && /url$/i.test(value.slice(0, i)) && !/^\s*["']/.test(value.slice(i + 1))) {
        const end = value.indexOf(')', i + 1);
        if (end < 0 || /["'(\\]|\/\*/.test(value.slice(i + 1, end))) return false;
        i = end;
        continue;
      }
      open.push(ch === '(' ? ')' : ']');
    } else if (ch === ')' || ch === ']') {
      if (open.pop() !== ch) return false;
    }
  }
  return open.length === 0;
}

// The root sheet is raw text (rendered with `dangerouslySetInnerHTML`), so a
// variable whose value could close the tag or the rule would be markup/CSS
// injection. Every value toolcrib generates is a plain token (colors, lengths,
// font stacks, shadows), so a declaration with `<`, `>`, `{`, `}` or `;` in
// its value, an unbalanced value, or a name that isn't a `--custom-property`,
// can only come from a hostile or corrupted input (a saved per-user theme, say)
// and is dropped.
function isSafeRootDeclaration(key: string, value: unknown): boolean {
  return /^--[\w-]+$/.test(key) && typeof value === 'string' && !/[<>{};]/.test(value) && isBalancedValue(value);
}

const declarationsOf = (vars: Readonly<Record<string, string>>, indent: string): string =>
  Object.entries(vars)
    .filter(([key, value]) => isSafeRootDeclaration(key, value))
    .map(([key, value]) => `${indent}${key}: ${value};`)
    .join('\n');

/**
 * The root-variables sheet: the `:where(:root)` rule of every variable's default-point value, then one
 * `@media <query> { :where(:root) { ... } }` block per non-default point of a section (`themeMediaBlocks`), in
 * order. `:where(:root)` has no specificity, so a consumer's own unlayered `:root` rule wins. Every variable's whole
 * section is in this one sheet, so its order against the other sheets never matters.
 */
export function rootVariablesCSS(cssVariables: Record<string, string>, blocks: readonly MediaBlock[] = []): string {
  const rule = `:where(:root) {\n${declarationsOf(cssVariables, '  ')}\n}`;
  const media = blocks
    .map((b) => ({ query: b.query, body: declarationsOf(b.vars, '    ') }))
    .filter((b) => b.body !== '')
    .map((b) => `@media ${b.query} {\n  :where(:root) {\n${b.body}\n  }\n}`);
  return [rule, ...media].join('\n');
}
