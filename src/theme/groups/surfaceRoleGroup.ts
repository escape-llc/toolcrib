import type { z } from 'zod';
import type { Zod } from '../patchAlgebra';
import { defineGroup, type Group } from '../groupedSlice';
import { css, type Css } from '../cssKinds';

/**
 * Surface-dependent fills as a finite set of ROLES, not a color. A fill in a slice says which
 * surface it paints (`container`, `level-2`, ...); the group emits a `var(--ai-color-surface-...)` reference, never
 * a literal. Which color that is, is the theme's business (the root sheet writes every surface token; a region
 * or a container's level rebinds the text drawn on it), so a slice cannot drift from the surface model, and a
 * reference to a token nobody owns is a closed-term violation the law test finds.
 */
export const SURFACE_ROLES = ['none', 'surface', 'container', 'level-0', 'level-1', 'level-2', 'level-3'] as const;
export type SurfaceRole = (typeof SURFACE_ROLES)[number];

/** The token a role reads. The root sheet always defines it, so the reference carries no literal fallback. */
const ROLE_TOKEN: Record<Exclude<SurfaceRole, 'none'>, string> = {
  surface: '--ai-color-surface',
  container: '--ai-color-surface-container',
  'level-0': '--ai-color-surface-0',
  'level-1': '--ai-color-surface-1',
  'level-2': '--ai-color-surface-2',
  'level-3': '--ai-color-surface-3',
};

/** A role as a CSS fill: total over the roles. */
export function surfaceFill(role: SurfaceRole): Css<'color'> {
  if (role === 'none') return css.color('transparent');
  return css.color(`var(${ROLE_TOKEN[role]})`);
}

/** The theme tokens the roles read: what a closed-term check must find an owner for. */
export const surfaceRoleTokens = (): string[] => Object.values(ROLE_TOKEN);

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * A group whose value is one choice of a few named `options`, each of which is a surface role, rendered to one
 * fill variable. The options keep the slice's own vocabulary (`paint: 'tone'`); the roles are the closed set they
 * map into (a role outside `SURFACE_ROLES` is a type error).
 */
export function roleFillGroup<const V extends string, const F extends string, const O extends Readonly<Record<string, SurfaceRole>>>(opts: {
  var: V;
  /** The name of the value's one field. */
  field: F;
  options: O;
  defaultOption: keyof O & string;
}): Group<{ [P in F]: keyof O & string }, V, false, { [P in V]: Css<'color'> }> {
  type G = { [P in F]: keyof O & string };
  type R = { [P in V]: Css<'color'> };
  const names = Object.keys(opts.options) as [string, ...string[]];
  const pick = (input: unknown): string => {
    const v = isRecord(input) ? input[opts.field] : undefined;
    return typeof v === 'string' && Object.prototype.hasOwnProperty.call(opts.options, v) ? v : opts.defaultOption;
  };
  return defineGroup<G, V, R>({
    vars: [opts.var],
    kinds: { [opts.var]: 'color' } as { [P in V]: 'color' },
    control: { type: 'choice', field: opts.field, options: names },
    defaultValue: { [opts.field]: opts.defaultOption } as G,
    emit: (value) => ({ [opts.var]: surfaceFill(opts.options[pick(value)]) }) as R,
    normalize: (input) => ({ [opts.field]: pick(input) }) as G,
    schema: (z: Zod) => z.strictObject({ [opts.field]: z.enum(names) }) as unknown as z.ZodType<G>,
  });
}
