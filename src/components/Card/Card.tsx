'use client';

import React, { createContext, useContext, type ReactNode } from 'react';
import { OfferInset, useSurfaceContainer } from '../../theme/SurfaceContext';
import { type Painted, cardFooterPaint, paintedAttrs, paintedBackground, paintedDropsEdge } from '../../theme/surfaceDomain';
import { insetPartAttrs, insetPartPadding } from '../../theme/insetPart';
import { type PaddingMode, resolveLgPaddingSides, resolvePadding } from '../../theme/padding';
import type { Level } from '../../theme/contrastDomainName';
import { useCornerSquaring, useLayoutDomain } from '../Splitter/LayoutDomainContext';
import { useUIGroupSquareCorners } from '../UIGroup/UIGroupContext';
import { ResetPositionDomains } from '../shared/ResetPositionDomains';
import { type StyleFreeAttributes } from '../../theme/safeProps';
import { readCorners } from '../../theme/ruleReads';
import { InstanceOverrideScope, useInstanceScopedOverrides } from '../../theme/instanceScope';
import { resolveSubtheme, type SubthemeName } from '../../theme/subtheme';
import { cardGrouped, type CardSlicePatch } from './CardSlice';

/**
 * Controls which corners of a Card are squared off (border-radius: 0).
 * - `'auto'` — Automatically determined by layout domain context (e.g. inside a Splitter).
 * - `'top'` / `'bottom'` / `'left'` / `'right'` — Square the two corners on that edge.
 * - `'all'` — Square all four corners.
 * - `'none'` — No squaring (use theme radius). This is the default.
 * - `string[]` — Fine-grained array, e.g. `['top-left', 'bottom-right']`.
 */
export type SquareCornerOption =
  | 'auto'
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'all'
  | 'none'
  | ('top-left' | 'top-right' | 'bottom-left' | 'bottom-right')[];

export function resolveSquareCorners(squareCorners?: SquareCornerOption): React.CSSProperties {
  if (!squareCorners || squareCorners === 'none' || squareCorners === 'auto') return {};
  if (squareCorners === 'all') {
    return {
      borderTopLeftRadius: 0,
      borderTopRightRadius: 0,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
    };
  }
  if (squareCorners === 'top') {
    return { borderTopLeftRadius: 0, borderTopRightRadius: 0 };
  }
  if (squareCorners === 'bottom') {
    return { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 };
  }
  if (squareCorners === 'left') {
    return { borderTopLeftRadius: 0, borderBottomLeftRadius: 0 };
  }
  if (squareCorners === 'right') {
    return { borderTopRightRadius: 0, borderBottomRightRadius: 0 };
  }
  if (Array.isArray(squareCorners)) {
    const res: React.CSSProperties = {};
    if (squareCorners.includes('top-left')) res.borderTopLeftRadius = 0;
    if (squareCorners.includes('top-right')) res.borderTopRightRadius = 0;
    if (squareCorners.includes('bottom-left')) res.borderBottomLeftRadius = 0;
    if (squareCorners.includes('bottom-right')) res.borderBottomRightRadius = 0;
    return res;
  }
  return {};
}

/**
 * Per-instance override for a `<Card>`'s theme-driven values — a sparse
 * patch applied as CSS variables on this Card's own root node (see
 * `theme/instanceScope.tsx`), so it never affects any other Card, not even a
 * Card nested inside this one (a nested Card re-emits the theme's value for
 * the groups this one overrides), and never shadows the global Theme Editor
 * state for fields it doesn't mention. Each group is a patch:
 * `{ spacing: shift(+1) }` is one step roomier than the theme (it stays
 * relative when the theme changes), and a constant replaces the group whole.
 * `subtheme` is resolved instance-first, falling back to the
 * nearest `<StyleDomainProvider>` if this Card doesn't set one itself.
 */
export interface CardOverrides extends CardSlicePatch {
  subtheme?: SubthemeName;
}

/**
 * Props for the root `<Card>` container.
 *
 * Slot sub-components: `Card.Header`, `Card.Content`, `Card.Footer`, `Card.Actions`.
 *
 * A Card takes the corner-squaring of its own position (Splitter panel,
 * `<UIGroup>`) and passes it to nothing inside.
 */
