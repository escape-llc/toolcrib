/**
 * Shared fixture for the #1208 (campaign #1202, phase 2A) spacing-domain tests.
 *
 * Oracles (nothing here is read from the new implementation):
 *  - the field list, ladders, `none` opt-ins and default steps are the issue's
 *    ruling 1/2 table (#1208);
 *  - `old` is each field's pre-change `normal` value in rem, copied from the
 *    slice tables as they stood on main at 5e1859d (git history is the oracle for
 *    "md at scale 1 equals the old normal value exactly", ruling 2);
 *  - evaluation uses the independent CSS evaluator in cssCalc.ts.
 */
import { globalThemeSliceRegistry, type ThemeSlice } from '../../theme/slice';
import { ensureThemeSlicesRegistered } from '../../theme/registerThemeSlices';
import { setTo } from '../../theme/patchAlgebra';
import { getPaddingVariables } from '../../theme/padding';
import { getMarginVariables } from '../../theme/margin';
import { getRadiusVariables } from '../../theme/radius';
import { SIZE3_STEPS, SIZE5_STEPS, scaleVariables } from '../../theme/scale';
import { evalCss } from './cssCalc';

/** Where a field lives: a registered slice, and its key (inside `group`'s value for a grouped slice). */
export interface FieldRef {
  slice: string;
  key: string;
  group?: string;
}

export interface SpacingField extends FieldRef {
  /** Exported type name, as in the source today (ruling 1). */
  typeName: string;
  ladder: 'S5' | 'S3';
  /** Field opts into `none` (a real zero). */
  none: boolean;
  /** Mapped step of the field's current default (ruling 2). */
  def: string;
  /** Output variable -> pre-change `normal` value, as a token list in rem (0 = a literal zero). */
  old: Record<string, number[]>;
  /** Variables exempt from the strict ratio law (row height is clamped by content). */
  noRatio?: string[];
  /** Other variables the field's group owns that this field never changes: a sparse override of the group emits them too. */
  groupVars?: string[];
  /** Variables whose value at `none` is not required to be zero. */
  noneNonZero?: string[];
}

const S = (typeName: string, slice: string, key: string, ladder: 'S5' | 'S3', none: boolean, def: string, old: Record<string, number[]>, extra: Partial<SpacingField> = {}): SpacingField => ({
  typeName, slice, key, ladder, none, def, old, ...extra,
});

