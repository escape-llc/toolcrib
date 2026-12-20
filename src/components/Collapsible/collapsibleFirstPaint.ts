// Collapsible's first-paint rules (#1303), rendered by ThemeProvider: the
// clipped panel and the default-open panel. Close and transition rules stay in
// Collapsible.tsx.
export const COLLAPSIBLE_FIRST_PAINT_CSS = `
    @keyframes ai-collapsible-slide-down {
      from { height: 0; opacity: 0; }
      to { height: var(--collapsible-panel-height); opacity: 1; }
    }
    .ai-collapsible-content {
      overflow: hidden;
    }
    .ai-collapsible-content[data-open] {
      animation: ai-collapsible-slide-down var(--ai-duration-normal) var(--ai-easing-emphasized);
    }
`;
