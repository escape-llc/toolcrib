/**
 * The contract table of #1308 step 7, batch 8 (Tooltip, Viewer): ONE place that names each slice's grouped shape, so a ruling
 * that renames a group is a one-line edit here.
 *
 * Oracles: the arbiter's brief, the owner ruling of 2026-12-18 ("keep the literals, group the choice": Tooltip `dark` stays
 * `#111827` bg / `#ffffff` text, `light` uses `--ai-color-surface` / `--ai-color-text`, `accent` uses `--ai-color-accent` /
 * `--ai-color-on-accent`; Viewer `contrast` stays `rgba(0, 0, 0, 0.75)` bg / `#ffffff` text, `plain` stays `transparent` /
 * `--ai-color-text`; only the `var()` literal fallbacks go; no visual change; colour pairing (#1290) is a separate item), the
 * audit table of the step, and `fixtures/slicesPre1308s7h.json`, the frozen emission of the two flat slices at f6a9ff7. Nothing
 * here is read from the grouped implementation.
 *
 * API choices made by the test author (the brief names the kinds and the variables, not the groups):
 *  - Tooltip: groups, in this order,
 *      `theme`   a `choiceGroup` whose one field is `theme`: `{ theme: 'dark' | 'light' | 'accent' }`, default `dark`; owns
 *                `--ai-tooltip-bg` and `--ai-tooltip-color`;
 *      `size`    a control-domain `scaleGroup` (`{ step }`, Size3, default `md`, axis `step`, so no density move); owns
 *                `--ai-tooltip-padding` (two sites of one variable: factors .1875 and .3125) and `--ai-tooltip-font-size`
 *                (a mapped site: `sm` -> `var(--ai-font-size-xs)`, `md` and `lg` -> `var(--ai-font-size-sm)`);
 *      `corner`  a `constGroup` owning `--ai-tooltip-border-radius` (`var(--ai-radius-sm)`); a unit group, so it has no value
 *                to patch and no editor control.
 *    Exported as `tooltipGrouped`; the registered id is `tooltip`.
 *  - Viewer: groups, in this order,
 *      `navButtonSize`  `{ step }`, Size3, default `md`, control domain, one site (factor 1.375), axis `step`;
 *      `captionStyle`   a `choiceGroup` whose one field is `style`: `{ style: 'plain' | 'contrast' }`, default `plain`; owns
 *                       `--ai-viewer-caption-bg` and `--ai-viewer-caption-color`.
 *    Exported as `viewerGrouped`; the registered id is `viewer`.
 *  Neither slice uses the spacing scale, so nothing of either moves under `densityShift`.
 */
import { SIZE3_STEPS } from '../../theme/scale';
import { sliceOf } from './spacingFields';

export { sliceOf };

export type Batch8Id = 'tooltip' | 'viewer';

export const S3: string[] = [...SIZE3_STEPS];

export interface SliceSpec8 {
  id: Batch8Id;
  /** Exported name of the grouped slice object. */
  groupedExport: string;
  /** Exported name of the ThemeSlice object literal (the docs generator reads it statically). */
  themeExport: string;
  /** The prefix of the exported helpers: `default<Name>State`, `get<Name>Variables`. */
  name: string;
  /** Slice file and the component files that read the slice's variables, relative to `src/components`. */
  sliceFile: string;
  compFiles: string[];
  /** Groups in order, and every variable the slice owns. */
  groups: string[];
  variables: string[];
}