export const FIELDS: SpacingField[] = [
  // Size5 + none
  S('CardPadding', 'card', 'step', 'S5', true, 'md', { '--ai-card-padding': [1.25, 1.5], '--ai-card-header-padding': [1.25, 1.5], '--ai-card-inset': [1.5], '--ai-card-padding-block': [1.25] }, { group: 'spacing' }),
  S('AppShellDensity', 'appshell', 'step', 'S5', true, 'md', {
    '--ai-appshell-header-padding': [0.75, 1.5], '--ai-appshell-main-padding': [1],
    '--ai-appshell-sidebar-padding': [1, 0.75], '--ai-appshell-sidebar-width': [16], '--ai-appshell-sidebar-inset': [0.75], '--ai-appshell-sidebar-padding-block': [1],
  }, { group: 'density', noneNonZero: ['--ai-appshell-sidebar-width'] }),
  S('ToolbarSlotGap', 'toolbar', 'step', 'S5', true, 'md', { '--ai-toolbar-slot-gap': [0.5] }, { group: 'slotGap' }),
  // #1308 step 7 batch 3 (D1): Button, Toggle, Input, FileUpload and Label are grouped; each spacing field is the `{ step }` of its group
  S('ButtonIconGap', 'button', 'step', 'S5', true, 'md', { '--ai-button-icon-gap': [0.5] }, { group: 'iconGap' }),
  // #1308 step 7 batch 4 (D1): Select, Combobox, Tree, Rating and CommandPalette are grouped; each spacing field is the `{ step }` of its group
  S('TreeIndent', 'tree', 'step', 'S5', true, 'md', { '--ai-tree-indent': [1.25] }, { group: 'indent' }),
  // The margin leaf of the header sum (#1307), at its non-detached arm (the arm whose margin offers `none`).
  S('DrawerHeaderMargin', 'drawer', 'margin', 'S5', true, 'none', { '--ai-drawer-header-margin': [0, 0, 1, 0] }, { group: 'header', groupVars: ['--ai-drawer-header-border-radius'] }),
  // Size5
  S('CollapsiblePadding', 'collapsible', 'step', 'S5', false, 'md', { '--ai-collapsible-header-padding': [0.875, 1.125], '--ai-collapsible-content-padding': [1, 1.125] }, { group: 'padding' }),
  S('AccordionHeaderPadding', 'accordion', 'step', 'S5', false, 'md', { '--ai-accordion-header-padding': [0.875, 1.125] }, { group: 'headerPadding' }),
  S('TogglePadding', 'toggle', 'step', 'S5', false, 'md', { '--ai-toggle-padding': [0.4375, 0.75], '--ai-toggle-gap': [0.375] }, { group: 'padding' }),
  S('InputPadding', 'input', 'step', 'S5', false, 'md', { '--ai-input-padding': [0.5, 0.75] }, { group: 'padding' }),
  S('SelectPadding', 'select', 'step', 'S5', false, 'md', { '--ai-select-trigger-padding': [0.5, 0.75] }, { group: 'padding' }),
  S('ComboboxPadding', 'combobox', 'step', 'S5', false, 'md', { '--ai-combobox-input-padding': [0.5, 0.75] }, { group: 'padding' }),
  S('FileUploadDensity', 'fileUpload', 'step', 'S5', false, 'md', { '--ai-fileupload-dropzone-padding': [1.5] }, { group: 'density' }),
  // TableDensity: cell/header padding were var(--ai-padding-sm|md) under mode normal (0.375rem 0.75rem / 0.5rem 1rem); row height 44px.
  S('TableDensity', 'table', 'step', 'S5', false, 'md', {
    '--ai-table-cell-padding': [0.375, 0.75], '--ai-table-header-padding': [0.5, 1], '--ai-table-row-height': [2.75],
  }, { noRatio: ['--ai-table-row-height'], group: 'density' }),
  S('BreadcrumbGap', 'breadcrumb', 'step', 'S5', false, 'sm', { '--ai-breadcrumb-gap': [0.5] }, { group: 'gap' }),
  S('LabelGap', 'label', 'step', 'S5', false, 'md', { '--ai-label-gap': [0.5] }, { group: 'gap' }),
  // #1308 step 7 batch 7 (D1): RadioGroup is grouped; the gap is the `{ step }` of its group `gap` and moves with densityShift
  S('RadioGroupGap', 'radiogroup', 'step', 'S5', false, 'md', { '--ai-radiogroup-gap-horizontal': [1.25], '--ai-radiogroup-gap-vertical': [0.625] }, { group: 'gap' }),
  S('RatingGap', 'rating', 'step', 'S5', false, 'sm', { '--ai-rating-gap': [0.25] }, { group: 'gap' }),
  // Size3
  S('CommandPaletteItemDensity', 'commandpalette', 'step', 'S3', false, 'md', { '--ai-commandpalette-item-padding': [0.4375, 0.75] }, { group: 'item' }),
  // #1308 step 7 batch 2 (D1): the menus are grouped; the item padding is the `{ step }` of the group `item`, and moves with densityShift
  S('ContextMenuItemDensity', 'contextmenu', 'step', 'S3', false, 'md', { '--ai-contextmenu-item-padding': [0.4375, 0.75] }, { group: 'item' }),
  S('DropdownMenuItemDensity', 'dropdownmenu', 'step', 'S3', false, 'md', { '--ai-dropdownmenu-item-padding': [0.4375, 0.75] }, { group: 'item' }),
  S('ComboboxItemDensity', 'combobox', 'step', 'S3', false, 'md', { '--ai-combobox-item-padding': [0.4375, 0.75] }, { group: 'item' }),
  S('SelectItemDensity', 'select', 'step', 'S3', false, 'md', { '--ai-select-item-padding': [0.4375, 0.75] }, { group: 'item' }),
  // Size3 + none
  S('SidebarItemGap', 'sidebar', 'step', 'S3', true, 'sm', { '--ai-sidebar-item-gap': [0.375] }, { group: 'itemGap' }),
  S('AccordionItemGap', 'accordion', 'step', 'S3', true, 'sm', { '--ai-accordion-item-gap': [0.75] }, { group: 'itemGap' }),
  S('TreeItemGap', 'tree', 'step', 'S3', true, 'none', { '--ai-tree-item-gap': [0.25] }, { group: 'itemGap' }),
];

