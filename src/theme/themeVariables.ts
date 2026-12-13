// The theme computation `ThemeProvider` and `computeServerThemeCSS` share, so
// the provider's sheets and the server text cannot drift apart. Pure, no
// 'use client' (a Server Component may call it), not part of the barrel.

import { type ThemeParameters, type GeneratedPalette, paletteToCSSVariables } from './harmonies';
import { type ShadowMode } from './shadow';
import { defaultParameters, resolveSurfaceContrast, resolveSeparation, type Separation } from './defaultParameters';
import { globalThemeSliceRegistry } from './slice';
import { scaleVariables, toStepFactors, type StepFactors, type Size3 } from './scale';
import { type ToolcribSlicePatches, type ToolcribSliceStates } from './sliceStateMap';
import { type ResponsiveThemeInput, isResponsiveConfig, resolveBaseMode, getResponsiveVariableKeys } from './responsive';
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
 * The mode families under responsive control, in the shape
 * `generateResponsiveCSS`/`getResponsiveVariableKeys` expect.
 */
export function responsiveInputFor(
  parameters: Pick<ThemeParameters, 'paddingMode' | 'marginMode' | 'cornerRadiusMode'>
): ResponsiveThemeInput {
  const input: ResponsiveThemeInput = {};
  if (isResponsiveConfig(parameters.paddingMode)) input.padding = parameters.paddingMode;
  if (isResponsiveConfig(parameters.marginMode)) input.margin = parameters.marginMode;
  if (isResponsiveConfig(parameters.cornerRadiusMode)) input.radius = parameters.cornerRadiusMode;
  return input;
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
    { padding, margin, radius, shadow: parameters.shadowMode, ...sliceStates },
    { palette, isDarkMode: parameters.isDarkMode, separation: parameters.separation }
  );
  const domainVars = contrastRootVariables(palette, parameters.isDarkMode, parameters.surfaceContrast);
  return { ...baseVars, ...domainVars, ...sliceVars, ...scaleVariables(parameters.scale, parameters.stepFactors) };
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

/**
 * The root-variables sheet. `:where(:root)` has no specificity, so a consumer's
 * own unlayered `:root` rule wins. A variable under responsive control lives in
 * the `@media` sheet only.
 */
export function rootVariablesCSS(cssVariables: Record<string, string>, responsiveInput: ResponsiveThemeInput): string {
  const responsiveKeys = getResponsiveVariableKeys(responsiveInput);
  const declarations = Object.entries(cssVariables)
    .filter(([key, value]) => !responsiveKeys.has(key) && isSafeRootDeclaration(key, value))
    .map(([key, value]) => `  ${key}: ${value};`)
    .join('\n');
  return `:where(:root) {\n${declarations}\n}`;
}
