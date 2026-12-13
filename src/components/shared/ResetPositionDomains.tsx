'use client';

import React, { type ReactNode } from 'react';
import { LayoutDomainContext } from '../Splitter/LayoutDomainContext';
import { UIGroupContext } from '../UIGroup/UIGroupContext';

/**
 * Drops both position domains (Splitter layout, `<UIGroup>` membership) for
 * `children`: they say where something sits, so they stop where content is no
 * longer in that position. Every overlay wraps its portal in this (the trigger
 * stays outside, and keeps them), and `<Card>` wraps what it holds. Meaning
 * domains (subtheme, surface mode, contrast) are untouched. A component that
 * renders through a portal must use it too.
 */
export const ResetPositionDomains: React.FC<{ children: ReactNode }> = ({ children }) => (
  <LayoutDomainContext.Provider value={null}>
    <UIGroupContext.Provider value={undefined}>{children}</UIGroupContext.Provider>
  </LayoutDomainContext.Provider>
);
