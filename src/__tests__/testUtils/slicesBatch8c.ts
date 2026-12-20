/// <reference types="vite/client" />
/**
 * Helpers of #1308 step 8, batch 8c (compound slices; `sliceEditorControls.tsx` is deleted). See
 * `slicesBatch8c.law.test.tsx`.
 *
 * `SLICE_EDITOR_CONTROLS` here replaces the deleted record for the tests that draw one slice's section without the whole
 * editor: each entry is `deriveControls` over the slice's grouped export and its entry in the editor's spec table.
 */
import type { ReactNode } from 'react';
import { COMPOUND, deriveControls, SIMPLE, sliceSpecs, type SliceControl } from './slicesBatch8b';

const MODULES = import.meta.glob(['../../theme/*.{ts,tsx}', '../../components/**/*Slice.tsx'], { eager: true }) as Record<string, Record<string, unknown>>;

/** The `<name>Grouped` export of a built-in slice. */
export function groupedOf(id: string): any {
  for (const mod of Object.values(MODULES)) {
    for (const [name, value] of Object.entries(mod)) {
      if (name.endsWith('Grouped') && (value as { id?: string })?.id === id) return value;
    }
  }
  throw new Error(`no grouped export for the slice ${id}`);
}

export function editorControl(id: string): SliceControl {
  return (state: any, onChange: (patch: any) => void): ReactNode => {
    const spec = sliceSpecs()[id];
    if (!spec) throw new Error(`the spec table has no entry for ${id}`);
    return deriveControls(groupedOf(id), spec)(state, onChange);
  };
}

export const SLICE_EDITOR_CONTROLS: Record<string, SliceControl> = Object.fromEntries([...SIMPLE, ...COMPOUND].map((id) => [id, editorControl(id)]));
