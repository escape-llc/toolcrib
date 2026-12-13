'use client';

import React, { createContext, useContext, type ReactNode } from 'react';
import { type SubthemeName } from './subtheme';
import { subthemeDomain } from './subthemeDomain';

/** @barrelExport */
export interface StyleDomainInfo {
  /** Semantic status a whole subtree should adopt, e.g. an entire form section in an error state. */
  subtheme?: SubthemeName;
}

export const StyleDomainContext = /* @__PURE__ */ createContext<StyleDomainInfo | null>(null);

export interface StyleDomainProviderProps extends StyleDomainInfo {
  children: ReactNode;
}

/**
 * Establishes a semantic-visual "style domain" for a subtree — the
 * non-containment counterpart to `LayoutDomainProvider`
 * (`components/Splitter/LayoutDomainContext.tsx`). A descendant component
 * that has migrated to the `overrides` mechanism resolves its subtheme as
 * `overrides.subtheme ?? useStyleDomain()?.subtheme` (instance beats
 * domain beats nothing).
 *
 * Deliberately Context-based, not CSS-variable inheritance: Modal, Popup,
 * and Drawer all render their content through a portal to
 * `document.body`, and CSS custom properties only cascade through the
 * real DOM tree, not the React tree — a value set via inline style on an
 * ancestor in JSX would never reach portaled descendants. React Context
 * follows the component tree regardless of portals, so it's the only
 * mechanism that works uniformly for every component, portaled or not.
 *
 * Domains nest: a provider whose `subtheme` is omitted or `undefined` keeps
 * the outer one; a defined `subtheme` replaces it. There is no way to clear an
 * outer subtheme.
 */
export const StyleDomainProvider: React.FC<StyleDomainProviderProps> = ({ children, subtheme }) => {
  const outer = useContext(StyleDomainContext);
  return (
    <StyleDomainContext.Provider value={{ subtheme: subthemeDomain.act(outer?.subtheme, subtheme) }}>{children}</StyleDomainContext.Provider>
  );
};

/**
 * useStyleDomain Hook
 * Reads the nearest ancestor style domain, if any. Returns `null` outside
 * any `<StyleDomainProvider>`.
 */
export function useStyleDomain(): StyleDomainInfo | null {
  return useContext(StyleDomainContext);
}
