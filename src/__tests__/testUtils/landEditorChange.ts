import { globalThemeSliceRegistry } from '../../theme/slice';
import { ensureThemeSlicesRegistered } from '../../theme/registerThemeSlices';

type Rec = Record<string, unknown>;

/**
 * What a Theme Editor control's `onChange` produces, landed on the state it was rendered with, the way
 * `setSliceState` lands it: a grouped slice's control emits a patch (compiled from moves, #1307), so the next state
 * is the slice's `applyPatch`; any other slice's control emits the next state itself.
 */
export function landEditorChange(id: string, state: Rec, change: Rec): Rec {
  ensureThemeSlicesRegistered();
  const slice = globalThemeSliceRegistry.get(id);
  return slice?.applyPatch ? (slice.applyPatch(state, change) as Rec) : change;
}
