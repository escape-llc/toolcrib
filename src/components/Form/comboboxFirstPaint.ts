// Combobox's first-paint rule (#1303), rendered by ThemeProvider: the chip
// remove button's invisible ring box. The transition and the focus colour stay
// in Combobox.tsx, which says why the ring is `currentColor`.
import { resolveSize } from '../../theme/scale';

export const COMBOBOX_FIRST_PAINT_CSS = `
    .ai-combobox-chip-remove {
      outline: ${/* @__PURE__ */ resolveSize('thickness', 'md')} solid transparent;
      outline-offset: ${/* @__PURE__ */ resolveSize('thickness', 'md')};
    }
`;
