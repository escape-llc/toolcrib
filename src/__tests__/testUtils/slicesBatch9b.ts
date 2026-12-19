/**
 * The contract table of #1308 step 7, batch 9b (padding, margin, radius, shadow): ONE place that names each family's grouped
 * shape, so a ruling that renames a group or an export is a one-line edit here.
 *
 * Oracles: the arbiter's brief (the four parameter-driven slices become `defineGroupedSlice`; the GROUP is the source and the
 * hand-written `getXVariables` becomes derived; no `as never`, no hand-written `getCSSVariables`/`fieldVars`),
 * `fixtures/slicesPre1308s7j.json` (the frozen emission of the four families at ce5ab0f, the group built FROM the getter),
 * `fixtures/rootTokensPre1262.json` (untouched, covers padding, margin and radius through the whole theme) and the owner's
 * ruling that the observable output is byte-identical. Nothing here is read from the grouped implementation.
 *
 * API choices made by the test author (the brief names the goal, not the names):
 *  - each family is ONE group named `mode` in a slice of the family's id: state `{ mode }`, default `{ mode: { base: 'md' } }`
 *    for padding, margin and radius (the value of a spacing family is a section over the viewport: `{ base, sm?, md?, lg?, xl? }`,
 *    the existing `tierGroup` value, in normal form) and `{ mode: 'md' }` for shadow (a bare depth step, no tiers).
 *  - the exported groups: `paddingGroup`, `marginGroup`, `radiusGroup` STAY (the media tests read them); the shadow family's is
 *    `shadowModeGroup` (new; `shadowGroup` is the single-variable builder under `groups/`). The slice's `mode` group IS that export.
 *  - the exported grouped slice is `<id>Grouped` (`paddingGrouped`, ...), the ThemeSlice object literal STAYS `<Name>ThemeSlice`
 *    (the docs generator reads its literal id and name; `registerThemeSlices.ts` registers it first, in the same order).
 *  - `getPaddingVariables`, `getMarginVariables`, `getRadiusVariables`, `getShadowVariables` and the `resolveX` helpers STAY with
 *    today's signatures and values, and DERIVE from the group: `getXVariables(mode)` is the group emitted at `{ base: mode }`
 *    (padding, margin, radius) or at `mode` (shadow).
 *  - the four STAY parameter-driven (reasons in the law header): they are not in `sliceStates`, `ThemeParameters` keeps
 *    `paddingMode`, `marginMode`, `cornerRadiusMode`, `shadowMode`, and `PARAMETER_DRIVEN_SLICE_IDS` is unchanged.
 */
import { sliceOf } from './spacingFields';
import * as PaddingMod from '../../theme/padding';
import * as MarginMod from '../../theme/margin';
import * as RadiusMod from '../../theme/radius';
import * as ShadowMod from '../../theme/shadow';
import { generateHarmonyPalette } from '../../theme/harmonies';
import { initialSliceStatesFor, resolveThemeParameters, themeMediaBlocks, themeVariables } from '../../theme/themeVariables';

export { sliceOf };

export type Batch9bId = 'padding' | 'margin' | 'radius' | 'shadow';
export type ParamName = 'paddingMode' | 'marginMode' | 'cornerRadiusMode' | 'shadowMode';

export interface FamilySpec {
  id: Batch9bId;
  /** The prefix of the exported helpers: `get<Name>Variables`, `resolve<Name>`. */
  name: string;
  /** The `ThemeParameters` key that holds the live value. */
  param: ParamName;
  /** The slice's display name (unchanged, the docs generator reads it). */
  displayName: string;
  /** Exported name of the grouped slice object. */
  groupedExport: string;
  /** Exported name of the ThemeSlice object literal. */
  themeExport: string;
  /** Exported name of the family group (the slice's `mode` group). */
  groupExport: string;
  /** Exported name of the derived getter. */
  getterExport: string;
  /** Exported name of the component-facing resolver. */
  resolveExport: string;
  /** Slice file, relative to `src`. */
  sliceFile: string;
  /** Every variable the slice owns. */
  variables: string[];
  /** The valid modes, `none` first. */
  modes: string[];
  /** True for a section over the viewport (padding, margin, radius): the value carries tiers. */
  tiered: boolean;
}

