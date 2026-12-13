/**
 * Splitter's first-paint rules (#1303), rendered by ThemeProvider.
 *
 * Automatic corner-squaring for the two panels a Splitter renders,
 * expressed as attribute-selector CSS rather than the JS-computed inline
 * style `useCornerSquaring` (`LayoutDomainContext.tsx`) returns for
 * components that call it. Both exist because they cover different cases:
 * `useCornerSquaring` only reaches a component that explicitly calls the
 * hook (`Card`, `Content`, and — one level deep only — a plain DOM element
 * child of `Splitter.Panel` via its own `cloneElement` forwarding). It
 * does NOT reach a plain child passed directly to `<Splitter>` without
 * `<Splitter.Panel>` at all, or a non-toolcrib component child (opted out of
 * deliberately, see `Splitter.Panel`'s own comment) — this CSS covers those,
 * keyed off the `data-ai-layout-orientation`/`data-ai-layout-slot`
 * attributes the Splitter renders.
 *
 * Child selectors only, at most two levels: a descendant selector would reach
 * past a nested Splitter and override the nearer layout domain.
 *
 * The repeated `[data-ai-layout-slot]` is deliberate: a UIGroup ending a pane
 * has its last control matched by both this and the group's own corner rule,
 * and the pane's squaring wins by specificity, not by sheet order.
 */
export const SPLITTER_FIRST_PAINT_CSS = `
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="first"][data-ai-layout-slot] > :last-child,
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="first"][data-ai-layout-slot] > :last-child > :last-child {
      border-bottom-left-radius: 0px !important;
      border-bottom-right-radius: 0px !important;
    }
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="second"][data-ai-layout-slot] > :first-child,
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="second"][data-ai-layout-slot] > :first-child > :first-child {
      border-top-left-radius: 0px !important;
      border-top-right-radius: 0px !important;
    }
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="first"][data-ai-layout-slot] > :last-child,
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="first"][data-ai-layout-slot] > :last-child > :last-child {
      border-top-right-radius: 0px !important;
      border-bottom-right-radius: 0px !important;
    }
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="second"][data-ai-layout-slot] > :first-child,
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="second"][data-ai-layout-slot] > :first-child > :first-child {
      border-top-left-radius: 0px !important;
      border-bottom-left-radius: 0px !important;
    }
`;
