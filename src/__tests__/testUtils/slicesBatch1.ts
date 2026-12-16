/**
 * The contract table of #1308 step 7, batch 1 (Separator, Breadcrumb, Toolbar, UIGroup, Gallery, Kbd): ONE place that
 * names each slice's grouped shape, so a ruling that renames a group is a one-line edit here.
 *
 * Oracles: the owner's rulings on #1308 (D1: Breadcrumb and Toolbar use the spacing scale and so start moving under
 * `densityShift`; the other four do not), and the audit table of the step (which group kind each field becomes).
 * `fixtures/slicesPre1308s7a.json` is the frozen emission of the six flat slices at cd645b8; nothing here is read
 * from the grouped implementation.
 *
 * API choices made by the test author (the contract names no group): each slice has ONE group, named after its
 * field where the field is a size (`thickness`, `gap`, `slotGap`, `overlap`: a `{ step }` value), and
 * `thumbnail` / `bottomEdge` for the two choice fields (`{ aspectRatio }`, `{ appearance }`). The grouped slice object
 * is exported as `<id>Grouped` (`separatorGrouped`, `uiGroupGrouped`, ...), as `cardGrouped` is.
 */
import { sliceOf } from './spacingFields';

export type BatchId = 'separator' | 'breadcrumb' | 'toolbar' | 'uigroup' | 'gallery' | 'kbd';

export interface BatchSlice {
  id: BatchId;
  /** Directory and file prefix under `src/components`. */
  dir: string;
  /** Exported name of the grouped slice object. */
  groupedExport: string;
  /** Exported name of the ThemeSlice object literal (the docs generator reads it statically). */
  themeExport: string;
  /** The one group. */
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
  /** The one variable the slice owns. */
  variable: string;
  /** Moves under `densityShift` (D1): the slice's one site is on the spacing scale. */
  spacing: boolean;
  /** The CSS domain the size scales with, for a size field. */
  domain?: 'space' | 'thickness';
}

const S5 = ['xs', 'sm', 'md', 'lg', 'xl'];
const S3 = ['sm', 'md', 'lg'];

export const BATCH: BatchSlice[] = [
  { id: 'separator', dir: 'Separator', groupedExport: 'separatorGrouped', themeExport: 'SeparatorThemeSlice', group: 'thickness', flatField: 'thickness', leaf: 'step', kind: 'size', values: ['none', ...S5], def: 'xs', variable: '--ai-separator-thickness', spacing: false, domain: 'thickness' },
  { id: 'breadcrumb', dir: 'Breadcrumb', groupedExport: 'breadcrumbGrouped', themeExport: 'BreadcrumbThemeSlice', group: 'gap', flatField: 'gap', leaf: 'step', kind: 'size', values: S5, def: 'sm', variable: '--ai-breadcrumb-gap', spacing: true, domain: 'space' },
  { id: 'toolbar', dir: 'Toolbar', groupedExport: 'toolbarGrouped', themeExport: 'ToolbarThemeSlice', group: 'slotGap', flatField: 'slotGap', leaf: 'step', kind: 'size', values: ['none', ...S5], def: 'md', variable: '--ai-toolbar-slot-gap', spacing: true, domain: 'space' },
  { id: 'uigroup', dir: 'UIGroup', groupedExport: 'uiGroupGrouped', themeExport: 'UIGroupThemeSlice', group: 'overlap', flatField: 'overlap', leaf: 'step', kind: 'size', values: ['none', ...S3], def: 'sm', variable: '--ai-uigroup-overlap', spacing: false, domain: 'thickness' },
  { id: 'gallery', dir: 'Gallery', groupedExport: 'galleryGrouped', themeExport: 'GalleryThemeSlice', group: 'thumbnail', flatField: 'thumbnailAspectRatio', leaf: 'aspectRatio', kind: 'choice', values: ['square', 'landscape', 'portrait', 'auto'], def: 'square', variable: '--ai-gallery-thumbnail-aspect-ratio', spacing: false },
  { id: 'kbd', dir: 'Kbd', groupedExport: 'kbdGrouped', themeExport: 'KbdThemeSlice', group: 'bottomEdge', flatField: 'appearance', leaf: 'appearance', kind: 'choice', values: ['raised', 'flat'], def: 'raised', variable: '--ai-kbd-border-bottom-width', spacing: false },
];

export const SPACING_IDS: BatchId[] = BATCH.filter((s) => s.spacing).map((s) => s.id);
export const NON_SPACING_IDS: BatchId[] = BATCH.filter((s) => !s.spacing).map((s) => s.id);

/** The group value of one field value: `{ step }` for a size, `{ <leaf>: value }` for a choice. */
export const groupValue = (s: BatchSlice, value: string): Record<string, string> => ({ [s.leaf]: value });

/** The grouped state of one field value. */
export const groupedState = (s: BatchSlice, value: string): Record<string, unknown> => ({ [s.group]: groupValue(s, value) });

/** True once the registered slice is grouped (its state holds the group record, not the old flat string). */
export function isGrouped(s: BatchSlice): boolean {
  const d = sliceOf(s.id).defaultState as Record<string, unknown>;
  return typeof d[s.group] === 'object' && d[s.group] !== null;
}

/**
 * The state of one field value in whichever shape the registered slice has now: the frozen baseline is keyed by the old
 * flat value, and it must hold in both shapes (it passes at cd645b8, flat, and after the change, grouped).
 */
export function stateFor(s: BatchSlice, value: string): Record<string, unknown> {
  return isGrouped(s) ? groupedState(s, value) : { [s.flatField]: value };
}

/** The slice's emitted variables for one field value, whichever shape the slice has. */
export function emittedFor(s: BatchSlice, value: string): Record<string, string> {
  return sliceOf(s.id).getCSSVariables(stateFor(s, value) as never) as Record<string, string>;
}
