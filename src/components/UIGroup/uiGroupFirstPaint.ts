// UIGroup's first-paint rules (#1303): ThemeProvider renders them, so a group
// is merged in server HTML. The hover/focus stacking rules stay in UIGroup.tsx.
//
// Corner-radius merging is CSS-first, not cloneElement-injected style:
// UIGroup's children are almost always toolcrib components (Button, Input,
// Select) whose own inline `style` attribute — computed internally,
// applied after any {...props} spread — would silently win over an
// injected style prop once those components stopped accepting one, exactly
// the failure mode found and fixed for Splitter.Panel. CSS selectors
// scoped to the group's own children sidestep that entirely: no
// cooperation required from the child's own prop handling, `!important`
// only because it has to outrank each child's inline `borderRadius`.
export const UIGROUP_FIRST_PAINT_CSS = `
    .toolcrib-group > * {
      position: relative;
      align-self: stretch;
    }

    .toolcrib-group[data-ai-orientation="horizontal"] > * {
      border-top-left-radius: 0 !important;
      border-bottom-left-radius: 0 !important;
      border-top-right-radius: 0 !important;
      border-bottom-right-radius: 0 !important;
    }
    .toolcrib-group[data-ai-orientation="horizontal"] > *:first-child {
      border-top-left-radius: var(--toolcrib-group-radius, 0.375rem) !important;
      border-bottom-left-radius: var(--toolcrib-group-radius, 0.375rem) !important;
    }
    .toolcrib-group[data-ai-orientation="horizontal"] > *:last-child {
      border-top-right-radius: var(--toolcrib-group-radius, 0.375rem) !important;
      border-bottom-right-radius: var(--toolcrib-group-radius, 0.375rem) !important;
    }
    .toolcrib-group[data-ai-orientation="horizontal"] > *:not(:first-child) {
      margin-left: var(--ai-uigroup-overlap);
    }

    .toolcrib-group[data-ai-orientation="vertical"] {
      flex-direction: column;
    }
    .toolcrib-group[data-ai-orientation="vertical"] > * {
      border-top-left-radius: 0 !important;
      border-top-right-radius: 0 !important;
      border-bottom-left-radius: 0 !important;
      border-bottom-right-radius: 0 !important;
    }
    .toolcrib-group[data-ai-orientation="vertical"] > *:first-child {
      border-top-left-radius: var(--toolcrib-group-radius, 0.375rem) !important;
      border-top-right-radius: var(--toolcrib-group-radius, 0.375rem) !important;
    }
    .toolcrib-group[data-ai-orientation="vertical"] > *:last-child {
      border-bottom-left-radius: var(--toolcrib-group-radius, 0.375rem) !important;
      border-bottom-right-radius: var(--toolcrib-group-radius, 0.375rem) !important;
    }
    .toolcrib-group[data-ai-orientation="vertical"] > *:not(:first-child) {
      margin-top: var(--ai-uigroup-overlap);
    }
`;