export const TOOLTIP_SPEC: SliceSpec8 = {
  id: 'tooltip', groupedExport: 'tooltipGrouped', themeExport: 'TooltipThemeSlice', name: 'Tooltip',
  sliceFile: 'Tooltip/TooltipSlice.tsx', compFiles: ['Tooltip/Tooltip.tsx'], groups: ['theme', 'size', 'corner'],
  variables: ['--ai-tooltip-bg', '--ai-tooltip-color', '--ai-tooltip-padding', '--ai-tooltip-font-size', '--ai-tooltip-border-radius'],
};
export const VIEWER_SPEC: SliceSpec8 = {
  id: 'viewer', groupedExport: 'viewerGrouped', themeExport: 'ViewerThemeSlice', name: 'Viewer',
  sliceFile: 'Viewer/ViewerSlice.tsx', compFiles: ['Viewer/ViewerContent.tsx', 'Viewer/Viewer.tsx'], groups: ['navButtonSize', 'captionStyle'],
  variables: ['--ai-viewer-nav-button-size', '--ai-viewer-caption-bg', '--ai-viewer-caption-color'],
};
export const SLICES8: SliceSpec8[] = [TOOLTIP_SPEC, VIEWER_SPEC];

export const TOOLTIP_THEMES = ['dark', 'light', 'accent'] as const;
export const CAPTION_STYLES = ['plain', 'contrast'] as const;

// ------------------------------------------------------------------------------------------------ the choice groups
export interface ChoiceRow {
  slice: SliceSpec8;
  /** The group in the grouped state; its value is `{ [field]: option }`. */
  group: string;
  /** The one field of the group's value. */
  field: string;
  /** The old flat state key (the baseline's key). */
  flatField: string;
  options: readonly string[];
  def: string;
  variables: string[];
  title: string;
  /** The key of the baseline state that holds this row's `option` with every other field at its default. */
  frozenKey: (option: string) => string;
}
export const CHOICE_ROWS: ChoiceRow[] = [
  {
    slice: TOOLTIP_SPEC, group: 'theme', field: 'theme', flatField: 'theme', options: TOOLTIP_THEMES, def: 'dark',
    variables: ['--ai-tooltip-bg', '--ai-tooltip-color'], title: 'tooltip.theme', frozenKey: (o) => `${o}|md`,
  },
  {
    slice: VIEWER_SPEC, group: 'captionStyle', field: 'style', flatField: 'captionStyle', options: CAPTION_STYLES, def: 'plain',
    variables: ['--ai-viewer-caption-bg', '--ai-viewer-caption-color'], title: 'viewer.captionStyle', frozenKey: (o) => `md|${o}`,
  },
];
export const choiceOf = (id: Batch8Id): ChoiceRow => CHOICE_ROWS.find((r) => r.slice.id === id)!;
export const choiceValue = (row: ChoiceRow, option: string): Record<string, string> => ({ [row.field]: option });

// ------------------------------------------------------------------------------------------------ the size groups
export interface StepRow {
  slice: SliceSpec8;
  group: string;
  flatField: string;
  values: string[];
  def: string;
  variables: string[];
  title: string;
  frozenKey: (value: string) => string;
}
export const STEP_ROWS: StepRow[] = [
  {
    slice: TOOLTIP_SPEC, group: 'size', flatField: 'size', values: S3, def: 'md',
    variables: ['--ai-tooltip-padding', '--ai-tooltip-font-size'], title: 'tooltip.size', frozenKey: (v) => `dark|${v}`,
  },
  {
    slice: VIEWER_SPEC, group: 'navButtonSize', flatField: 'navButtonSize', values: S3, def: 'md',
    variables: ['--ai-viewer-nav-button-size'], title: 'viewer.navButtonSize', frozenKey: (v) => `${v}|plain`,
  },
];
export const rowOf = (id: Batch8Id): StepRow => STEP_ROWS.find((r) => r.slice.id === id)!;
export const stepValue = (value: string): { step: string } => ({ step: value });

export const tooltipKey = (theme: string, size: string): string => `${theme}|${size}`;
export const viewerKey = (nav: string, caption: string): string => `${nav}|${caption}`;

// ------------------------------------------------------------------------------------------------ the states of the baseline
/** The Tooltip states the baseline pins: every theme against every size. */
export const TOOLTIP_STATES: Array<{ key: string; theme: string; size: string }> = TOOLTIP_THEMES.flatMap((theme) =>
  S3.map((size) => ({ key: tooltipKey(theme, size), theme, size })),
);
/** The Viewer states the baseline pins: every nav button size against every caption style. */
export const VIEWER_STATES: Array<{ key: string; nav: string; caption: string }> = S3.flatMap((nav) =>
  CAPTION_STYLES.map((caption) => ({ key: viewerKey(nav, caption), nav, caption })),
);

