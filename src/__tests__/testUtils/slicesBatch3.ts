/**
 * The contract table of #1308 step 7, batch 3 (Label, Button, Input, FileUpload, ToggleGroup, Text): ONE place that
 * names each slice's grouped shape, so a ruling that renames a group is a one-line edit here.
 *
 * Oracles: the owner's rulings on #1308 (D1: Label, Button, Input, FileUpload and ToggleGroup use the spacing scale and so
 * start moving under `densityShift`; Text does not use spacing, its ramp follows the font ladder), and the audit table of
 * the step (which group kind each field becomes: the sizes are spacing groups, Input's border width is a `stepGroup` of
 * kind thickness, the weights and Text's scale are choice groups). `fixtures/slicesPre1308s7c.json` is the frozen
 * emission of the six flat slices at b371099; nothing here is read from the grouped implementation.
 *
 * API choices made by the test author (the contract names no group): a slice has one group per old field. A size field
 * is a `{ step }` group named after the old field (`gap`, `iconGap`, `padding`, `borderWidth`, `density`); a weight is the
 * choice group `weight` holding `{ weight }`; Text's `scale` is the choice group `scale` holding `{ scale }` (one choice
 * driving the five ramp variables: it is not on the spacing scale and no density shift moves it, so it has no chain).
 * The grouped slice object is exported as `<id>Grouped` (`labelGrouped`, `buttonGrouped`, `inputGrouped`,
 * `fileUploadGrouped`, `toggleGrouped`, `textGrouped`), as `cardGrouped` is. ToggleGroup's slice id is `toggle` and its
 * file `ToggleGroup/ToggleSlice.tsx` (the old `ToggleThemeSlice`, `defaultToggleState`, `getToggleVariables` names stay).
 * The batch 1 helpers (`groupValue`, `sliceOf`) are reused, not copied.
 */
import { sliceOf } from './spacingFields';
import { groupValue } from './slicesBatch1';

export { groupValue };

export type Batch3Id = 'label' | 'button' | 'input' | 'fileUpload' | 'toggle' | 'text';

/** One field of a slice: one group of the grouped shape, one or more variables. */
export interface FieldSpec {
  /** The group in the grouped state. */
  group: string;
  /** The old flat state key (the baseline fixture's key). */
  flatField: string;
  /** The group's leaf: `step` for a size, the field name for a choice. */
  leaf: string;
  kind: 'size' | 'choice';
  /** Every value the field accepts, in ladder order (`none` first when it opts in). */
  values: string[];
  /** The default value of the field. */
  def: string;
  /** Every variable the group owns (Toggle owns two, the Text ramp five). */
  variables: string[];
  /** Moves under `densityShift` (D1): the field's sites are on the spacing scale. */
  spacing: boolean;
}

export interface SliceSpec {
  id: Batch3Id;
  /** Exported name of the grouped slice object. */
  groupedExport: string;
  /** Exported name of the ThemeSlice object literal (the docs generator reads it statically). */
  themeExport: string;
  /** The prefix of the exported helpers: `default<Name>State`, `get<Name>Variables`. */
  name: string;
  /** Slice file and component file, relative to `src/components`. */
  sliceFile: string;
  compFile: string;
  fields: FieldSpec[];
}

const S5 = ['xs', 'sm', 'md', 'lg', 'xl'];
const S3 = ['sm', 'md', 'lg'];

const size = (group: string, flatField: string, values: string[], variables: string[], spacing: boolean, def = 'md'): FieldSpec => ({
  group, flatField, leaf: 'step', kind: 'size', values, def, variables, spacing,
});
const choice = (group: string, flatField: string, leaf: string, values: string[], def: string, variables: string[]): FieldSpec => ({
  group, flatField, leaf, kind: 'choice', values, def, variables, spacing: false,
});

