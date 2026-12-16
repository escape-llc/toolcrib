'use client';

import type { ThemeContextType } from './themeContext';
import type { ToolcribSliceStateMap, ToolcribSlicePatches } from './sliceStateMap';
import { z } from 'zod';
import { resolveBaseMode } from './responsive';
import { globalThemeSliceRegistry } from './slice';
import { ensureThemeSlicesRegistered } from './registerThemeSlices';
import { defaultParameters, type Separation } from './defaultParameters';
import type { HarmonyMode } from './harmonies';
import type { PaddingMode } from './padding';
import type { MarginMode } from './margin';
import type { CornerRadiusMode } from './radius';
import type { ShadowMode } from './shadow';
import { normalizeSize, SIZE5_STEPS, SIZE3_STEPS, type Size3 } from './scale';

/**
 * The one shared type + the only two functions that touch `ThemeContextType`
 * directly — `captureThemeSnapshot` (theme -> snapshot) and
 * `applyThemeSnapshot` (snapshot -> theme). Deliberately the *only* file
 * that knows about `ThemeContextType`'s setters.
 *
 * Every source of a `ThemeSnapshot` (a bundled preset in presetThemes.ts, a
 * saved entry in themeLibrary.ts's localStorage, an uploaded/downloaded
 * file in themeFileTransfer.ts) only ever produces or stores this same
 * plain-data shape — none of them import from this file's apply/capture
 * side, or from themeContext.tsx at all. The caller (ThemeEditor's UI) is
 * the one place that takes a snapshot from whichever source the user picked
 * and hands it to `applyThemeSnapshot` — so adding a new source later (e.g.
 * a remote URL) never needs to touch this file, and this file never needs
 * to know where a snapshot came from.
 */

/** @barrelExport */
export interface ThemeSnapshot {
  /** Bumped only if this shape ever changes incompatibly — lets `isThemeSnapshotLike` reject snapshots from a future/unknown format instead of silently half-applying them. */
  schemaVersion: 1;
  /** Display name, set when saved into the theme library (themeLibrary.ts) or exported to a file. */
  name?: string;
  /** ISO timestamp, set when captured. */
  savedAt?: string;
  parameters?: Partial<ThemeContextType['parameters']>;
  /**
   * Per-slice overrides, in the exact same `ToolcribSlicePatches`
   * shape `ThemeProviderProps.initialSliceStates` uses (a grouped slice's entry is a product of
   * group patches: identity, constant, or a clamped `shift` that stays relative) — a preset that only
   * cares about `parameters` (see presetThemes.ts) can omit this entirely,
   * and a snapshot that touches a slice doesn't need every one of that
   * slice's own fields either. One field replaces what used to be 28
   * separately-named ones (`tableState`, `drawerState`, ...) on this
   * interface, each requiring its own line in `captureThemeSnapshot`,
   * `applyThemeSnapshot`, and `isThemeSnapshotLike`'s validation below.
   */
  sliceStates?: ToolcribSlicePatches;
}

// Runtime membership for each mode union. A Record keyed by the union makes
// the compiler fail if the two ever drift apart (same technique as
// harmonies.ts's HARMONY_MODE_SET, which is private to that file).
const HARMONY_MODES: Record<HarmonyMode, true> = {
  monochromatic: true, analogous: true, 'split-complementary': true, triadic: true, tetradic: true,
  'protan-safe': true, 'deutan-safe': true, 'tritan-safe': true,
};
// Each set also lists the removed pre-scale names (#1206): a stored snapshot
// still validates and applyThemeSnapshot restores it as `md`.
const LEGACY_SPACING = { compact: true, normal: true, spacious: true } as const;
const PADDING_MODES: Record<PaddingMode | keyof typeof LEGACY_SPACING, true> = {
  none: true, xs: true, sm: true, md: true, lg: true, xl: true, ...LEGACY_SPACING,
};
const MARGIN_MODES: Record<MarginMode | keyof typeof LEGACY_SPACING, true> = {
  none: true, xs: true, sm: true, md: true, lg: true, xl: true, ...LEGACY_SPACING,
};
const RADIUS_MODES: Record<CornerRadiusMode | 'sharp' | 'subtle' | 'rounded' | 'pill', true> = {
  none: true, xs: true, sm: true, md: true, lg: true, xl: true, sharp: true, subtle: true, rounded: true, pill: true,
};
const SHADOW_MODES: Record<ShadowMode | 'subtle' | 'elevated' | 'glass', true> = {
  none: true, sm: true, md: true, lg: true, subtle: true, elevated: true, glass: true,
};
const SURFACE_CONTRASTS: Record<Size3, true> = { sm: true, md: true, lg: true };
const SEPARATIONS: Record<Separation, true> = { border: true, surface: true };

