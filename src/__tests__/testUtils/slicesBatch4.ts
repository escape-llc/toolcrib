/**
 * The contract table of #1308 step 7, batch 4 (Select, Combobox, Tree, Rating, CommandPalette): ONE place that names each
 * slice's grouped shape, so a ruling that renames a group is a one-line edit here.
 *
 * Oracles: the owner's rulings on #1308 (D1: all five use the spacing scale and so start moving under `densityShift`;
 * D4: CommandPalette's free `maxListHeight` string becomes a size ladder), the audit table of the step (which group kind
 * each field becomes), and `fixtures/slicesPre1308s7d.json`, the frozen emission of the five flat slices at 3bc527b.
 * Nothing here is read from the grouped implementation.
 *
 * API choices made by the test author (the contract names no group): a slice has one group per old field, each a
 * `{ step }` group named after what it styles: `padding` (Select, Combobox: the trigger / input padding), `item` (Select,
 * Combobox, CommandPalette: the item padding, the old `itemDensity`), `indent` and `itemGap` (Tree), `iconSize` and `gap`
 * (Rating), `list` (CommandPalette: the old `maxListHeight`). The grouped slice object is exported as `<id>Grouped`
 * (`selectGrouped`, `comboboxGrouped`, `treeGrouped`, `ratingGrouped`, `commandPaletteGrouped`), as `cardGrouped` is.
 *
 * Domains and axes (the rule each group follows):
 *  - every size row marked `spacing` is on the spacing scale (`--ai-unit-space`) and the spacing axis: it moves one
 *    ladder step per `densityShift` step, `none` (Tree) a fixed point outside the chain. These are Select.padding,
 *    Select.item, Combobox.padding, Combobox.item, Tree.indent, Tree.itemGap, Rating.gap, CommandPalette.item and
 *    CommandPalette.list.
 *  - Rating.iconSize is the one row off the spacing scale: it is the CONTROL domain (an icon is sized like a control, the
 *    audit's `stepGroup(control)`), on the step axis, so `densityShift` never names it.
 *  - CommandPalette.list (D4). Ruling taken by the test author: the domain is SPACE, the domain that already holds the
 *    sizes of panels and lists (the AppShell sidebar width and the Table row height are space-domain, spacing-axis
 *    groups). The ladder is the four steps `sm | md | lg | xl` (no `xs`, no `none`: a list that scrolls has a height;
 *    `xs` is not offered by the ruling); the default `md` is today's `21.875rem` EXACTLY at scale 1 (21.875 rem is the
 *    value of the step `md` at scale 1: the baseline pins it), the other steps scale by the ladder's own multipliers.
 *    No existing group has a four-step ladder; the implementer adds one (a `ladder: 'size4'` option or a dedicated group
 *    kind) and the tests demand only what the table says: values, default, domain, axis, strictness of the schema. The free
 *    CSS string is gone: a patch carrying `{ step: '30rem' }` (or any non-step) is rejected by the strict schema.
 *    Because the literal `21.875rem` did not follow `--ai-scale` and the ladder does, the old value is pinned only at
 *    scale 1 (the baseline test says so); at scale 1.5 the list is 1.5 times taller, by design.
 */
import { sliceOf } from './spacingFields';
import { groupValue } from './slicesBatch1';
import { scaleVariables } from '../../theme/scale';

export { groupValue };

export type Batch4Id = 'select' | 'combobox' | 'tree' | 'rating' | 'commandpalette';

/** One field of a slice: one group of the grouped shape, one variable. */
export interface FieldSpec {
  /** The group in the grouped state. */
  group: string;
  /** The old flat state key (the baseline fixture's key). */
  flatField: string;
  /** The group's leaf: always `step`. */
  leaf: string;
  kind: 'size';
  /** Every value the field accepts, in ladder order (`none` first when it opts in). */
  values: string[];
  /** The values the frozen baseline holds (the flat slice had a value for each; `list` has only its default). */
  baselined: string[];
  /** The default value of the field. */
  def: string;
  /** The one variable the group owns. */
  variables: string[];
  /** Moves under `densityShift` (D1): the field's site is on the spacing scale and the spacing axis. */
  spacing: boolean;
  /** The values are numbers evaluated at scale 1 (`list`: no flat value exists for the other steps). */
  numeric?: boolean;
}

