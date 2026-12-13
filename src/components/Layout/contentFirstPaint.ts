// Content.Grow's first-paint rule (#1303), rendered by ThemeProvider.
//
// Same fix as TabStrip.Panel's (see TabStrip.tsx): this box scrolls its
// overflow, but its direct children default to flex-shrink:1, so
// taller-than-available content gets crushed to fit instead of overflowing
// into the scroll (issue #690). A child that sets its own inline `flex` (Card
// layout="auto", TabStrip.Panel) still wins over this stylesheet rule, so
// fill-the-region children keep working.
export const CONTENT_GROW_FIRST_PAINT_CSS = `.ai-content-grow > * { flex-shrink: 0; }`;
