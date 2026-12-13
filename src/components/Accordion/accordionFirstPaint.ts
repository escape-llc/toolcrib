// Accordion's first-paint rules (#1303), rendered by ThemeProvider: the clipped
// panel, the default-open panel and its chevron. Close, hover and transition
// rules stay in Accordion.tsx. Base UI marks an open panel `data-open` and its
// trigger `data-panel-open`.
export const ACCORDION_FIRST_PAINT_CSS = `
    @keyframes ai-accordion-slide-down {
      from { height: 0; opacity: 0; transform: translateY(-0.25rem); }
      to { height: var(--accordion-panel-height); opacity: 1; transform: translateY(0); }
    }
    .ai-accordion-content {
      overflow: hidden;
    }
    .ai-accordion-content[data-open] {
      animation: var(--ai-accordion-animation, ai-accordion-slide-down var(--ai-duration-normal) var(--ai-easing-emphasized));
    }
    .ai-accordion-chevron {
      display: inline-block;
    }
    .ai-accordion-trigger[data-panel-open] .ai-accordion-chevron {
      transform: rotate(180deg);
      color: var(--ai-color-primary, #3b82f6);
    }
`;
