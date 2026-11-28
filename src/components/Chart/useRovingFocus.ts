'use client';

import React, { useCallback, useRef, useState } from 'react';

/**
 * Roving tabindex for a chart's marks: one Tab stop per chart, arrow keys
 * move focus between marks, Home/End jump to the first/last. The focused
 * mark's own `onFocus` (tooltip) and `aria-label` (value) do the announcing,
 * so this hook only owns which mark is the tab stop and where keys go.
 *
 * `columns` makes the layout two-dimensional (row-major): Left/Right step
 * across a row, Up/Down step by `columns`. Without it, Left/Right and
 * Up/Down all step by one, so any 1-D chart works with either axis.
 */
export function useRovingFocus(count: number, columns?: number) {
  const [active, setActive] = useState(0);
  const itemRefs = useRef<(SVGElement | null)[]>([]);
  const current = count > 0 ? Math.min(active, count - 1) : 0;

  const focusIndex = useCallback((index: number) => {
    setActive(index);
    itemRefs.current[index]?.focus();
  }, []);

  const getItemProps = (index: number) => ({
    ref: (el: SVGElement | null) => {
      itemRefs.current[index] = el;
    },
    tabIndex: index === current ? 0 : -1,
    onFocus: () => setActive(index),
    onKeyDown: (event: React.KeyboardEvent) => {
      const vertical = columns ?? 1;
      let next: number | undefined;
      switch (event.key) {
        case 'ArrowRight':
          // In a grid, Right stops at the row's last cell instead of wrapping.
          if (!columns || index % columns < columns - 1) next = index + 1;
          break;
        case 'ArrowLeft':
          if (!columns || index % columns > 0) next = index - 1;
          break;
        case 'ArrowDown':
          next = index + vertical;
          break;
        case 'ArrowUp':
          next = index - vertical;
          break;
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = count - 1;
          break;
        default:
          return;
      }
      event.preventDefault();
      if (next !== undefined && next >= 0 && next < count && next !== index) focusIndex(next);
    },
  });

  return { getItemProps };
}