const M5 = ['none', 'xs', 'sm', 'md', 'lg', 'xl'];
const M3 = ['none', 'sm', 'md', 'lg'];

export const PADDING_SPEC: FamilySpec = {
  id: 'padding', name: 'Padding', param: 'paddingMode', displayName: 'Padding Density Mode', groupedExport: 'paddingGrouped',
  themeExport: 'PaddingThemeSlice', groupExport: 'paddingGroup', getterExport: 'getPaddingVariables', resolveExport: 'resolvePadding',
  sliceFile: 'theme/padding.ts', variables: ['--ai-padding-xs', '--ai-padding-sm', '--ai-padding-md', '--ai-padding-lg', '--ai-padding-xl'],
  modes: M5, tiered: true,
};
export const MARGIN_SPEC: FamilySpec = {
  id: 'margin', name: 'Margin', param: 'marginMode', displayName: 'Margin & Element Spacing Mode', groupedExport: 'marginGrouped',
  themeExport: 'MarginThemeSlice', groupExport: 'marginGroup', getterExport: 'getMarginVariables', resolveExport: 'resolveMargin',
  sliceFile: 'theme/margin.ts',
  variables: ['--ai-margin-xs', '--ai-margin-sm', '--ai-margin-md', '--ai-margin-lg', '--ai-margin-xl', '--ai-margin-gap'],
  modes: M5, tiered: true,
};
export const RADIUS_SPEC: FamilySpec = {
  id: 'radius', name: 'Radius', param: 'cornerRadiusMode', displayName: 'Corner Rounding Mode', groupedExport: 'radiusGrouped',
  themeExport: 'RadiusThemeSlice', groupExport: 'radiusGroup', getterExport: 'getRadiusVariables', resolveExport: 'resolveRadius',
  sliceFile: 'theme/radius.ts', variables: ['--ai-radius-sm', '--ai-radius-md', '--ai-radius-lg', '--ai-radius-xl', '--ai-radius-full'],
  modes: M5, tiered: true,
};
export const SHADOW_SPEC: FamilySpec = {
  id: 'shadow', name: 'Shadow', param: 'shadowMode', displayName: 'Elevation & Shadow Depth', groupedExport: 'shadowGrouped',
  themeExport: 'ShadowThemeSlice', groupExport: 'shadowModeGroup', getterExport: 'getShadowVariables', resolveExport: 'resolveShadow',
  sliceFile: 'theme/shadow.ts', variables: ['--ai-shadow-sm', '--ai-shadow-md', '--ai-shadow-lg'],
  modes: M3, tiered: false,
};
export const FAMILIES: FamilySpec[] = [PADDING_SPEC, MARGIN_SPEC, RADIUS_SPEC, SHADOW_SPEC];
export const familyOf = (id: string): FamilySpec => FAMILIES.find((f) => f.id === id)!;

export const GROUP_NAME = 'mode';

const MODULES: Record<Batch9bId, Record<string, unknown>> = { padding: PaddingMod, margin: MarginMod, radius: RadiusMod, shadow: ShadowMod };
/** An export of the family's module by name (a missing export is `undefined`, so a test can say which name is missing). */
export const exportOf = (spec: FamilySpec, name: string): unknown => MODULES[spec.id][name];
/**
 * The grouped slice of a family, read through its module namespace (a named import would not compile until the export exists,
 * which is how the pinning lists that enumerate grouped slices name the four). `undefined` until the slice is grouped.
 */
export const groupedSliceOf = (id: Batch9bId): unknown => exportOf(familyOf(id), familyOf(id).groupedExport);
/** The family's `get<Name>Variables`. */
export const getterOf = (spec: FamilySpec): ((mode?: unknown) => Record<string, string>) =>
  exportOf(spec, spec.getterExport) as (mode?: unknown) => Record<string, string>;

