import React, { type ReactNode } from 'react';
import { type PaddingMode, resolvePadding } from '../../theme/padding';
import { type MarginMode, resolveMargin } from '../../theme/margin';
import { type CornerRadiusMode, resolveRadius } from '../../theme/radius';
import { type StyleFreeAttributes } from '../../theme/safeProps';
import { cornerRadius } from '../../theme/ruleReads';
import { INSET_ROW_ATTR, INSET_ROW_VALUE } from '../../theme/insetPart';

/**
 * Props shared by `<VStack>` and `<HStack>` layout containers.
 *
 * These are the primary layout primitives. Use `<VStack>` for vertical stacking
 * and `<HStack>` for horizontal row layout.
 */
export interface StackProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
  /**
   * Gap between children. Named tokens map to theme spacing scale.
   * `'gap'` uses the global `--ai-margin-gap` variable.
   * @default 'gap'
   */
  gap?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'gap';
  /** Cross-axis alignment. @default 'stretch' (VStack) or 'center' (HStack) */
  align?: 'start' | 'center' | 'end' | 'stretch';
  /** Main-axis distribution. @default 'start' */
  justify?: 'start' | 'center' | 'end' | 'between' | 'around';
  /** Override padding using the theme padding token scale. */
  paddingMode?: PaddingMode;
  /** Override margin using the theme margin token scale (affects gap sizing). */
  marginMode?: MarginMode;
  /** Override corner radius using the theme radius token scale. */
  cornerRadiusMode?: CornerRadiusMode;
  /** Allow children to wrap onto multiple lines instead of overflowing/shrinking. @default false */
  wrap?: boolean;
}

/**
 * Props of `<HStack>`: the stack props of `StackProps` and the row marker. Written out in full (not `extends`) because the
 * manifest generator reads an interface's own members only.
 */
export interface HStackProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
  /**
   * Gap between children. Named tokens map to theme spacing scale.
   * `'gap'` uses the global `--ai-margin-gap` variable.
   * @default 'gap'
   */
  gap?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'gap';
  /** Cross-axis alignment. @default 'center' */
  align?: 'start' | 'center' | 'end' | 'stretch';
  /** Main-axis distribution. @default 'start' */
  justify?: 'start' | 'center' | 'end' | 'between' | 'around';
  /** Override padding using the theme padding token scale. */
  paddingMode?: PaddingMode;
  /** Override margin using the theme margin token scale (affects gap sizing). */
  marginMode?: MarginMode;
  /** Override corner radius using the theme radius token scale. */
  cornerRadiusMode?: CornerRadiusMode;
  /** Allow children to wrap onto multiple lines instead of overflowing/shrinking. @default false */
  wrap?: boolean;
  /**
   * A row of containers directly inside a `Card.Content` or `AppShell.Sidebar` (surface mode): its direct child containers
   * (Cards, DataTables) span the part's full width like a container that is the part's own child. Sets the gap to 0; give
   * the Cards `layout="auto"` so they fill the row. A wrapper element between the row and a container loses the effect.
   * @default false
   */
  absorb?: boolean;
}

const alignMap = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  stretch: 'stretch',
};

const justifyMap = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  between: 'space-between',
  around: 'space-around',
};

/**
 * VStack Layout Idiom: Vertical stack container automatically applying Theme Margin/Gap tokens.
 * @manifest Vertical flex column layout primitive
 * @manifestCategory Layout Primitives
 */
export const VStack: React.FC<StackProps> = ({
  children,
  gap = 'gap',
  align = 'stretch',
  justify = 'start',
  paddingMode,
  marginMode,
  cornerRadiusMode,
  wrap = false,
  ...props
}) => {
  return (
    <div
      {...props}
      style={{
        display: 'flex',
        flexDirection: 'column',
        flexWrap: wrap ? 'wrap' : undefined,
        gap: resolveMargin(marginMode, gap),
        alignItems: alignMap[align],
        justifyContent: justifyMap[justify],
        width: '100%',
        boxSizing: 'border-box',
        padding: paddingMode ? resolvePadding(paddingMode, 'md') : undefined,
        ...(cornerRadiusMode ? cornerRadius(resolveRadius(cornerRadiusMode)) : {}),
      }}
    >
      {children}
    </div>
  );
};

/**
 * HStack Layout Idiom: Horizontal stack container automatically applying Theme Margin/Gap tokens.
 * @manifest Horizontal flex row layout primitive
 * @manifestCategory Layout Primitives
 */
export const HStack: React.FC<HStackProps> = ({
  children,
  gap = 'gap',
  align = 'center',
  justify = 'start',
  paddingMode,
  marginMode,
  cornerRadiusMode,
  wrap = false,
  absorb = false,
  ...props
}) => {
  return (
    <div
      {...props}
      {...(absorb ? { [INSET_ROW_ATTR]: INSET_ROW_VALUE } : {})}
      style={{
        display: 'flex',
        flexDirection: 'row',
        flexWrap: wrap ? 'wrap' : undefined,
        gap: absorb ? 0 : resolveMargin(marginMode, gap),
        alignItems: alignMap[align],
        justifyContent: justifyMap[justify],
        boxSizing: 'border-box',
        padding: paddingMode ? resolvePadding(paddingMode, 'md') : undefined,
        ...(cornerRadiusMode ? cornerRadius(resolveRadius(cornerRadiusMode)) : {}),
      }}
    >
      {children}
    </div>
  );
};
