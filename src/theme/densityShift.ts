import { globalThemeSliceRegistry } from './slice';
import { ensureThemeSlicesRegistered } from './registerThemeSlices';
import type { ToolcribSliceStateMap } from './sliceStateMap';

/**
 * One cross-slice operation as a product of per-slice moves (spike #1307): "one step roomier (or tighter) everywhere".
 * For every grouped slice, `densityShift(by)` is the patch compiled from a `shift` move on each of the slice's
 * spacing-chain groups, so it is one entry per slice that has any, keyed by slice id. A slice with no spacing group is
 * absent (the identity). Because each entry is a patch, applying it composes with every other patch and stays
 * relative to whatever the theme holds when it lands.
 * @barrelExport
 */
export function densityShift(by: number): Record<string, unknown> {
  ensureThemeSlicesRegistered();
  const out: Record<string, unknown> = {};
  for (const slice of globalThemeSliceRegistry.getAll()) {
    if (!slice.spacingGroups?.length || !slice.compileMoves) continue;
    out[slice.id] = slice.compileMoves(slice.spacingGroups.map((group) => ({ kind: 'shift', group, by })));
  }
  return out;
}

/**
 * Applies `densityShift(by)` through a theme's `setSliceState`, one call per affected slice.
 * @barrelExport
 */
export function applyDensityShift(setSliceState: <K extends keyof ToolcribSliceStateMap>(id: K, patch: never) => void, by: number): void {
  for (const [id, patch] of Object.entries(densityShift(by))) setSliceState(id as keyof ToolcribSliceStateMap, patch as never);
}
