/** Semantic status colouring available on components that opt into it via `subtheme`. */
/** @barrelExport */
export type SubthemeName = 'error' | 'success' | 'warning' | 'info';

export interface SubthemeColors {
  /** The subtheme's accent colour — `var(--ai-color-{name})`. */
  main: string;
  /** Background tint — `var(--ai-color-{name}-bg)`. */
  background: string;
  /** Border colour — `var(--ai-color-{name}-border)`. */
  border: string;
  /** Text colour for themed text — `var(--ai-color-{name}-text)`. It is solved against the subtheme's own `-bg` tint (4.5:1), and is also proven on `--ai-color-surface` and `--ai-color-surface-container`; no other surface is guaranteed. */
  color: string;
  /** Readable text/icon colour for content filled directly on top of `main` (e.g. a solid badge/button) — `var(--ai-color-on-{name})`. Distinct from `color`, which targets a neutral surface, not `main` itself. */
  onMain: string;
}

/**
 * Resolves a `SubthemeName` to its CSS variable references. Every name has
 * a full `main`/`-bg`/`-border`/`-text`/`on-` variable family generated globally
 * by `theme/harmonies.ts`'s `paletteToCSSVariables` — this is the single
 * place that knows the naming convention, replacing the hand-rolled
 * `` var(--ai-color-${subtheme}) `` string interpolation previously
 * duplicated per-component (e.g. Button in `Form/FormComponents.tsx`).
 */
export function resolveSubtheme(subtheme: SubthemeName): SubthemeColors {
  return {
    main: `var(--ai-color-${subtheme})`,
    background: `var(--ai-color-${subtheme}-bg)`,
    border: `var(--ai-color-${subtheme}-border)`,
    color: `var(--ai-color-${subtheme}-text)`,
    onMain: `var(--ai-color-on-${subtheme})`,
  };
}