export interface SliceSpec {
  id: Batch4Id;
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
/** The CommandPalette list ladder (D4): four steps, no `xs`, no `none`. */
export const LIST_STEPS = ['sm', 'md', 'lg', 'xl'];
/** Today's default list height, in rem, at the step `md` and scale 1 (frozen; the baseline test pins the fixture to it). */
export const OLD_LIST_REM = 21.875;

const size = (group: string, flatField: string, values: string[], variable: string, spacing: boolean, def = 'md'): FieldSpec => ({
  group, flatField, leaf: 'step', kind: 'size', values, baselined: values, def, variables: [variable], spacing,
});

export const SLICES4: SliceSpec[] = [
  {
    id: 'select', groupedExport: 'selectGrouped', themeExport: 'SelectThemeSlice', name: 'Select',
    sliceFile: 'Form/SelectSlice.tsx', compFile: 'Form/Select.tsx',
    fields: [size('padding', 'padding', S5, '--ai-select-trigger-padding', true), size('item', 'itemDensity', S3, '--ai-select-item-padding', true)],
  },
  {
    id: 'combobox', groupedExport: 'comboboxGrouped', themeExport: 'ComboboxThemeSlice', name: 'Combobox',
    sliceFile: 'Form/ComboboxSlice.tsx', compFile: 'Form/Combobox.tsx',
    fields: [size('padding', 'padding', S5, '--ai-combobox-input-padding', true), size('item', 'itemDensity', S3, '--ai-combobox-item-padding', true)],
  },
  {
    id: 'tree', groupedExport: 'treeGrouped', themeExport: 'TreeThemeSlice', name: 'Tree',
    sliceFile: 'Tree/TreeSlice.tsx', compFile: 'Tree/Tree.tsx',
    fields: [
      size('indent', 'indent', ['none', ...S5], '--ai-tree-indent', true),
      size('itemGap', 'itemGap', ['none', ...S3], '--ai-tree-item-gap', true, 'none'),
    ],
  },
  {
    id: 'rating', groupedExport: 'ratingGrouped', themeExport: 'RatingThemeSlice', name: 'Rating',
    sliceFile: 'Rating/RatingSlice.tsx', compFile: 'Rating/Rating.tsx',
    fields: [
      // the control domain, step axis: an icon is sized like a control, so a density shift never names it
      size('iconSize', 'iconSize', S3, '--ai-rating-icon-size', false),
      size('gap', 'gap', S5, '--ai-rating-gap', true, 'sm'),
    ],
  },
  {
    id: 'commandpalette', groupedExport: 'commandPaletteGrouped', themeExport: 'CommandPaletteThemeSlice', name: 'CommandPalette',
    sliceFile: 'CommandPalette/CommandPaletteSlice.tsx', compFile: 'CommandPalette/CommandPalette.tsx',
    fields: [
      size('item', 'itemDensity', S3, '--ai-commandpalette-item-padding', true),
      // D4: the old free string `maxListHeight` is a space-domain ladder of four steps; only the default has a flat value
      { ...size('list', 'maxListHeight', LIST_STEPS, '--ai-commandpalette-max-list-height', true), baselined: ['md'], numeric: true },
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
export const ROWS: FieldRow[] = SLICES4.flatMap((slice) =>
  slice.fields.map((f) => ({ ...f, slice, title: `${slice.id}.${f.group}`, variable: f.variables[0] })),
);

export const SPACING_IDS: Batch4Id[] = SLICES4.filter((s) => s.fields.some((f) => f.spacing)).map((s) => s.id);

/** The shift chain of a size row, lowest first: `none` is a fixed point OUTSIDE the chain of a spacing row. */
export const chainOf = (row: FieldRow): string[] => (row.spacing ? row.values.filter((v) => v !== 'none') : row.values);

/** The expected token numbers of the list height at one step and scale 1: today's `md` value times the step's multiplier. */
export function listRem(step: string): number {
  return OLD_LIST_REM * Number(scaleVariables(1)[`--ai-scale-${step}`]);
}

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
 * frozen baseline is keyed by the old flat value, and it must hold in both shapes (it passes at 3bc527b, flat, and after
 * the change, grouped). The flat `list` has only its default (the `md` step): any other step is not a flat state.
 */
export function stateFor(row: FieldRow, value: string): Record<string, unknown> {
  if (isGrouped(row)) return groupedState(row, value);
  const d = sliceOf(row.slice.id).defaultState as Record<string, unknown>;
  if (row.numeric) return { ...d };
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
