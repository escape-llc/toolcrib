/**
 * The contract table of #1308 step 7, batch 2 (AlertDialog, Popup, HoverCard, DropdownMenu, ContextMenu, Toast): ONE
 * place that names each slice's grouped shape, so a ruling that renames a group is a one-line edit here.
 *
 * Oracles: the owner's rulings on #1308 (D1: DropdownMenu and ContextMenu use the spacing scale for the item padding and
 * so start moving under `densityShift`; the other four do not use spacing), the audit table of the step (which group
 * kind each field becomes: AlertDialog is a copy of Modal's `backdrop` + `overlay`; Popup and HoverCard borders are
 * `stepGroup` of kind `border`, not `edgeGroup`), and `fixtures/slicesPre1308s7b.json`, the frozen emission of the six
 * flat slices at 277b03f. Nothing here is read from the grouped implementation.
 *
 * API choices made by the test author (the contract names no group): a slice has one group per old field. A size field
 * is a `{ step }` group named after what it styles: `backdrop` and `overlay` (AlertDialog, as in Modal), `shadow` and
 * `border` (Popup, HoverCard), `shadow` and `item` (the two menus: the item padding), `shadow` (Toast). Toast's
 * `accentStyle` is the choice group `accent` holding `{ style }`. The grouped slice object is exported as
 * `<id>Grouped` (`alertDialogGrouped`, `popupGrouped`, `hoverCardGrouped`, `dropdownMenuGrouped`, `contextMenuGrouped`,
 * `toastGrouped`), as `modalGrouped` is. The batch 1 helpers (`groupValue`, `sliceOf`) are reused, not copied: a batch 1
 * slice has exactly one group, so the state builders here merge a field into the slice's default state.
 */
import { sliceOf } from './spacingFields';
import { groupValue } from './slicesBatch1';

export { groupValue };

export type Batch2Id = 'alertdialog' | 'popup' | 'hoverCard' | 'dropdownmenu' | 'contextmenu' | 'toast';

/** One field of a slice: one group of the grouped shape, one variable. */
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
  /** The one variable the group owns. */
  variable: string;
  /** Moves under `densityShift` (D1): the field's site is on the spacing scale. */
  spacing: boolean;
}

export interface SliceSpec {
  id: Batch2Id;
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

const S3 = ['sm', 'md', 'lg'];
const S3N = ['none', ...S3];

const size = (group: string, flatField: string, values: string[], variable: string, spacing = false): FieldSpec => ({
  group, flatField, leaf: 'step', kind: 'size', values, def: 'md', variable, spacing,
});

export const SLICES2: SliceSpec[] = [
  {
    id: 'alertdialog', groupedExport: 'alertDialogGrouped', themeExport: 'AlertDialogThemeSlice', name: 'AlertDialog',
    sliceFile: 'AlertDialog/AlertDialogSlice.tsx', compFile: 'AlertDialog/AlertDialog.tsx',
    fields: [
      size('backdrop', 'backdropBlur', S3N, '--ai-alertdialog-backdrop-blur'),
      size('overlay', 'overlayDarkness', S3, '--ai-alertdialog-overlay-bg'),
    ],
  },
  {
    id: 'popup', groupedExport: 'popupGrouped', themeExport: 'PopupThemeSlice', name: 'Popup',
    sliceFile: 'Overlay/PopupSlice.tsx', compFile: 'Overlay/Popup.tsx',
    fields: [size('shadow', 'shadowDepth', S3N, '--ai-popup-shadow'), size('border', 'borderStyle', S3N, '--ai-popup-border')],
  },
  {
    id: 'hoverCard', groupedExport: 'hoverCardGrouped', themeExport: 'HoverCardThemeSlice', name: 'HoverCard',
    sliceFile: 'HoverCard/HoverCardSlice.tsx', compFile: 'HoverCard/HoverCard.tsx',
    fields: [size('shadow', 'shadowDepth', S3N, '--ai-hovercard-shadow'), size('border', 'borderStyle', S3N, '--ai-hovercard-border')],
  },
  {
    id: 'dropdownmenu', groupedExport: 'dropdownMenuGrouped', themeExport: 'DropdownMenuThemeSlice', name: 'DropdownMenu',
    sliceFile: 'DropdownMenu/DropdownMenuSlice.tsx', compFile: 'DropdownMenu/DropdownMenu.tsx',
    fields: [size('shadow', 'shadowDepth', S3N, '--ai-dropdownmenu-shadow'), size('item', 'itemDensity', S3, '--ai-dropdownmenu-item-padding', true)],
  },
  {
    id: 'contextmenu', groupedExport: 'contextMenuGrouped', themeExport: 'ContextMenuThemeSlice', name: 'ContextMenu',
    sliceFile: 'ContextMenu/ContextMenuSlice.tsx', compFile: 'ContextMenu/ContextMenu.tsx',
    fields: [size('shadow', 'shadowDepth', S3N, '--ai-contextmenu-shadow'), size('item', 'itemDensity', S3, '--ai-contextmenu-item-padding', true)],
  },
  {
    id: 'toast', groupedExport: 'toastGrouped', themeExport: 'ToastThemeSlice', name: 'Toast',
    sliceFile: 'Toast/ToastSlice.tsx', compFile: 'Toast/Toast.tsx',
    fields: [
      size('shadow', 'shadowDepth', S3N, '--ai-toast-shadow'),
      { group: 'accent', flatField: 'accentStyle', leaf: 'style', kind: 'choice', values: ['stripe', 'border-only'], def: 'stripe', variable: '--ai-toast-accent-width', spacing: false },
    ],
  },
];

/** A field with the slice it lives in: the unit of every per-field law. */
export interface FieldRow extends FieldSpec {
  slice: SliceSpec;
  /** `<slice id>.<group>`, for test titles. */
  title: string;
}
export const ROWS: FieldRow[] = SLICES2.flatMap((slice) => slice.fields.map((f) => ({ ...f, slice, title: `${slice.id}.${f.group}` })));

export const SPACING_IDS: Batch2Id[] = SLICES2.filter((s) => s.fields.some((f) => f.spacing)).map((s) => s.id);
export const NON_SPACING_IDS: Batch2Id[] = SLICES2.filter((s) => !s.fields.some((f) => f.spacing)).map((s) => s.id);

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
 * frozen baseline is keyed by the old flat value, and it must hold in both shapes (it passes at 277b03f, flat, and after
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
