import type { GeneratedPalette } from './harmonies';
import type { Separation } from './defaultParameters';

/**
 * Groups a slice under one of the Theme Editor's category sections —
 * the same vocabulary the `manifestCategory` tag uses for the component
 * manifest, so a slice's category always matches the category of the
 * component(s) it themes. Required (not inferred) for the same reason
 * `manifestCategory` is: without a fixed, exhaustive set, the Theme
 * Editor's grouping would drift silently as slices are added, the way
 * CORE.md's hand-maintained tables drifted before generation existed.
 */
export type ThemeSliceCategory = 'Layout Primitives' | 'Containers' | 'Overlays' | 'Data Display' | 'Form Controls';

/**
 * The live theme facts a slice can derive its own CSS variables from, passed
 * as `getCSSVariables`'s second argument by every caller that has them: the
 * `<ThemeProvider>`'s `:root` computation, `computeServerThemeCSS`, and
 * `useSliceOverrides` (so a per-instance override computes the same colors
 * as `:root`). Built-in slices ignore it. It's absent only when a slice is
 * evaluated with no theme at all (e.g. `getSparseVariables` called outside a
 * `<ThemeProvider>`), so a slice that needs it should handle `undefined`.
 * @barrelExport
 */
export interface ThemeSliceContext {
  /** The generated harmony palette for the current theme parameters. */
  palette: GeneratedPalette;
  /** Whether the theme is currently in dark mode. */
  isDarkMode: boolean;
  /** The theme's separation, when the caller has it. A slice may drop a variable that surface mode paints from a level instead. */
  separation?: Separation;
  /** The theme's per-slice states, keyed by slice id, when the caller is a `<ThemeProvider>`. Lets a component read a slice field it also needs in JS. */
  sliceStates?: Record<string, unknown>;
}

/** @barrelExport */
export interface ThemeSlice<
  TState = any,
  TVars extends Record<string, string> = Record<string, string>,
  /** What an override of this slice is: a partial state, or (a grouped slice) a product of group patches. */
  TPatch = Partial<TState>
> {
  id: string; // e.g. 'padding', 'margin', 'radius', 'shadow', 'color'
  name: string; // Human-readable label for Theme Editor (e.g. "Margin & Spacing")
  /** Which Theme Editor section this slice's control renders under. */
  category: ThemeSliceCategory;
  defaultState: TState;

  /**
   * Computes CSS Custom Properties for this slice.
   */
  getCSSVariables: (state: TState, globalContext?: ThemeSliceContext) => TVars;

  /**
   * Declares which output CSS variables each state field influences, e.g.
   * `{ padding: ['--ai-card-padding', '--ai-card-header-padding'] }`. Lets
   * `getSparseVariables()` emit only the variables actually affected by a
   * partial override (a per-instance or per-domain "overrides" prop),
   * instead of the full computed result — necessary because applying the
   * full result at instance/domain scope would shadow the global `:root`
   * value even for fields the caller never touched, breaking live Theme
   * Editor reactivity for anything using an override. Optional; slices
   * without it fall back to the full result via `getSparseVariables`
   * (still correct, just over-shadowing).
   */
  fieldVars?: { [K in keyof TState]?: string[] };

  /**
   * Set by grouped slices (`groupedSlice.ts`): the sparse variables for a
   * patch, resolved against the theme's own state for this slice
   * (`globalContext.sliceStates`, else the default) so a relative patch
   * (`shift`) stays relative. When present, `getSparseVariables` uses it and
   * `fieldVars` is only the group-to-variables ownership map.
   */
  sparseVariables?: (patch: TPatch, globalContext?: ThemeSliceContext) => Partial<TVars>;
  /**
   * Set by grouped slices: the `@media` blocks of the groups that vary over a factor (`factors.ts`), one per
   * non-default point where some variable differs from the point below it. The root sheet appends them to its
   * `:where(:root)` rule.
   */
  mediaBlocks?: (state: TState, globalContext?: ThemeSliceContext) => import('./sections').MediaBlock[];
  /** Set by grouped slices: parses untrusted input (a saved theme) into a canonical patch; never throws. */
  normalizePatch?: (input: unknown) => TPatch;
  /** Set by grouped slices: the action of a patch on a state (a stale state or a bad patch is normalized first, never throws). */
  applyPatch?: (state: TState, patch: TPatch) => TState;
  /** Set by grouped slices: the constant patch that sets every group to the state's value (how a state is persisted). */
  statePatch?: (state: TState) => TPatch;
  /** Set by grouped slices: interprets a list of this slice's moves into a patch. */
  compileMoves?: (moves: readonly unknown[]) => TPatch;
  /** Set by grouped slices: the groups on a spacing chain, which a cross-slice density shift moves. */
  spacingGroups?: readonly string[];
  /** Set by grouped slices: the spacing-chain fields inside a sum group (shifted per fiber), which a density shift also moves. */
  spacingFields?: readonly { readonly group: string; readonly field: string }[];
  /** Set by grouped slices: the strict schema a persisted patch must satisfy (group names only, each group by its own schema). A builder so no zod call runs at import. */
  patchSchema?: (z: import('./patchAlgebra').Zod) => import('zod').ZodType;
}

