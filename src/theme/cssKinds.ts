/**
 * Phantom kinds on CSS values. Kept in its own module so both the scale tokens (`scale.ts`)
 * and the grouped-slice core (`groupedSlice.ts`) can import it without a cycle. Pure types plus one
 * identity-cast table and one combinator: no module-scope side effects beyond the object literal.
 */

/**
 * What a CSS variable holds. `alpha` is an opacity in 0..1 and `ratio` any other unitless factor (a scale
 * multiplier): both are bare numbers in CSS, but they are different things, so neither can stand in for the other
 * or for a color or a length.
 */
export type VarKind = 'length' | 'color' | 'border' | 'shadow' | 'alpha' | 'ratio' | 'time' | 'easing' | 'other';
/** A CSS value tagged with its kind (a phantom: it costs nothing at runtime, `__kind` never exists). */
export type Css<K extends VarKind> = string & { readonly __kind: K };
/**
 * The only places a plain string becomes a kinded value: one call at the point the value is built.
 * @barrelExport
 */
export const css = {
  length: (s: string) => s as Css<'length'>,
  color: (s: string) => s as Css<'color'>,
  border: (s: string) => s as Css<'border'>,
  shadow: (s: string) => s as Css<'shadow'>,
  alpha: (s: string) => s as Css<'alpha'>,
  ratio: (s: string) => s as Css<'ratio'>,
  /** `<n>ms`, `<n>s`, or a `var()`/`calc()` of these. */
  time: (s: string) => s as Css<'time'>,
  /** `linear` or a `cubic-bezier()` whose x1 and x2 lie in [0, 1]. */
  easing: (s: string) => s as Css<'easing'>,
  other: (s: string) => s as Css<'other'>,
};

/**
 * The one way an alpha becomes part of a color: `c` at opacity `a` (a color-mix of `c` with transparent).
 * Neither kind can be used where the other is expected, so an alpha is never emitted as a color, and a color
 * never as an alpha.
 */
export function withAlpha(c: Css<'color'>, a: Css<'alpha'>): Css<'color'> {
  return css.color(`color-mix(in srgb, ${c} calc(${a} * 100%), transparent)`);
}
