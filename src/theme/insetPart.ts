import type { CSSProperties } from 'react';

/**
 * A part is an element whose padding a container directly inside it may take over (Card content, the sidebar), so the
 * container's tone reaches the part's edges while the part's other children keep one inset in. The first-paint
 * sheet decides (`insetFirstPaint.ts`); the part only writes its marker, the inset it offers, and a padding whose
 * inline sides and bottom read the variables that sheet sets.
 */

/** The part marker the first-paint rules select. Written in surface mode only, never on a `paddingMode` part. */
export const INSET_PART_ATTR = 'data-ai-inset';
export const INSET_PART_VALUE = 'part';
/** The row marker an `absorb` Grid or HStack carries: its direct containers are absorbed like the part's own. */
export const INSET_ROW_ATTR = 'data-ai-row';
export const INSET_ROW_VALUE = 'absorb';

/** The marker attributes of a part (none when it is not one). */
export const insetPartAttrs = (part: boolean): Record<string, string> => (part ? { [INSET_PART_ATTR]: INSET_PART_VALUE } : {});

/**
 * The padding of a part as longhands (a `padding` shorthand could not read a variable for one side). When `part`, the
 * inline sides read `--ai-surface-pad-inline` and the bottom reads `--ai-surface-pad-end` (the gate sets them to 0),
 * each with the part's own value as the fallback; the part also publishes `--ai-surface-inset`, the inset a container
 * takes over. Not a part: the plain longhands, no variable.
 */
export function insetPartPadding(part: boolean, own: { block: string; inline: string }, inset: string = own.inline): CSSProperties {
  const style: Record<string, string> = {
    paddingBlock: part ? `${own.block} var(--ai-surface-pad-end, ${own.block})` : own.block,
    paddingInline: part ? `var(--ai-surface-pad-inline, ${own.inline})` : own.inline,
  };
  if (part) style['--ai-surface-inset'] = inset;
  return style as CSSProperties;
}
