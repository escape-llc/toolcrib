/**
 * Opt-in ambient decorative loop — two shared marker classes running the
 * shared `ai-color-breathe`/`ai-glow-pulse` keyframes (animationKeyframes.ts),
 * driven by this feature's own `--ai-living-color-*` variables (livingColor.tsx).
 *
 * Deliberately opt-in per element (a component/consumer adds the class
 * itself), unlike TOOLCRIB_THEME_TRANSITIONS_CSS's ambient `:where(*)` rule
 * (serverThemeCSS.ts) — every element on the page breathing color at once
 * would be visual chaos, not a hallmark. A running `animation` on
 * background-color/box-shadow takes CSS-cascade precedence over that
 * transition rule on the same property on the same element, so the two
 * don't fight (verified directly in e2e/living-color.spec.ts, not just
 * assumed from the spec).
 *
 * It has no reduced-motion guard of its own. Its duration is a multiple of
 * `--ai-duration-slow`, which the motion group emits as `0s` whenever
 * reduced motion is in force, and its easing is the
 * theme's own `--ai-easing`: the loop follows the one motion section, the
 * same way every other duration does, instead of a second media query.
 */
export const TOOLCRIB_LIVING_COLOR_CSS = `
.ai-living-accent {
  animation: ai-color-breathe var(--ai-living-color-duration) var(--ai-living-color-easing) infinite;
}
.ai-living-glow {
  animation: ai-glow-pulse var(--ai-living-color-duration) var(--ai-living-color-easing) infinite;
}
`;

/** @barrelExport */
export const TOOLCRIB_LIVING_COLOR_STYLE_ID = 'toolcrib-living-color-styles';
