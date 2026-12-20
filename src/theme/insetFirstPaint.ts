// The gate of the inset (#1308): a container that is a direct child of a part (Card content, the sidebar) spans the
// part's full width, while the part's other children keep one inset in. ThemeProvider renders this with the
// first-paint sheet, so the server HTML already has it and nothing moves when React takes over.
//
// A sheet rule cannot beat an inline declaration, so the rules set variables that the part's inline style reads
// (theme/insetPart.ts): `--ai-surface-pad-inline` zeroes the inline padding, `--ai-surface-pad-end` the bottom padding,
// `--ai-surface-gain` is added back to the sidebar's width. `--ai-surface-inset` is what the part publishes.
//
// A part is gated only when a container (`data-ai-domain` of a surface level) or a marked row (`absorb` on a Grid or
// HStack) is its DIRECT child: the `:has(> ...)` child match, never a descendant one. A wrapped container, a part in
// border mode (no marker) and a `paddingMode` part (no marker) are not gated. Measured in Chromium and WebKit.
const PART = '[data-ai-inset="part"]';
const CONTAINER = '[data-ai-domain^="surface-"]';
const ROW = '[data-ai-row]';
const GATED = `${PART}:has(> ${CONTAINER}, > ${ROW})`;

export const INSET_FIRST_PAINT_CSS = `
    ${GATED} {
      --ai-surface-pad-inline: 0px;
      --ai-surface-gain: var(--ai-surface-inset);
    }
    ${PART}:has(> ${CONTAINER}:last-child, > ${ROW}:last-child) {
      --ai-surface-pad-end: 0px;
    }
    ${GATED} > :not(${CONTAINER}):not(${ROW}) {
      margin-inline: var(--ai-surface-inset);
      max-width: calc(100% - 2 * var(--ai-surface-inset));
    }
    ${GATED} > ${CONTAINER},
    ${GATED} > ${ROW} > ${CONTAINER} {
      --ai-corner-tl: 0px;
      --ai-corner-tr: 0px;
      --ai-corner-br: 0px;
      --ai-corner-bl: 0px;
    }
`;
