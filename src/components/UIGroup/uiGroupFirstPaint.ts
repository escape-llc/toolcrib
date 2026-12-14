// UIGroup's first-paint rules (#1303): ThemeProvider renders them, so a group
// is merged in server HTML. The hover/focus stacking rules stay in UIGroup.tsx.
//
// Corner-radius merging is CSS-first, not cloneElement-injected style:
// UIGroup's children are almost always toolcrib components (Button, Input,
// Select) whose own inline `style` attribute — computed internally,
// applied after any {...props} spread — would silently win over an
// injected style prop once those components stopped accepting one, exactly
// the failure mode found and fixed for Splitter.Panel. A sheet rule cannot
// beat an inline radius either, so each rule sets the corner variables that a
// toolkit inline radius reads first (theme/ruleReads.ts), and declares the
// radius from the same variable for a plain child with no inline radius.
export const UIGROUP_FIRST_PAINT_CSS = `
    .toolcrib-group > * {
      position: relative;
      align-self: stretch;
    }

    .toolcrib-group[data-ai-orientation="horizontal"] > * {
      --ai-corner-tl: 0px;
      --ai-corner-bl: 0px;
      --ai-corner-tr: 0px;
      --ai-corner-br: 0px;
      border-top-left-radius: var(--ai-corner-tl);
      border-bottom-left-radius: var(--ai-corner-bl);
      border-top-right-radius: var(--ai-corner-tr);
      border-bottom-right-radius: var(--ai-corner-br);
    }
    .toolcrib-group[data-ai-orientation="horizontal"] > *:first-child {
      --ai-corner-tl: var(--toolcrib-group-radius, 0.375rem);
      --ai-corner-bl: var(--toolcrib-group-radius, 0.375rem);
    }
    .toolcrib-group[data-ai-orientation="horizontal"] > *:last-child {
      --ai-corner-tr: var(--toolcrib-group-radius, 0.375rem);
      --ai-corner-br: var(--toolcrib-group-radius, 0.375rem);
    }
    .toolcrib-group[data-ai-orientation="horizontal"] > *:not(:first-child) {
      margin-left: var(--ai-uigroup-overlap);
    }

    .toolcrib-group[data-ai-orientation="vertical"] {
      flex-direction: column;
    }
    .toolcrib-group[data-ai-orientation="vertical"] > * {
      --ai-corner-tl: 0px;
      --ai-corner-tr: 0px;
      --ai-corner-bl: 0px;
      --ai-corner-br: 0px;
      border-top-left-radius: var(--ai-corner-tl);
      border-top-right-radius: var(--ai-corner-tr);
      border-bottom-left-radius: var(--ai-corner-bl);
      border-bottom-right-radius: var(--ai-corner-br);
    }
    .toolcrib-group[data-ai-orientation="vertical"] > *:first-child {
      --ai-corner-tl: var(--toolcrib-group-radius, 0.375rem);
      --ai-corner-tr: var(--toolcrib-group-radius, 0.375rem);
    }
    .toolcrib-group[data-ai-orientation="vertical"] > *:last-child {
      --ai-corner-bl: var(--toolcrib-group-radius, 0.375rem);
      --ai-corner-br: var(--toolcrib-group-radius, 0.375rem);
    }
    .toolcrib-group[data-ai-orientation="vertical"] > *:not(:first-child) {
      margin-top: var(--ai-uigroup-overlap);
    }
`;
