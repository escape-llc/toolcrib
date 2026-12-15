'use client';
import React, { type ReactNode } from 'react';
import { INSET_ROW_ATTR, INSET_ROW_VALUE } from '../../theme/insetPart';
import { resolveMargin, type MarginMode } from '../../theme/margin';
import { resolvePadding, type PaddingMode } from '../../theme/padding';
import { type StyleFreeAttributes } from '../../theme/safeProps';
import { ResetLayoutDomain } from '../shared/ResetPositionDomains';

/**
 * Props for the `<Grid>` responsive multi-column layout container.
 *
 * Supports fixed column count or CSS auto-fit/auto-fill for responsive grids.
 */
export interface GridProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
  /**
   * Number of columns, or `'auto-fit'` / `'auto-fill'` for responsive behaviour.
   * When using auto modes, `minColWidth` controls the minimum column width.
   * @default 2
   */
  columns?: number | 'auto-fit' | 'auto-fill';
  /** Minimum column width for auto-fit/auto-fill modes. @default '16rem' */
  minColWidth?: string;
  /** Gap between grid cells. @default 'gap' */
  gap?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'gap';
  /** Override margin/gap using the theme margin token scale. */
  marginMode?: MarginMode;
  /** Override padding using the theme padding token scale. */
  paddingMode?: PaddingMode;
  /**
   * A row of containers directly inside a `Card.Content` or `AppShell.Sidebar` (surface mode): its direct child containers
   * (Cards, DataTables) span the part's full width like a container that is the part's own child. Sets the gap to 0.
   * A wrapper element between the row and a container loses the effect.
   * @default false
   */
  absorb?: boolean;
}

/**
 * Grid Layout Idiom: Multi-column responsive grid container consuming Theme Margin/Gap tokens.
 * @manifest CSS Grid responsive multi-column layout
 * @manifestCategory Layout Primitives
 */
export const Grid: React.FC<GridProps> = ({
  children,
  columns = 2,
  minColWidth = '16rem',
  gap = 'gap',
  marginMode,
  paddingMode,
  absorb = false,
  ...props
}) => {
  let gridTemplateColumns: string;

  if (typeof columns === 'number') {
    gridTemplateColumns = `repeat(${columns}, 1fr)`;
  } else {
    gridTemplateColumns = `repeat(${columns}, minmax(${minColWidth}, 1fr))`;
  }

  return (
    <div
      {...props}
      {...(absorb ? { [INSET_ROW_ATTR]: INSET_ROW_VALUE } : {})}
      style={{
        display: 'grid',
        gridTemplateColumns,
        gap: absorb ? 0 : resolveMargin(marginMode, gap),
        width: '100%',
        boxSizing: 'border-box',
        padding: paddingMode ? resolvePadding(paddingMode, 'md') : undefined,
      }}
    >
      {/* Resets the ambient Splitter layout domain (see
          LayoutDomainContext.tsx) for everything inside this Grid's cells.
          useCornerSquaring reaches through Context to any depth, which is
          correct for a single logical block of content (e.g. a lone Card
          wrapped in a VStack for spacing) but wrong the moment a Grid
          introduces multiple independent siblings side by side — there is
          no single cell that can correctly claim to be "the edge-touching
          content of the enclosing Splitter panel," so a Card with
          layout="auto" nested in any cell here must not inherit
          corner-squaring meant for the panel's own boundary. Reported
          directly: a `layout="auto"` demo Card two Grid levels deep picked
          up squared bottom corners intended for a completely unrelated
          outer Splitter many components away. */}
      <ResetLayoutDomain>
        {children}
      </ResetLayoutDomain>
    </div>
  );
};
