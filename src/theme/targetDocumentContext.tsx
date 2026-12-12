'use client';

import { createContext, useContext } from 'react';

/** @barrelExport */
export const TargetDocumentContext = /* @__PURE__ */ createContext<Document | undefined>(undefined);

/**
 * Reads the `Document` this component's sheet (`styleWriter.tsx`) belongs
 * in. Set by the nearest ancestor `<ThemeProvider targetDocument>`;
 * `undefined` (the default, outside any provider or when that prop is
 * omitted) means the rendering document.
 *
 * Context-based for the same reason `StyleDomainContext` is (see that
 * file's own comment): `Modal`/`Popup`/`Drawer`/`DropdownMenu`/
 * `ContextMenu` all render their real content through a portal, so
 * nothing about a component's position in the *DOM* tree reliably says
 * which `Document` it's actually in — only React Context, which follows
 * the *component* tree regardless of where a portal's output lands, does.
 * Without this, a component rendered inside an iframe-portaled
 * `<ThemeProvider targetDocument={iframeDoc}>` would still put its
 * sheet in the outer page — the provider's own sheets would reach the
 * iframe, but the component's rules never would, silently.
 */
export function useTargetDocument(): Document | undefined {
  return useContext(TargetDocumentContext);
}