/** A finite number that is not `-0` (JSON can carry `-0`; a snapshot never may). */
const snapshotNumber = () =>
  z.number().refine((x) => !Object.is(x, -0), { message: '-0 is not a valid snapshot value' });

const modeEnum = (set: Record<string, true>) => z.enum(Object.keys(set) as [string, ...string[]]);
const modeField = (set: Record<string, true>) => {
  const mode = modeEnum(set);
  return z.union([
    mode,
    z.object({ base: mode, sm: mode.optional(), md: mode.optional(), lg: mode.optional(), xl: mode.optional() }),
  ]);
};

// Built on demand, not at module scope: a module-scope zod call is a side
// effect that keeps this file (and zod) in every consumer's bundle.
const buildParametersSchema = () => z.looseObject({
  baseColor: z.object({ h: snapshotNumber(), s: snapshotNumber(), v: snapshotNumber() }).optional(),
  harmonyMode: modeEnum(HARMONY_MODES).optional(),
  hueSpread: snapshotNumber().optional(),
  darkenLightenFactor: snapshotNumber().optional(),
  saturationFactor: snapshotNumber().optional(),
  paddingMode: modeField(PADDING_MODES).optional(),
  marginMode: modeField(MARGIN_MODES).optional(),
  cornerRadiusMode: modeField(RADIUS_MODES).optional(),
  shadowMode: modeEnum(SHADOW_MODES).optional(),
  isDarkMode: z.boolean().optional(),
  scale: snapshotNumber().optional(),
  // An object of four optional numbers, but never a rejection: whatever is stored is normalized
  // (bad factors fall back per step) on apply, so a snapshot never fails because of this field.
  stepFactors: z.unknown().optional(),
  surfaceContrast: modeEnum(SURFACE_CONTRASTS).optional(),
  separation: modeEnum(SEPARATIONS).optional(),
});

/** Schema for one value, derived leaf by leaf from a slice's `defaultState`. String leaves are type-checked only. */
function schemaLike(d: unknown): z.ZodType {
  if (typeof d === 'boolean') return z.boolean();
  if (typeof d === 'number') return snapshotNumber();
  if (typeof d === 'string') return z.string();
  if (d === null) return z.null();
  if (Array.isArray(d)) return z.tuple(d.map(schemaLike) as [z.ZodType, ...z.ZodType[]]);
  if (typeof d === 'object') {
    return z.looseObject(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, schemaLike(v)])));
  }
  return z.any();
}

/** A slice patch may omit whole top-level fields; any nested value it does name must be complete. */
function slicePatchSchema(defaultState: unknown): z.ZodType {
  if (defaultState !== null && typeof defaultState === 'object' && !Array.isArray(defaultState)) {
    return z.looseObject(
      Object.fromEntries(Object.entries(defaultState).map(([k, v]) => [k, schemaLike(v).optional()])),
    );
  }
  return schemaLike(defaultState);
}

function buildSnapshotSchema() {
  ensureThemeSlicesRegistered();
  const slices = Object.fromEntries(
    globalThemeSliceRegistry.getAll().map((s) => [
      s.id,
      // A grouped slice is checked group by group against each group's own strict schema; an unknown key (an old flat field) is rejected.
      (s.patchSchema ? s.patchSchema(z) : slicePatchSchema(s.defaultState)).optional(),
    ]),
  );
  return z.looseObject({
    schemaVersion: z.literal(1),
    name: z.string().optional(),
    savedAt: z.string().optional(),
    parameters: buildParametersSchema().optional(),
    sliceStates: z.looseObject(slices).optional(),
  });
}

/**
 * Validates `data` against the full snapshot schema. Returns `undefined` when
 * valid, else a message naming the first failing field path (dotted).
 */
export function describeThemeSnapshotError(data: unknown): string | undefined {
  const result = buildSnapshotSchema().safeParse(data);
  if (result.success) return undefined;
  const issue = result.error.issues[0];
  const path = issue.path.length ? issue.path.map(String).join('.') : 'snapshot';
  return `Invalid theme snapshot at ${path}: ${issue.message}`;
}

/**
 * Full-schema validation of what the snapshot names: schemaVersion, every
 * parameter leaf (enums against their unions, nested objects complete), and
 * each known slice's fields typed from that slice's `defaultState`. Numbers
 * must be finite and not `-0`. A missing top-level field is fine (partial
 * snapshots are valid), and unknown slice ids / unknown fields are accepted.
 */
export function isThemeSnapshotLike(data: unknown): data is ThemeSnapshot {
  return describeThemeSnapshotError(data) === undefined;
}

/** Deep copy with every `-0` replaced by `0`. */
function withoutNegativeZero<T>(v: T): T {
  if (typeof v === 'number') return (Object.is(v, -0) ? 0 : v) as T;
  if (Array.isArray(v)) return v.map(withoutNegativeZero) as T;
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).map(([k, c]) => [k, withoutNegativeZero(c)])) as T;
  }
  return v;
}