// ------------------------------------------------------------------------------------------------ the states the baseline pins
/** A value of no kind: the families' own rule is that anything off the ladder is `md` (`normalizeSize`). */
export const BAD_MODES: Record<Batch9bId, unknown[]> = {
  padding: ['spacious', 'compact', 'normal', 'pill', '', 'XL', 'hairline', 7, null],
  margin: ['spacious', 'compact', 'normal', 'pill', '', 'XL', 'hairline', 7, null],
  radius: ['spacious', 'subtle', 'pill', 'rounded', '', 'XL', 'hairline', 7, null],
  // shadow's ladder is the three steps, so `xs` and `xl` are off it
  shadow: ['xs', 'xl', 'bogus', '', 'MD', 'hairline', 7, null],
};
/** The key of a bad mode in the baseline: JSON cannot hold `undefined`, `NaN` or a function, and these seven can all be keyed. */
export const badKey = (x: unknown): string => `bad:${typeof x}:${String(x)}`;

/** The tier configurations the baseline pins for the three spacing families: a section over the viewport. */
export interface TierCase { key: string; value: unknown }
export const TIER_CASES: TierCase[] = [
  { key: 'base only', value: { base: 'md' } },
  { key: 'one tier', value: { base: 'xs', md: 'lg' } },
  { key: 'tiers up and down', value: { base: 'none', sm: 'sm', lg: 'xl' } },
  { key: 'every tier', value: { base: 'xs', sm: 'sm', md: 'md', lg: 'lg', xl: 'xl' } },
  { key: 'tier below to none', value: { base: 'lg', xl: 'none' } },
  // a tier equal to the one below is not a tier: the section is read in normal form
  { key: 'a tier equal to the tier below', value: { base: 'lg', sm: 'lg', xl: 'xs' } },
  // a tier of no kind reads as `md`, and a missing base reads as `md`
  { key: 'a bad tier', value: { base: 'xs', md: 'spacious' } },
  { key: 'a bad base', value: { base: 'spacious', lg: 'xl' } },
];

// ------------------------------------------------------------------------------------------------ the two shapes
/** True once the registered slice is grouped (its state is a record holding the `mode` group, not a bare mode string). */
export function isGrouped(spec: FamilySpec): boolean {
  const d = sliceOf(spec.id).defaultState as unknown;
  return typeof d === 'object' && d !== null && GROUP_NAME in (d as object);
}
/** The slice state of a mode (or a section), in whichever shape the registered slice has now. */
export function sliceState(spec: FamilySpec, mode: unknown): unknown {
  return isGrouped(spec) ? { [GROUP_NAME]: mode } : mode;
}
/** The registered slice's emitted variables for a mode, whichever shape the slice has. */
export function sliceEmit(spec: FamilySpec, mode: unknown): Record<string, string> {
  return sliceOf(spec.id).getCSSVariables(sliceState(spec, mode) as never) as Record<string, string>;
}
/** The slice's emitted variables at its default state. */
export function defaultEmitted(spec: FamilySpec): Record<string, string> {
  const s = sliceOf(spec.id);
  return s.getCSSVariables(s.defaultState as never) as Record<string, string>;
}

// ------------------------------------------------------------------------------------------------ the whole-theme path
/** The parameters of a theme whose one family holds `value` (the others at their defaults). */
function parametersWith(spec: FamilySpec, value: unknown) {
  return resolveThemeParameters({ [spec.param]: value } as never);
}
/** The family's variables in the root sheet's base rule (`themeVariables`, what the provider writes on `:root`). */
export function themeFamilyVars(spec: FamilySpec, value: unknown): Record<string, string> {
  const p = parametersWith(spec, value);
  const all = themeVariables(p, initialSliceStatesFor(), generateHarmonyPalette(p));
  return Object.fromEntries(spec.variables.map((v) => [v, all[v]]));
}
/** The `@media` blocks that carry a variable of the family (`themeMediaBlocks`, what the provider writes after the root rule). */
export function themeFamilyBlocks(spec: FamilySpec, value: unknown): Array<{ factor: string; point: string; query: string; vars: Record<string, string> }> {
  const p = parametersWith(spec, value);
  const blocks = themeMediaBlocks(p, initialSliceStatesFor(), generateHarmonyPalette(p), p.isDarkMode, p.separation);
  return blocks
    .filter((b) => Object.keys(b.vars).some((v) => spec.variables.includes(v)))
    .map((b) => ({ factor: b.factor, point: b.point, query: b.query, vars: { ...b.vars } }));
}