export class ThemeSliceRegistry {
  private slices: Map<string, ThemeSlice> = new Map();

  /**
   * Registers `slice`, replacing any slice with the same id. The latest
   * registration also moves to the end of the order, so its CSS variables win
   * a collision in `computeAllVariables`.
   */
  register<TState, TVars extends Record<string, string>, TPatch = Partial<TState>>(slice: ThemeSlice<TState, TVars, TPatch>) {
    this.slices.delete(slice.id);
    this.slices.set(slice.id, slice as unknown as ThemeSlice);
  }

  get(id: string): ThemeSlice | undefined {
    return this.slices.get(id);
  }

  getAll(): ThemeSlice[] {
    return Array.from(this.slices.values());
  }

  computeAllVariables(states: Record<string, any>, globalContext: ThemeSliceContext): Record<string, string> {
    let combinedVars: Record<string, string> = {};
    for (const [id, slice] of this.slices.entries()) {
      const state = states[id] !== undefined ? states[id] : slice.defaultState;
      const vars = slice.getCSSVariables(state, globalContext);
      combinedVars = { ...combinedVars, ...vars };
    }
    return combinedVars;
  }
}

export const globalThemeSliceRegistry = /* @__PURE__ */ new ThemeSliceRegistry();

/**
 * Computes only the CSS variables a partial state override actually
 * affects, via `slice.fieldVars` — for applying an "overrides" prop (or a
 * style domain's contextual default) as inline style on one DOM node
 * without shadowing `:root` for fields the caller didn't touch. Falls back
 * to the slice's full computed result if it hasn't declared `fieldVars`.
 */
export function getSparseVariables<TState, TVars extends Record<string, string>, TPatch = Partial<TState>>(
  slice: ThemeSlice<TState, TVars, TPatch>,
  override: TPatch,
  globalContext?: ThemeSliceContext
): Partial<TVars> {
  if (slice.sparseVariables) return slice.sparseVariables(override, globalContext);
  const partial = override as Partial<TState>;
  const merged = { ...slice.defaultState, ...partial } as TState;
  const full = slice.getCSSVariables(merged, globalContext);

  if (!slice.fieldVars) {
    return full;
  }

  const providedKeys = (Object.keys(partial) as (keyof TState)[]).filter(
    (key) => partial[key] !== undefined
  );

  const sparse: Partial<TVars> = {};
  for (const key of providedKeys) {
    const varsForField = slice.fieldVars[key];
    if (!varsForField) continue;
    for (const varKey of varsForField) {
      const typedKey = varKey as keyof TVars;
      sparse[typedKey] = full[typedKey];
    }
  }
  return sparse;
}