/** A stranger value a stored state could hold (a flat slice fell back to the default for each). */
export const BAD = '__not-a-value__';
export const TOOLTIP_BAD = ['bad-theme', 'bad-size'] as const;
export const VIEWER_BAD = ['bad-nav', 'bad-caption'] as const;

const defaultState = (id: Batch8Id): Record<string, unknown> => sliceOf(id).defaultState as Record<string, unknown>;
/** True once the registered slice is grouped (its state holds the group records, not the old flat keys). */
export function isGrouped(spec: SliceSpec8): boolean {
  const d = defaultState(spec.id);
  return typeof d[spec.groups[0]] === 'object' && d[spec.groups[0]] !== null;
}

/** The Tooltip state in whichever shape the registered slice has now. */
export function tooltipState(theme: unknown, size: unknown): Record<string, unknown> {
  return isGrouped(TOOLTIP_SPEC)
    ? { ...defaultState('tooltip'), theme: { theme }, size: { step: size } }
    : { ...defaultState('tooltip'), theme, size };
}
/** The Viewer state in whichever shape the registered slice has now. */
export function viewerState(nav: unknown, caption: unknown): Record<string, unknown> {
  return isGrouped(VIEWER_SPEC)
    ? { ...defaultState('viewer'), navButtonSize: { step: nav }, captionStyle: { style: caption } }
    : { ...defaultState('viewer'), navButtonSize: nav, captionStyle: caption };
}

/** The state of a baseline key, in the current shape. The bad probes name a corrupted field. */
export function stateOfKey(spec: SliceSpec8, key: string): Record<string, unknown> {
  if (spec.id === 'tooltip') {
    if (key === 'bad-theme') return tooltipState(BAD, 'md');
    if (key === 'bad-size') return tooltipState('dark', BAD);
    const [theme, size] = key.split('|');
    return tooltipState(theme, size);
  }
  if (key === 'bad-nav') return viewerState(BAD, 'plain');
  if (key === 'bad-caption') return viewerState('md', BAD);
  const [nav, caption] = key.split('|');
  return viewerState(nav, caption);
}

/** The slice's emitted variables for a state, whichever shape the slice has. */
export function emit(spec: SliceSpec8, state: Record<string, unknown>): Record<string, string> {
  return sliceOf(spec.id).getCSSVariables(state as never) as Record<string, string>;
}
export const emitKey = (spec: SliceSpec8, key: string): Record<string, string> => emit(spec, stateOfKey(spec, key));
/** The slice's emitted variables at its default state. */
export function defaultEmitted(spec: SliceSpec8): Record<string, string> {
  const s = sliceOf(spec.id);
  return s.getCSSVariables(s.defaultState as never) as Record<string, string>;
}

/** The grouped state of one single-step value, the other groups at their defaults. */
export function groupedState(row: StepRow, value: string): Record<string, unknown> {
  return { ...defaultState(row.slice.id), [row.group]: stepValue(value) };
}
/** The grouped state of one choice, the other groups at their defaults. */
export function choiceState(row: ChoiceRow, option: string): Record<string, unknown> {
  return { ...defaultState(row.slice.id), [row.group]: choiceValue(row, option) };
}

export const DEFAULTS: Record<Batch8Id, Record<string, unknown>> = {
  tooltip: { theme: { theme: 'dark' }, size: { step: 'md' }, corner: {} },
  viewer: { navButtonSize: { step: 'md' }, captionStyle: { style: 'plain' } },
};
/** The baseline key of each slice's all-defaults state. */
export const DEFAULT_KEY: Record<Batch8Id, string> = { tooltip: tooltipKey('dark', 'md'), viewer: viewerKey('md', 'plain') };
