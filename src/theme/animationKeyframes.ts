/** @barrelExport */
export const TOOLCRIB_SHARED_KEYFRAMES_STYLE_ID = 'toolcrib-shared-keyframes';

/**
 * The shared entrance/exit `@keyframes` text, referenced by `animation:` on
 * `Modal`/`AlertDialog`/`Popup`/`Drawer`/`TabStrip.Panel`/`Accordion` (its
 * `'scale-fade'` panel-animation preset), plus `ai-skeleton-shimmer`/
 * `ai-spin` for `Skeleton`/`Spinner`'s continuous ambient loading
 * animations — a different category from the entrance/exit set (they
 * never enter/exit, just loop for as long as they're mounted) and
 * deliberately not tied to the `--ai-transition-*` scale from
 * `theme/animation.ts`, which is tuned for 100–500ms discrete
 * state-transitions, not a slow continuous loop. `ai-color-breathe`/
 * `ai-glow-pulse` are a third category, alongside the loading loops above:
 * a continuous, opt-in *decorative* loop (not tied to a loading state),
 * consumed via the `.ai-living-accent`/`.ai-living-glow` marker classes
 * (`livingColorStyles.ts`) and driven by their own `--ai-living-color-*`
 * variables (`livingColor.tsx`) — same reasoning as the loading loops for
 * not reusing `--ai-transition-*`. `ThemeProvider` renders this text, and
 * `computeServerThemeCSS` returns it, so there is no second copy to drift.
 * @barrelExport
 */
export const TOOLCRIB_SHARED_KEYFRAMES_CSS = `
    @keyframes ai-fade-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes ai-fade-out {
      from { opacity: 1; }
      to { opacity: 0; }
    }
    @keyframes ai-scale-in {
      from { opacity: 0; transform: scale(0.92); }
      to { opacity: 1; transform: scale(1); }
    }
    @keyframes ai-scale-out {
      from { opacity: 1; transform: scale(1); }
      to { opacity: 0; transform: scale(0.92); }
    }
    @keyframes ai-pop-in {
      from { opacity: 0; transform: scale(0.96); }
      to { opacity: 1; transform: scale(1); }
    }
    @keyframes ai-pop-out {
      from { opacity: 1; transform: scale(1); }
      to { opacity: 0; transform: scale(0.96); }
    }
    @keyframes ai-slide-in-right {
      from { transform: translateX(100%); }
      to { transform: translateX(0); }
    }
    @keyframes ai-slide-out-right {
      from { transform: translateX(0); }
      to { transform: translateX(100%); }
    }
    @keyframes ai-slide-in-left {
      from { transform: translateX(-100%); }
      to { transform: translateX(0); }
    }
    @keyframes ai-slide-out-left {
      from { transform: translateX(0); }
      to { transform: translateX(-100%); }
    }
    @keyframes ai-slide-in-top {
      from { transform: translateY(-100%); }
      to { transform: translateY(0); }
    }
    @keyframes ai-slide-out-top {
      from { transform: translateY(0); }
      to { transform: translateY(-100%); }
    }
    @keyframes ai-slide-in-bottom {
      from { transform: translateY(100%); }
      to { transform: translateY(0); }
    }
    @keyframes ai-slide-out-bottom {
      from { transform: translateY(0); }
      to { transform: translateY(100%); }
    }
    @keyframes ai-skeleton-shimmer {
      from { background-position: 100% 50%; }
      to { background-position: 0% 50%; }
    }
    @keyframes ai-spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes ai-color-breathe {
      0%, 100% { background-color: var(--ai-color-primary); }
      50% { background-color: var(--ai-color-secondary); }
    }
    @keyframes ai-glow-pulse {
      0%, 100% { box-shadow: 0 0 0 0 var(--ai-color-primary); }
      50% { box-shadow: 0 0 1.5rem 0.25rem var(--ai-color-secondary); }
    }
    `;
