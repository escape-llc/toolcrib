import type { z } from 'zod';
import type { Zod } from '../patchAlgebra';
import { defineKindedGroup, type Group, type KindedVars, type VarKinds } from '../groupedSlice';
import { BREAKPOINT_ORDER, type ResponsiveModeConfig } from '../responsive';
import { FACTOR_POINTS, type WPoint } from '../factors';
import { normalizeSize, SIZE5_STEPS, type Size5, type SizeNone } from '../scale';

/** A size mode as a spacing family takes it: a step of the five-step ladder, or `none`. */
export type TierMode = Size5 | SizeNone;
// A function, not a constant: `scale.ts` can still be loading when this module is first evaluated (an import cycle through the palette).
const modes = (): [TierMode, ...TierMode[]] => ['none', ...SIZE5_STEPS];

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const coerce = (v: unknown): TierMode => normalizeSize(v, SIZE5_STEPS, { none: true }) as TierMode;

/**
 * `normalize` for a section over the viewport `W`: base plus the tiers that differ from the tier below.
 * Unknown values resolve to `md` (the families' own rule), and a plain mode string is a section with no tier.
 */
function normalizeTiers(input: unknown): ResponsiveModeConfig<TierMode> {
  if (typeof input === 'string') return { base: coerce(input) };
  const record = isRecord(input) ? input : {};
  const out: ResponsiveModeConfig<TierMode> = { base: coerce(record.base) };
  let below = out.base;
  for (const tier of BREAKPOINT_ORDER) {
    const here = record[tier] === undefined ? below : coerce(record[tier]);
    if (here !== below) out[tier] = here;
    below = here;
  }
  return out;
}

/** Normal form: no tier equals the tier below it. */
function isNormal(value: ResponsiveModeConfig<TierMode>): boolean {
  let below = value.base;
  for (const tier of BREAKPOINT_ORDER) {
    const here = value[tier];
    if (here === undefined) continue;
    if (here === below) return false;
    below = here;
  }
  return true;
}

/** The mode in force at viewport point `w`: the widest configured tier at or below it, else `base`. */
function modeAt(value: ResponsiveModeConfig<TierMode>, w: WPoint): TierMode {
  let mode = value.base;
  const at = FACTOR_POINTS.W.indexOf(w);
  for (const tier of BREAKPOINT_ORDER) if (value[tier] !== undefined && FACTOR_POINTS.W.indexOf(tier) <= at) mode = value[tier]!;
  return mode;
}

/**
 * A spacing family (padding, margin, corner radius) as a group whose value is a section over the viewport `W`:
 * a base mode and the tiers that change it (mobile-first, piecewise constant), stored in normal form. The group's
 * support is `{W}`; `emitAt` reads the tier at `e.W`, so the emitter writes the base into the root rule and one
 * `@media (min-width)` block per tier that changes something.
 */
export function tierGroup<const K extends VarKinds>(opts: {
  vars: K;
  /** The variables of one mode. */
  emit: (mode: TierMode) => KindedVars<K>;
}): Group<ResponsiveModeConfig<TierMode>, keyof K & string, false, KindedVars<K>> {
  type G = ResponsiveModeConfig<TierMode>;
  return defineKindedGroup({
    vars: opts.vars,
    // A getter for the same reason `modes` is a function: the slices build their group while `scale.ts` may be loading.
    control: { type: 'tier', get values() { return modes(); } },
    defaultValue: { base: 'md' } as G,
    emit: (value: G) => opts.emit(modeAt(value, 'base')),
    emitAt: (value: G, e) => opts.emit(modeAt(value, e.W)),
    support: ['W'],
    normalize: normalizeTiers,
    schema: (z: Zod) => {
      const tier = z.enum(modes());
      return z
        .strictObject({ base: tier, sm: tier.optional(), md: tier.optional(), lg: tier.optional(), xl: tier.optional() })
        .refine(isNormal, 'a tier must differ from the tier below it') as unknown as z.ZodType<G>;
    },
  });
}