export function stepsOf(f: SpacingField): string[] {
  return [...(f.ladder === 'S5' ? SIZE5_STEPS : SIZE3_STEPS)];
}
/** Every value the field accepts, `none` included when it opted in. */
export function validValues(f: SpacingField): string[] {
  return f.none ? ['none', ...stepsOf(f)] : stepsOf(f);
}
/** Values that must be treated as unknown and resolve to the field's default step (ruling 3). */
export function unknownValues(f: SpacingField): unknown[] {
  const out: unknown[] = [
    'compact', 'normal', 'spacious', 'detached', 'thin', 'thick', 'large', '', 'MD', ' md', 'md ', 'huge', 'auto', 'null', 'undefined',
    undefined, null, 0, 3, true, false, {}, [],
  ];
  if (!f.none) out.push('none');
  if (f.ladder === 'S3') out.push('xs', 'xl');
  return out;
}

export function sliceOf(id: string): ThemeSlice {
  ensureThemeSlicesRegistered();
  const s = globalThemeSliceRegistry.get(id);
  if (!s) throw new Error(`slice not registered: ${id}`);
  return s;
}

/** The slice state with exactly one field replaced (a grouped slice nests it in its group). */
export function stateWith(f: FieldRef, value: unknown): Record<string, unknown> {
  const s = sliceOf(f.slice);
  const d = s.defaultState as Record<string, unknown>;
  return f.group ? { ...d, [f.group]: { ...(d[f.group] as object), [f.key]: value } } : { ...d, [f.key]: value };
}

/** An override naming just this field (for a grouped slice, the whole group holding it, since a group is the unit of override). */
export function patchWith(f: FieldRef, value: unknown): Record<string, unknown> {
  const s = sliceOf(f.slice);
  const d = s.defaultState as Record<string, Record<string, unknown>>;
  // A grouped slice's override is a patch per group: here a constant, the whole group with this field replaced.
  return f.group ? { [f.group]: setTo({ ...d[f.group], [f.key]: value }) } : { [f.key]: value };
}

/** The field's leaf path in the slice state: `key`, or `group.key` for a grouped slice. */
export function fieldPath(f: FieldRef): string {
  return f.group ? `${f.group}.${f.key}` : f.key;
}

/** An override naming every listed field with the same value (the fields of one slice, each group once). */
export function patchAll(fields: FieldRef[], value: unknown): Record<string, unknown> {
  return Object.assign({}, ...fields.map((f) => patchWith(f, value)));
}

/** An override that names the field's owner but gives it no value. */
export function undefinedPatch(f: FieldRef): Record<string, unknown> {
  return { [f.group ?? f.key]: undefined };
}

/** The field's default value in the slice's default state. */
export function defaultOf(f: FieldRef): unknown {
  const d = sliceOf(f.slice).defaultState as Record<string, unknown>;
  return f.group ? (d[f.group] as Record<string, unknown>)[f.key] : d[f.key];
}

/** The slice's CSS variables with exactly one field replaced. */
export function varsFor(f: FieldRef, value: unknown): Record<string, string> {
  return sliceOf(f.slice).getCSSVariables(stateWith(f, value)) as Record<string, string>;
}

/** Splits a declaration value into its top-level whitespace-separated tokens. */
export function tokenize(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (/\s/.test(ch) && depth === 0) {
      if (cur) out.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

const MD = { ...getPaddingVariables('md'), ...getMarginVariables('md'), ...getRadiusVariables('md') };
/** Replaces a reference to a global padding/margin/radius token with that token's md table entry. */
function expandGlobalTokens(value: string): string {
  return value.replace(/var\(\s*(--ai-(?:padding|margin|radius)-[\w-]+)\s*(?:,[^()]*)?\)/g, (_m, name: string) => MD[name] ?? _m);
}

/** Evaluates a declaration value to its token numbers (rem) at a scale, with optional variable overrides. */
export function evalTokens(value: string, scale = 1, extra: Record<string, string> = {}): number[] {
  const vars = { ...scaleVariables(scale), ...extra };
  return tokenize(expandGlobalTokens(value)).map((t) => evalCss(t, vars));
}

/** A literal rem in a declared value: a digit or `}` (a template hole) directly before `rem`. */
export const REM_LITERAL = /(\d|\})\s*rem\b/;
