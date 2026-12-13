import { z } from 'zod';
import { defineGroup, type Group } from '../groupedSlice';
import { css, type Css } from '../cssKinds';

/**
 * Surface-dependent fills as a finite set of ROLES, not a color (spike #1307). A fill in a slice says which
 * surface it paints (`container`, `level-2`, ...); the group emits a `var(--ai-color-surface-...)` reference, never
 * a literal. Which color that is, is the theme's business (the root sheet writes every surface token; a region
 * or a container's level rebinds the text drawn on it), so a slice cannot drift from the surface model, and a
 * reference to a token nobody owns is a closed-term violation the law test finds.
 */
export const SURFACE_ROLES = ['none', 'surface', 'container', 'level-0', 'level-1', 'level-2', 'level-3'] as const;
export type SurfaceRole = (typeof SURFACE_ROLES)[number];

/** The token a role reads, and the fallback a render with no theme provider keeps (none for the levels). */
const ROLE_TOKEN: Record<Exclude<SurfaceRole, 'none'>, readonly [token: string, fallback?: string]> = {
  surface: ['--ai-color-surface', '#ffffff'],
  container: ['--ai-color-surface-container', '#f9fafb'],
  'level-0': ['--ai-color-surface-0'],
  'level-1': ['--ai-color-surface-1'],
  'level-2': ['--ai-color-surface-2'],
  'level-3': ['--ai-color-surface-3'],
};

/** A role as a CSS fill: total over the roles. */
export function surfaceFill(role: SurfaceRole): Css<'color'> {
  if (role === 'none') return css.color('transparent');
  const [token, fallback] = ROLE_TOKEN[role];
  return css.color(fallback === undefined ? `var(${token})` : `var(${token}, ${fallback})`);
}

/** The theme tokens the roles read: what a closed-term check must find an owner for. */
export const surfaceRoleTokens = (): string[] => Object.values(ROLE_TOKEN).map(([token]) => token);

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
}): Group<{ [P in F]: keyof O & string }, V> {
  type G = { [P in F]: keyof O & string };
  const names = Object.keys(opts.options) as [string, ...string[]];
  const pick = (input: unknown): string => {
    const v = isRecord(input) ? input[opts.field] : undefined;
    return typeof v === 'string' && Object.prototype.hasOwnProperty.call(opts.options, v) ? v : opts.defaultOption;
  };
  return defineGroup<G, V>({
    vars: [opts.var],
    defaultValue: { [opts.field]: opts.defaultOption } as G,
    emit: (value) => ({ [opts.var]: surfaceFill(opts.options[pick(value)]) }) as unknown as Record<V, string | null>,
    normalize: (input) => ({ [opts.field]: pick(input) }) as G,
    schema: () => z.strictObject({ [opts.field]: z.enum(names) }) as unknown as z.ZodType<G>,
  });
}
