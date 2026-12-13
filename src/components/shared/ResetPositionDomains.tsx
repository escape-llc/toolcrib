'use client';

import React, { type ReactNode } from 'react';
import { LayoutDomainContext, layoutDomain } from '../Splitter/LayoutDomainContext';
import { UIGroupContext } from '../UIGroup/UIGroupContext';
import type { SquareCornerOption } from '../Card/Card';
import { positionDomain, RESET_POSITION } from './positionDomain';

const uiGroupDomain = /* @__PURE__ */ positionDomain<SquareCornerOption>();

/**
 * Drops the Splitter layout position for `children` (what `<Grid>` does): the position fold's `reset`.
 */
export const ResetLayoutDomain: React.FC<{ children: ReactNode }> = ({ children }) => (
  <LayoutDomainContext.Provider value={layoutDomain.act(layoutDomain.root, RESET_POSITION)}>{children}</LayoutDomainContext.Provider>
);

/**
 * Drops both position domains (Splitter layout, `<UIGroup>` membership) for
 * `children`: they say where something sits, so they stop where content is no
 * longer in that position. `<Card>` and `<DataTable>` wrap what they hold in
 * this. Overlays do not: they use `<PortalBoundary>` (`theme/portalBoundary`),
 * whose `fresh` rule on both position domains is this reset. Both are the
 * position fold's `reset`.
 */
export const ResetPositionDomains: React.FC<{ children: ReactNode }> = ({ children }) => (
  <ResetLayoutDomain>
    <UIGroupContext.Provider value={uiGroupDomain.act(uiGroupDomain.root, RESET_POSITION) ?? undefined}>{children}</UIGroupContext.Provider>
  </ResetLayoutDomain>
);
