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
 *
 * Each rule sets the variables of its own two corners, which a toolkit inline
 * radius reads first (theme/ruleReads.ts), and declares those two radii from
 * them for a plain child with no inline radius.
 */
export const SPLITTER_FIRST_PAINT_CSS = `
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="first"][data-ai-layout-slot] > :last-child,
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="first"][data-ai-layout-slot] > :last-child > :last-child {
      --ai-corner-bl: 0px;
      --ai-corner-br: 0px;
      border-bottom-left-radius: var(--ai-corner-bl);
      border-bottom-right-radius: var(--ai-corner-br);
    }
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="second"][data-ai-layout-slot] > :first-child,
    [data-ai-layout-orientation="vertical"][data-ai-layout-slot="second"][data-ai-layout-slot] > :first-child > :first-child {
      --ai-corner-tl: 0px;
      --ai-corner-tr: 0px;
      border-top-left-radius: var(--ai-corner-tl);
      border-top-right-radius: var(--ai-corner-tr);
    }
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="first"][data-ai-layout-slot] > :last-child,
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="first"][data-ai-layout-slot] > :last-child > :last-child {
      --ai-corner-tr: 0px;
      --ai-corner-br: 0px;
      border-top-right-radius: var(--ai-corner-tr);
      border-bottom-right-radius: var(--ai-corner-br);
    }
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="second"][data-ai-layout-slot] > :first-child,
    [data-ai-layout-orientation="horizontal"][data-ai-layout-slot="second"][data-ai-layout-slot] > :first-child > :first-child {
      --ai-corner-tl: 0px;
      --ai-corner-bl: 0px;
      border-top-left-radius: var(--ai-corner-tl);
      border-bottom-left-radius: var(--ai-corner-bl);
    }
`;