export interface CardProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
  /**
   * Layout mode. `'auto'` enables flex filling (height:100%, flex:1) and activates
   * automatic corner-squaring via layout domain context (e.g. inside a Splitter).
   * @default 'default'
   */
  layout?: 'default' | 'auto';
  /**
   * Override which corners are squared off. `'auto'` defers to layout domain context.
   * @default undefined (no squaring)
   */
  squareCorners?: SquareCornerOption;
  /** Per-instance theme overrides (padding, header style, subtheme). */
  overrides?: CardOverrides;
}

/** Props for the `<Card.Header>` slot. Renders with bottom border, bold text. */
export interface CardHeaderProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
  /** Overrides the default padding using the theme padding token scale. */
  paddingMode?: PaddingMode;
}

/** Props for the `<Card.Content>` slot. Main body area of the card. */
export interface CardContentProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
  /** Overrides the default padding using the theme padding token scale. */
  paddingMode?: PaddingMode;
  /**
   * `'auto'` enables flex column layout with overflow hidden and minHeight: 0,
   * useful for embedding scrollable or virtualized content.
   * @default 'default'
   */
  layout?: 'default' | 'auto';
}

/** Props for the `<Card.Footer>` slot. Renders with top border and container background. */
export interface CardFooterProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
  /** Overrides the default padding using the theme padding token scale. */
  paddingMode?: PaddingMode;
}

/** Props for the `<Card.Actions>` slot. Flex row aligned to the end, typically used inside Footer. */
export interface CardActionsProps extends StyleFreeAttributes<HTMLDivElement> {
  children: ReactNode;
}

/** The surface level the enclosing Card paints, or `null` when it paints none (border mode, a subtheme): lets the footer pick its own tone. */
const CardLevelContext = /* @__PURE__ */ createContext<Level | null>(null);

const CardRoot: React.FC<CardProps> = ({ children, layout = 'default', squareCorners, overrides, ...props }) => {
  const isAuto = layout === 'auto' || squareCorners === 'auto';
  const domainInfo = useLayoutDomain();
  const { style: domainCornerStyle } = useCornerSquaring(isAuto);
  const uiGroupSquareCorners = useUIGroupSquareCorners();
  const { vars, subtheme, groups: overriddenGroups } = useInstanceScopedOverrides(cardGrouped, overrides);
  // A subtheme-colored edge is kept (an explicit choice), so such a Card takes no level.
  const surface = useSurfaceContainer({ explicitBorder: subtheme !== undefined });
  // All four corner longhands on every render, never the borderRadius
  // shorthand plus a sparse set of longhands: squareCorners toggling would
  // add/remove keys under a fixed shorthand, which React warns about (#860,
  // same fix as Button's).
  const cornerOverrides: React.CSSProperties = {
    ...domainCornerStyle,
    ...resolveSquareCorners(squareCorners ?? uiGroupSquareCorners),
  };
  const radius = 'var(--ai-radius-lg)';
  const subthemeColors = subtheme ? resolveSubtheme(subtheme) : undefined;

  return (
    <div
      // Gated on genuinely being inside a live layout domain (domainInfo),
      // not just the local layout="auto" flag -- the injected global CSS
      // catch-all this attribute feeds (see Splitter.tsx's
      // injectCornerSquaringStyles) matches on raw DOM structure via a
      // descendant selector, so it doesn't know or care that Grid resets
      // LayoutDomainContext back to null for its own cells. Without this
      // gate, a layout="auto" Card used purely for unrelated flex-fill
      // sizing (no ambient Splitter at all, or one reset by an
      // intervening Grid) still matched the CSS selector and got squared
      // corners meant for a completely different Splitter's own edge.
      {...props}
      data-ai-layout-auto={isAuto && domainInfo ? 'true' : 'false'}
      {...surface.attrs}
      style={readCorners({
        background: surface.background ?? 'var(--ai-color-surface, #ffffff)',
        borderTopLeftRadius: cornerOverrides.borderTopLeftRadius ?? radius,
        borderTopRightRadius: cornerOverrides.borderTopRightRadius ?? radius,
        borderBottomLeftRadius: cornerOverrides.borderBottomLeftRadius ?? radius,
        borderBottomRightRadius: cornerOverrides.borderBottomRightRadius ?? radius,
        border: `${surface.dropEdge ? 'var(--ai-edge-width, thin)' : 'thin'} solid ${subthemeColors ? subthemeColors.border : 'var(--ai-color-border, #e5e7eb)'}`,
        boxShadow: 'var(--ai-shadow-sm)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        ...(isAuto ? {
          height: '100%',
          width: '100%',
          flex: '1 1 0px',
          minHeight: 0,
          boxSizing: 'border-box',
        } : {}),
        ...vars,
      })}
    >
      {/* The Card has taken its position's corners; what it holds is not in that position. */}
      <ResetPositionDomains>
        <InstanceOverrideScope sliceId={cardGrouped.id} groups={overriddenGroups}>
          <CardLevelContext.Provider value={surface.level}>{surface.wrap(children)}</CardLevelContext.Provider>
        </InstanceOverrideScope>
      </ResetPositionDomains>
    </div>
  );
};

