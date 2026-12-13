/**
 * Phantom kinds on CSS values (spike #1307). Kept in its own module so both the scale tokens (`scale.ts`)
 * and the grouped-slice core (`groupedSlice.ts`) can import it without a cycle. Pure types plus one
 * identity-cast table: no module-scope side effects beyond the object literal.
 */

/** What a CSS variable holds. */
export type VarKind = 'length' | 'color' | 'border' | 'shadow' | 'number' | 'other';
/** A CSS value tagged with its kind (a phantom: it costs nothing at runtime, `__kind` never exists). */
export type Css<K extends VarKind> = string & { readonly __kind: K };
/** The only places a plain string becomes a kinded value: one call at the point the value is built. */
export const css = {
  length: (s: string) => s as Css<'length'>,
  color: (s: string) => s as Css<'color'>,
  border: (s: string) => s as Css<'border'>,
  shadow: (s: string) => s as Css<'shadow'>,
  number: (s: string) => s as Css<'number'>,
  other: (s: string) => s as Css<'other'>,
};
