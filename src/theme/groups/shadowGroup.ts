import type { Group } from '../groupedSlice';
import { shadowValue } from '../scale';
import { stepGroup, type StepValue } from './stepGroup';

/** A shadow group's value: the depth step on the Size3 ladder, or `none` for no shadow. */
export type ShadowDepth = StepValue<'size3', true>;

/** One shadow layer: `[y, blur, spread, alpha]`, factors of the blur and alpha units (see `shadowValue`). */
export type ShadowLayers = Parameters<typeof shadowValue>[1];

/**
 * The shadow depth step (Size3, or `none`) to one `box-shadow` variable, drawn from the owning site's layers.
 * No Card, DataTable, Modal or Drawer field uses it (the menus and popups own shadow depth); it exists so the
 * next slice that has one reuses the definition.
 */
export function shadowGroup<const V extends string>(opts: { var: V; layers: ShadowLayers; defaultStep?: 'sm' | 'md' | 'lg' }): Group<ShadowDepth, V, true> {
  return stepGroup({
    var: opts.var,
    kind: 'shadow',
    ladder: 'size3',
    none: true,
    defaultStep: opts.defaultStep ?? 'md',
    render: (step) => shadowValue(step, opts.layers),
  });
}