const CardHeader: React.FC<CardHeaderProps> = ({ children, paddingMode, ...props }) => {
  return (
    <div
      {...props}
      style={{
        padding: paddingMode ? resolvePadding(paddingMode, 'lg') : 'var(--ai-card-header-padding)',
        background: 'var(--ai-card-header-bg, transparent)',
        borderBottom: 'var(--ai-card-header-border, thin solid var(--ai-color-border, #e5e7eb))',
        fontWeight: 'var(--ai-font-weight-bold, 700)',
        fontSize: '1.125rem',
        color: 'var(--ai-color-text, #111827)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      {children}
    </div>
  );
};

const CardContent: React.FC<CardContentProps> = ({ children, paddingMode, layout = 'default', ...props }) => {
  const isAuto = layout === 'auto';
  // A part (surface mode, theme padding): a container directly inside takes the part's inset, see insetFirstPaint.ts.
  const part = useContext(CardLevelContext) !== null && !paddingMode;
  const own = paddingMode ? resolveLgPaddingSides(paddingMode) : { block: 'var(--ai-card-padding-block)', inline: 'var(--ai-card-inset)' };
  return (
    <div
      {...props}
      {...insetPartAttrs(part)}
      style={{
        ...insetPartPadding(part, own),
        color: 'var(--ai-color-text, #111827)',
        fontSize: '0.875rem',
        lineHeight: 'var(--ai-line-height, 1.6)',
        flex: 1,
        ...(isAuto ? {
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          overflow: 'hidden',
        } : {}),
      }}
    >
      {part ? <OfferInset>{children}</OfferInset> : children}
    </div>
  );
};

const CardFooter: React.FC<CardFooterProps> = ({ children, paddingMode, ...props }) => {
  // In surface mode the footer paints the level below its Card's (capped at 3). Where that tone differs from the
  // body's its rule is dropped; at the cap the tones match, so the rule stays, at hairline.
  const painted: Painted = cardFooterPaint(useContext(CardLevelContext));
  return (
    <div
      {...props}
      {...paintedAttrs(painted)}
      style={{
        padding: resolvePadding(paddingMode, 'md'),
        borderTop: `${paintedDropsEdge(painted) ? 'var(--ai-edge-width, thin)' : 'thin'} solid var(--ai-color-border, #e5e7eb)`,
        background: paintedBackground(painted) ?? 'var(--ai-color-surface-container, #f9fafb)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        fontSize: '0.875rem',
      }}
    >
      {children}
    </div>
  );
};

const CardActions: React.FC<CardActionsProps> = ({ children, ...props }) => {
  return (
    <div
      {...props}
      style={{
        display: 'flex',
        gap: '0.5rem',
        alignItems: 'center',
        justifyContent: 'flex-end',
      }}
    >
      {children}
    </div>
  );
};

/**
 * @manifest Slot-based container with automatic layout domain corner squaring
 * @manifestConstraints For a long list/grid of many Cards (default, non-`auto` layout — content-sized, not flex-fill), wrap each Card in `<DeferredContent estimatedHeight={...}>` to defer off-screen ones
 * @manifestCategory Containers
 */
export const Card: React.FC<CardProps> & {
  Header: React.FC<CardHeaderProps>;
  Content: React.FC<CardContentProps>;
  Footer: React.FC<CardFooterProps>;
  Actions: React.FC<CardActionsProps>;
} = /* @__PURE__ */ Object.assign(CardRoot, {
  Header: /* @__PURE__ */ Object.assign(CardHeader, { displayName: 'Card.Header' }),
  Content: /* @__PURE__ */ Object.assign(CardContent, { displayName: 'Card.Content' }),
  Footer: /* @__PURE__ */ Object.assign(CardFooter, { displayName: 'Card.Footer' }),
  Actions: /* @__PURE__ */ Object.assign(CardActions, { displayName: 'Card.Actions' }),
  displayName: 'Card',
});
