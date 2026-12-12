// ScrollArea's first-paint rule (#1303), rendered by ThemeProvider: a scrollbar
// that only shows on hover or while scrolling is hidden from the start, on Base
// UI's scrollbar attributes (#702). The fade is ScrollArea.tsx's own.
export const SCROLLAREA_SCROLLBAR_CLASS = 'ai-scrollarea-scrollbar';

export const SCROLLAREA_FIRST_PAINT_CSS = `
.${SCROLLAREA_SCROLLBAR_CLASS}[data-ai-visibility="hover"]:not([data-hovering]):not([data-scrolling]),
.${SCROLLAREA_SCROLLBAR_CLASS}[data-ai-visibility="scroll"]:not([data-scrolling]) { opacity: 0; }
`;