export const SLICES3: SliceSpec[] = [
  {
    id: 'label', groupedExport: 'labelGrouped', themeExport: 'LabelThemeSlice', name: 'Label',
    sliceFile: 'Form/LabelSlice.tsx', compFile: 'Form/Label.tsx',
    fields: [
      choice('weight', 'weight', 'weight', ['normal', 'medium', 'semibold', 'bold'], 'normal', ['--ai-label-weight']),
      size('gap', 'gap', S5, ['--ai-label-gap'], true),
    ],
  },
  {
    id: 'button', groupedExport: 'buttonGrouped', themeExport: 'ButtonThemeSlice', name: 'Button',
    sliceFile: 'Form/ButtonSlice.tsx', compFile: 'Form/FormComponents.tsx',
    fields: [
      choice('weight', 'fontWeight', 'weight', ['normal', 'semibold', 'bold'], 'semibold', ['--ai-button-font-weight']),
      size('iconGap', 'iconGap', ['none', ...S5], ['--ai-button-icon-gap'], true),
    ],
  },
  {
    id: 'input', groupedExport: 'inputGrouped', themeExport: 'InputThemeSlice', name: 'Input',
    sliceFile: 'Form/InputSlice.tsx', compFile: 'Form/FormComponents.tsx',
    fields: [
      size('padding', 'padding', S5, ['--ai-input-padding'], true),
      // thickness domain, not the spacing scale: the border width does not move under densityShift
      size('borderWidth', 'borderWidth', ['none', ...S5], ['--ai-input-border-width'], false, 'xs'),
    ],
  },
  {
    id: 'fileUpload', groupedExport: 'fileUploadGrouped', themeExport: 'FileUploadThemeSlice', name: 'FileUpload',
    sliceFile: 'Form/FileUploadSlice.tsx', compFile: 'Form/FileUpload.tsx',
    fields: [size('density', 'density', S5, ['--ai-fileupload-dropzone-padding'], true)],
  },
  {
    id: 'toggle', groupedExport: 'toggleGrouped', themeExport: 'ToggleThemeSlice', name: 'Toggle',
    sliceFile: 'ToggleGroup/ToggleSlice.tsx', compFile: 'ToggleGroup/ToggleGroup.tsx',
    fields: [size('padding', 'padding', S5, ['--ai-toggle-padding', '--ai-toggle-gap'], true)],
  },
  {
    id: 'text', groupedExport: 'textGrouped', themeExport: 'TextThemeSlice', name: 'Text',
    sliceFile: 'Text/TextSlice.tsx', compFile: 'Text/Text.tsx',
    fields: [
      choice('scale', 'scale', 'scale', S3, 'md', ['--ai-text-size-xs', '--ai-text-size-sm', '--ai-text-size-md', '--ai-text-size-lg', '--ai-text-size-xl']),
    ],
  },
];

/** A field with the slice it lives in: the unit of every per-field law. */
export interface FieldRow extends FieldSpec {
  slice: SliceSpec;
  /** `<slice id>.<group>`, for test titles. */
  title: string;
  /** The first variable (the one a single-variable group owns). */
  variable: string;
}
export const ROWS: FieldRow[] = SLICES3.flatMap((slice) =>
  slice.fields.map((f) => ({ ...f, slice, title: `${slice.id}.${f.group}`, variable: f.variables[0] })),
);

export const SPACING_IDS: Batch3Id[] = SLICES3.filter((s) => s.fields.some((f) => f.spacing)).map((s) => s.id);
export const NON_SPACING_IDS: Batch3Id[] = SLICES3.filter((s) => !s.fields.some((f) => f.spacing)).map((s) => s.id);

/** The shift chain of a size row, lowest first. A spacing row walks the five steps with `none` a fixed point OUTSIDE the chain; any other size row (a `stepGroup`) has `none` as its lowest position. */
export const chainOf = (row: FieldRow): string[] => (row.spacing ? row.values.filter((v) => v !== 'none') : row.values);

/** The grouped state of one field value, the other fields at their defaults. */
export function groupedState(row: FieldRow, value: string): Record<string, unknown> {
  const d = sliceOf(row.slice.id).defaultState as Record<string, unknown>;
  return { ...d, [row.group]: groupValue(row as never, value) };
}

/** True once the registered slice is grouped (its state holds the group record, not the old flat string). */
export function isGrouped(row: FieldRow): boolean {
  const d = sliceOf(row.slice.id).defaultState as Record<string, unknown>;
  return typeof d[row.group] === 'object' && d[row.group] !== null;
}

/**
 * The state of one field value in whichever shape the registered slice has now, the other fields at their defaults: the
 * frozen baseline is keyed by the old flat value, and it must hold in both shapes (it passes at b371099, flat, and after
 * the change, grouped).
 */
export function stateFor(row: FieldRow, value: string): Record<string, unknown> {
  if (isGrouped(row)) return groupedState(row, value);
  const d = sliceOf(row.slice.id).defaultState as Record<string, unknown>;
  return { ...d, [row.flatField]: value };
}

/** The slice's emitted variables for one field value, whichever shape the slice has. */
export function emittedFor(row: FieldRow, value: string): Record<string, string> {
  return sliceOf(row.slice.id).getCSSVariables(stateFor(row, value) as never) as Record<string, string>;
}

/** The slice's emitted variables at its default state. */
export function defaultEmitted(slice: SliceSpec): Record<string, string> {
  const s = sliceOf(slice.id);
  return s.getCSSVariables(s.defaultState as never) as Record<string, string>;
}
