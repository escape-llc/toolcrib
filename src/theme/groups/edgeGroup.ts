import type { z } from 'zod';
import type { Zod } from '../patchAlgebra';
import { defineKindedGroup, type Group, type KindedVars } from '../groupedSlice';
import { css } from '../cssKinds';
import { fieldStep, sizeTokens, SIZE5_STEPS, type Size5, type SizeHairline } from '../scale';

/**
 * A line on one edge, a sum: no line carries no width, a solid line carries one. `width` is a
 * Size5 step or the `hairline`; a zero-width line is `{ line: 'none' }`, never a width, so the same look has one
 * representation. The line's color is the theme's border color and is not a field (colors derive from paint).
 */
export type EdgeWidth = Size5 | SizeHairline;
export type Edge = { line: 'none' } | { line: 'solid'; width: EdgeWidth };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const WIDTHS: [EdgeWidth, ...EdgeWidth[]] = ['xs', 'sm', 'md', 'lg', 'xl', 'hairline'];

/** `Edge` to one border variable. The owning slice names the variable and the default. */
export function edgeGroup<const V extends string>(opts: { var: V; defaultValue: Edge }): Group<Edge, V, false, KindedVars<{ [P in V]: 'border' }>> {
  const width = (v: unknown): EdgeWidth => fieldStep(v, SIZE5_STEPS, 'hairline', { hairline: true }) as EdgeWidth;
  const group = defineKindedGroup({
    vars: { [opts.var]: 'border' } as { [P in V]: 'border' },
    control: { type: 'edge', widths: WIDTHS },
    defaultValue: opts.defaultValue,
    emit: (e: Edge) => {
      const border = e.line === 'none' ? css.border('none') : css.border(`${sizeTokens('thickness', width(e.width), [1])} solid var(--ai-color-border)`);
      return { [opts.var]: border } as { [P in V]: ReturnType<typeof css.border> };
    },
    normalize: (input): Edge => {
      if (!isRecord(input)) return opts.defaultValue;
      if (input.line === 'none') return { line: 'none' };
      if (input.line === 'solid') return { line: 'solid', width: width(input.width) };
      return opts.defaultValue;
    },
    schema: (z: Zod) =>
      z.discriminatedUnion('line', [
        z.strictObject({ line: z.literal('none') }),
        z.strictObject({ line: z.literal('solid'), width: z.enum(WIDTHS) }),
      ]) as unknown as z.ZodType<Edge>,
  });
  return group;
}