/** Captures the theme's current live state (every field, not a partial) into a snapshot — the source for "save"/"export". A live `-0` is captured as `0`. */
export function captureThemeSnapshot(theme: ThemeContextType, name?: string): ThemeSnapshot {
  return {
    schemaVersion: 1,
    name,
    savedAt: new Date().toISOString(),
    parameters: withoutNegativeZero(theme.parameters),
    sliceStates: withoutNegativeZero(statesAsPatches(theme.sliceStates)),
  };
}

/** A grouped slice persists as a patch (every group set to its live value); another slice persists its state as is. */
function statesAsPatches(states: ThemeContextType['sliceStates']): ThemeSnapshot['sliceStates'] {
  ensureThemeSlicesRegistered();
  return Object.fromEntries(
    Object.entries(states).map(([id, state]) => {
      const slice = globalThemeSliceRegistry.get(id);
      return [id, slice?.statePatch ? slice.statePatch(state) : state];
    }),
  ) as ThemeSnapshot['sliceStates'];
}

/**
 * Applies a snapshot from *any* source uniformly — only ever calling this
 * toolkit's own already-public `setSliceState`/parameter setters (never
 * reaching into ThemeProvider's internals), and only for fields the
 * snapshot actually specifies, so a partial snapshot (e.g. a preset with
 * only `parameters.baseColor`) leaves everything else at its current value
 * instead of resetting it. Loops over whatever slice ids the snapshot
 * itself names, rather than a fixed list — a snapshot saved before a given
 * slice existed simply has nothing to apply for it, the same "missing key,
 * nothing to do" behavior the old field-by-field version had.
 */
export function applyThemeSnapshot(theme: ThemeContextType, snapshot: ThemeSnapshot): void {
  // Validate everything first: an invalid snapshot throws before any setter runs.
  const problem = describeThemeSnapshotError(snapshot);
  if (problem) throw new Error(problem);
  const p = snapshot.parameters;
  if (p) {
    if (p.baseColor) theme.setBaseColor(p.baseColor);
    if (p.harmonyMode) theme.setHarmonyMode(p.harmonyMode);
    if (typeof p.hueSpread === 'number') theme.setHueSpread(p.hueSpread);
    if (typeof p.darkenLightenFactor === 'number') theme.setDarkenLightenFactor(p.darkenLightenFactor);
    if (typeof p.saturationFactor === 'number') theme.setSaturationFactor(p.saturationFactor);
    // setPaddingMode/setMarginMode/setCornerRadiusMode are deliberately
    // bare-string-only (a responsive config is initialization-only, set
    // via ThemeProvider's initialParameters, not a live setter -- see
    // responsive.ts) -- a saved snapshot that captured a responsive
    // config restores only its `base` tier here, a safe degrade rather
    // than an error or a silently dropped restore.
    // A name from a removed vocabulary (compact, pill, glass, ...) restores as `md`.
    const size5 = (v: string) => normalizeSize(v, SIZE5_STEPS, { none: true }) as PaddingMode;
    if (p.paddingMode) theme.setPaddingMode(size5(resolveBaseMode(p.paddingMode)));
    if (p.marginMode) theme.setMarginMode(size5(resolveBaseMode(p.marginMode)));
    if (p.cornerRadiusMode) theme.setCornerRadiusMode(size5(resolveBaseMode(p.cornerRadiusMode)));
    if (p.shadowMode) theme.setShadowMode(normalizeSize(p.shadowMode, SIZE3_STEPS, { none: true }) as ShadowMode);
    if (typeof p.isDarkMode === 'boolean') theme.setDarkMode(p.isDarkMode);
    if (p.surfaceContrast) theme.setSurfaceContrast(p.surfaceContrast);
    if (p.separation) theme.setSeparation(p.separation);
  }
  // A theme file is a complete snapshot for scale: one without it resets to
  // the default rather than keeping the current value (#1204). setScale falls
  // back to the default for an invalid number.
  theme.setScale(snapshot.parameters?.scale ?? defaultParameters.scale);
  // Same always-reset pattern for the step kit; setStepFactors normalizes any input.
  theme.setStepFactors(snapshot.parameters?.stepFactors ?? defaultParameters.stepFactors);
  if (snapshot.sliceStates) {
    for (const [id, patch] of Object.entries(snapshot.sliceStates)) {
      if (!patch) continue;
      // Iterating a heterogeneous map loses the id<->value correlation
      // `setSliceState`'s generic signature otherwise enforces at every
      // ordinary call site (see ThemeEditor.tsx's calls, which stay fully
      // typed) -- this is the one deliberate, narrowly-scoped boundary
      // where that trade is made, for the same reason a Redux-style
      // reducer map needs one at its own rehydration boundary.
      theme.setSliceState(id as keyof ToolcribSliceStateMap, patch as never);
    }
  }
}
