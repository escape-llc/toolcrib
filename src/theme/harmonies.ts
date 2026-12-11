import {
  type HSVColor,
  normalizeHSV,
  shiftHue,
  adjustSaturation,
  applyDarkenLighten,
  hsvToCSS,
  hsvToHslPercents,
  ensureRenderedWCAGContrast,
  getRenderedContrastRatio,
  getRenderedLuminance,
  mixHSVInSRGB,
} from './hsv';
import { solveContrast, blackOrWhiteOn, solveRatio, lumValue } from './cssContrast';

import { type CvdKind, simulatedOklab, deltaE100 } from './cvd';
import { type PaddingMode, getPaddingVariables } from './padding';
import { type MarginMode, getMarginVariables } from './margin';
import { type CornerRadiusMode, getRadiusVariables } from './radius';
import { type ResponsiveModeConfig } from './responsive';
import { defaultParameters, resolveSurfaceContrast, type Separation } from './defaultParameters';
import { type StepFactors } from './stepKits';
import { type Size3 } from './scale';

/** @barrelExport */
export type HarmonyMode =
  | 'monochromatic'
  | 'analogous'
  | 'split-complementary'
  | 'triadic'
  | 'tetradic'
  | 'protan-safe'
  | 'deutan-safe'
  | 'tritan-safe';

// Runtime membership check for the union above (the manifest/docs generators
// read the literal union, so it can't be derived from this). A Record keyed
// by HarmonyMode makes the compiler fail if the two ever drift apart.
const HARMONY_MODE_SET: Record<HarmonyMode, true> = {
  monochromatic: true,
  analogous: true,
  'split-complementary': true,
  triadic: true,
  tetradic: true,
  'protan-safe': true,
  'deutan-safe': true,
  'tritan-safe': true,
};

type CvdHarmonyMode = 'protan-safe' | 'deutan-safe' | 'tritan-safe';
const CVD_KIND: Record<CvdHarmonyMode, CvdKind> = {
  'protan-safe': 'protan',
  'deutan-safe': 'deutan',
  'tritan-safe': 'tritan',
};
type SubthemeName = 'error' | 'success' | 'warning' | 'info';

// LAWS.md T38 (issue #1130). The semantic anchor hue of each subtheme, and the
// per-mode degrees it is nudged by in a CVD mode. Keyed by subtheme name in a
// Record, so a future subtheme fails to compile until it gets an entry for
// every mode. The offsets were found by searching base colors in the law's
// domain for the smallest nudges that keep the four `main` colors pairwise
// dE*100 >= 8 under that mode's simulation, with the S/V floors below applied.
const SUBTHEME_ANCHOR_HUE: Record<SubthemeName, number> = { error: 0, success: 140, warning: 38, info: 210 };
const CVD_SUBTHEME_HUE_OFFSET: Record<CvdHarmonyMode, Record<SubthemeName, number>> = {
  'protan-safe': { error: 0, success: 0, warning: -10, info: 0 },
  'deutan-safe': { error: 0, success: 20, warning: 0, info: 0 },
  'tritan-safe': { error: 0, success: 0, warning: 0, info: 0 },
};
// In a CVD mode the subthemes' `main` colors are generated from the base with
// saturation and value raised to at least these floors (owner ruling
// 2026-12-05 on #1130: CVD modes may raise S and V above the base's). With
// them `main` no longer depends on how dull or dark the chosen base is, which
// is what let two mains collapse together for some bases: with no floors the
// worst pair was 2.6 dE*100 apart (tritan) to 3.8 (deutan) for a dull base, and
// the law needs 8. The floors are the top of generateMonochromaticSubTheme's own
// clamps (S 95, light V 75), so they only matter for bases below them: 95/75 is
// the smallest pair that is both base-independent in light mode and passed the
// law's search; S 70 failed (protan 5.7), and a V floor of 0 broke deutan (7.7).
const CVD_SUBTHEME_S_FLOOR = 95;
const CVD_SUBTHEME_V_FLOOR = 75;

// Roles in a CVD mode: the nominal hue offsets from the base. The generator
// picks the first candidate (see pickCvdRoles) that clears CVD_MIN_DELTA_E
// against everything already placed, so these are the preferred colors, not
// guarantees. Roles need no S/V floor of their own: the search below can raise
// a role's S and V (to 100) when it has to, and with the subtheme floors above
// the law held without any (checked on 9000 bases per mode, floors 0/0).
const CVD_ROLE_HUE_OFFSET = { primary: 0, secondary: 90, accent: 180, quaternary: 270 } as const;
// The law's bar is dE*100 >= 8 (LAWS.md T38); the extra 0.25 keeps a role from
// landing on the bar itself. The bar is not loosened.
const CVD_MIN_DELTA_E = 8.25;
// Hue deviations tried, in order, when the nominal role hue is too close to a
// color already placed.
const CVD_HUE_DEVIATIONS = [0, 10, -10, 20, -20, 30, -30, 40, -40, 50, -50, 60, -60, 70, -70, 80, -80, 90, -90, 100, -100, 110, -110, 120, -120, 130, -130, 140, -140, 150, -150, 160, -160, 170, -170, 180];
// Last resort at each hue, after every raised candidate: value below the base's.
// Needed for a vivid, bright base (S and V already at their ceiling), where
// hue alone can run out of room under tritan simulation.
const CVD_DIMMED_VALUES = [90, 80, 70, 60, 50, 40];

export interface ThemeParameters {
  baseColor: HSVColor;
  harmonyMode: HarmonyMode;
  hueSpread: number; // e.g. 30
  darkenLightenFactor: number; // e.g. 1.0 (default), >1 lighter, <1 darker
  saturationFactor: number; // e.g. 1.0 (default)
  // A bare mode string (unchanged, existing behavior) or a
  // ResponsiveModeConfig varying the mode by breakpoint (responsive.ts) --
  // purely additive; every existing caller passing a bare string keeps
  // compiling and behaving identically.
  paddingMode: PaddingMode | ResponsiveModeConfig<PaddingMode>; // 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  marginMode?: MarginMode | ResponsiveModeConfig<MarginMode>; // 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  cornerRadiusMode: CornerRadiusMode | ResponsiveModeConfig<CornerRadiusMode>; // 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  isDarkMode: boolean;
  /** Global size multiplier (`--ai-scale`); missing or invalid falls back to `defaultParameters.scale`. */
  scale?: number;
  /** Per-step size factors (xs, sm, lg, xl; md is always 1); missing or invalid falls back per step to the default kit (`stepKits.ts`). */
  stepFactors?: StepFactors;
  /** How far apart the surface level backgrounds (`--ai-color-surface-0` to `-3`) are; missing or invalid falls back to `defaultParameters.surfaceContrast`. */
  surfaceContrast?: Size3;
  /** Whether containers are told apart by a border line or by a surface level; missing or invalid falls back to `defaultParameters.separation`. It is context only: no CSS variable carries it. */
  separation?: Separation;
}

/** @barrelExport */
export interface SubThemeColorGroup {
  main: HSVColor;
  bg: HSVColor;
  border: HSVColor;
  /**
   * The starting color of this subtheme's text shade (its anchor hue, a very
   * dark tint in light mode and a very light one in dark mode). Not itself
   * guaranteed to be readable: `--ai-color-<name>-text` is derived from it in
   * CSS (see `paletteToCSSVariables`), scaled until it reaches 4.5:1 against `bg`.
   */
  textSeed: HSVColor;
}

export interface GeneratedPalette {
  base: HSVColor;
  primary: HSVColor;
  secondary: HSVColor;
  accent: HSVColor;
  /**
   * A 4th hue-based color role, present for every harmony mode (not just
   * `'tetradic'`) — each mode's own comment in generateHarmonyPalette
   * explains its specific 4th point.
   */
  quaternary: HSVColor;
  /**
   * `primary`'s own hue, nudged for WCAG AA (4.5:1) against `bgSurface` --
   * for text/icons *in* the identity color on a neutral surface (a "soft"-
   * appearance Badge/Tab label, e.g.), as opposed to `--ai-color-on-primary`,
   * which is for content sitting *on top of* a `primary`-filled background.
   * Distinct from `primary` itself, which stays exactly the harmony-derived
   * hue with no contrast adjustment, since it's also used as a border/fill
   * color where text-contrast rules don't apply.
   */
  primaryReadable: HSVColor;
  /** `secondary`'s own hue, nudged for WCAG AA against `bgSurface` -- see `primaryReadable`. */
  secondaryReadable: HSVColor;
  bgPrimary: HSVColor;
  bgSurface: HSVColor;
  bgContainer: HSVColor;
  focusRing: HSVColor;
  subThemes: {
    error: SubThemeColorGroup;
    success: SubThemeColorGroup;
    warning: SubThemeColorGroup;
    info: SubThemeColorGroup;
  };
}

/**
 * Generates a Monochromatic subtheme scheme anchored on a specific semantic hue,
 * carrying the SV (Saturation & Value) axes from the base theme and enforcing WCAG contrast ratios.
 *
 * Guarantees, measured on the colors as rendered (after the browser's
 * rounding): `main` is at least 3:1 against `bgSurface`, and at least one of
 * pure black or pure white reaches 4.5:1 on it (the emitted
 * `--ai-color-on-<name>` picks the better one in CSS). The group's text
 * (`--ai-color-<name>-text`, 4.5:1 against `bg`) is also derived in CSS, from
 * `textSeed`. `border` is decorative and carries no contrast guarantee. Use it from an app-specific `ThemeSlice` to
 * derive a semantic color group from one hue, passing `palette.base`,
 * `palette.bgSurface` and `isDarkMode` from the `ThemeSliceContext`.
 * @barrelExport
 */
export function generateMonochromaticSubTheme(
  anchorHue: number,
  base: HSVColor,
  bgSurface: HSVColor,
  isDarkMode: boolean
): SubThemeColorGroup {
  // Inherit Saturation (S) and Value (V) from base color
  const carriedS = Math.max(50, Math.min(95, base.s));
  const carriedV = isDarkMode ? Math.max(75, base.v) : Math.max(45, Math.min(75, base.v));

  // Monochromatic main shade
  const rawMain: HSVColor = normalizeHSV({ h: anchorHue, s: carriedS, v: carriedV });
  let main = ensureRenderedWCAGContrast(rawMain, bgSurface, 3.0, isDarkMode);
  // The text/icon color for content filled directly on top of `main` (e.g. a
  // solid badge) is picked in CSS: pure black or white, whichever contrasts
  // more (`--ai-color-on-<name>`).
  //
  // On a mid-luminance `main` neither black nor white reaches 4.5:1 as
  // rendered (the CSS pick only guarantees ~4.58:1 in exact color, and
  // rounding can cost a hair). So move `main` itself, keeping its hue, just
  // far enough in the theme's own direction (darker in light mode, lighter in
  // dark mode) that the matching extreme reaches 4.5:1. Moving away from
  // bgSurface only raises `main`'s own 3:1 contrast against it.
  const white: HSVColor = { h: 0, s: 0, v: 100 };
  const black: HSVColor = { h: 0, s: 0, v: 0 };
  const bestOnMain = (m: HSVColor) =>
    getRenderedContrastRatio(white, m) >= getRenderedContrastRatio(black, m) ? white : black;
  if (getRenderedContrastRatio(bestOnMain(main), main) < 4.5) {
    main = ensureRenderedWCAGContrast(main, isDarkMode ? black : white, 4.5, isDarkMode);
  }

  // Seed of the monochromatic high-contrast text shade; the contrast solve
  // itself happens in CSS (WCAG AA 4.5:1 / AAA 7.0:1 compliant).
  const textSeed: HSVColor = isDarkMode
    ? normalizeHSV({ h: anchorHue, s: Math.max(10, carriedS * 0.3), v: 95 })
    : normalizeHSV({ h: anchorHue, s: Math.min(100, carriedS * 1.25), v: 25 });

  // Background tint container shade
  const bg: HSVColor = isDarkMode
    ? normalizeHSV({ h: anchorHue, s: Math.min(40, carriedS * 0.4), v: 18 })
    : normalizeHSV({ h: anchorHue, s: Math.min(25, carriedS * 0.25), v: 96 });

  // The text shade is solved against `bg` (via --ai-lum-<name>-bg) --
  // the surface it actually sits on in a subtheme, and the lower-contrast of
  // the two (it is darker than bgSurface in light mode, lighter in dark mode).

  // Border shade
  const border: HSVColor = isDarkMode
    ? normalizeHSV({ h: anchorHue, s: Math.min(50, carriedS * 0.5), v: 35 })
    : normalizeHSV({ h: anchorHue, s: Math.min(45, carriedS * 0.4), v: 85 });

  return { main, bg, border, textSeed };
}

/**
 * The four role colors of a CVD harmony mode (LAWS.md T38, issue #1130), in
 * primary/secondary/accent/quaternary order. Each role starts from its nominal
 * hue (base hue + CVD_ROLE_HUE_OFFSET) with the base's saturation and value, and takes the first candidate that is at least CVD_MIN_DELTA_E from
 * every color already placed (the subtheme mains, then the earlier roles) under
 * the mode's own simulation. Candidates, in order: nominal hue first, then
 * growing hue deviations; at each hue, the base's S and V, then saturation at 100,
 * then value at 100, then both, then dimmed values. If no candidate clears the bar the
 * best-separated one is used. Deterministic: the same inputs give the same roles.
 */
function pickCvdRoles(base: HSVColor, kind: CvdKind, mains: HSVColor[]): [HSVColor, HSVColor, HSVColor, HSVColor] {
  const placed = mains.map((c) => simulatedOklab(c, kind));
  const picked: HSVColor[] = [];
  const ROLE_ORDER = ['primary', 'secondary', 'accent', 'quaternary'] as const;
  for (const key of ROLE_ORDER) {
    const offset = CVD_ROLE_HUE_OFFSET[key];
    let best: HSVColor | undefined;
    let bestGap = -Infinity;
    search: for (const dh of CVD_HUE_DEVIATIONS) {
      const options: Array<[number, number]> = [[base.s, base.v], [100, base.v], [base.s, 100], [100, 100], ...CVD_DIMMED_VALUES.map((dv): [number, number] => [100, dv])];
      for (const [s, v] of options) {
        const candidate = normalizeHSV({ h: base.h + offset + dh, s, v });
        const lab = simulatedOklab(candidate, kind);
        let gap = Infinity;
        for (const other of placed) gap = Math.min(gap, deltaE100(lab, other));
        if (gap > bestGap) {
          best = candidate;
          bestGap = gap;
        }
        if (gap >= CVD_MIN_DELTA_E) break search;
      }
    }
    picked.push(best!);
    placed.push(simulatedOklab(best!, kind));
  }
  return picked as [HSVColor, HSVColor, HSVColor, HSVColor];
}

/**
 * Calculates the color harmony palette from HSV base color and parameters.
 */
export function generateHarmonyPalette(params: ThemeParameters): GeneratedPalette {
  const {
    baseColor,
    hueSpread,
    darkenLightenFactor,
    saturationFactor,
    isDarkMode,
  } = params;
  // A value outside the HarmonyMode union (persisted/imported theme data,
  // an untyped caller) behaves exactly like the shared default.
  const harmonyMode: HarmonyMode =
    typeof params.harmonyMode === 'string' &&
    Object.prototype.hasOwnProperty.call(HARMONY_MODE_SET, params.harmonyMode)
      ? params.harmonyMode
      : defaultParameters.harmonyMode;

  // Apply saturation and value adjustments to the base color
  let base = adjustSaturation(baseColor, saturationFactor);
  base = applyDarkenLighten(base, darkenLightenFactor);

  // The three base surfaces depend only on the base color, so they are
  // resolved up front: the CVD modes need bgSurface to generate the subtheme
  // mains their roles must stay apart from.
  const bgPrimary = isDarkMode ? normalizeHSV({ h: base.h, s: 25, v: 6 }) : normalizeHSV({ h: base.h, s: 4, v: 98 });
  const bgSurface = isDarkMode ? normalizeHSV({ h: base.h, s: 20, v: 11 }) : normalizeHSV({ h: base.h, s: 6, v: 100 });
  const bgContainer = isDarkMode ? normalizeHSV({ h: base.h, s: 18, v: 16 }) : normalizeHSV({ h: base.h, s: 8, v: 94 });

  let primary: HSVColor;
  let secondary: HSVColor;
  let accent: HSVColor;
  let quaternary: HSVColor;
  let subThemes: GeneratedPalette['subThemes'];

  switch (harmonyMode) {
    case 'monochromatic':
      primary = base;
      secondary = normalizeHSV({ ...base, v: Math.max(10, base.v * 0.7) });
      accent = normalizeHSV({ ...base, s: Math.min(100, base.s * 1.4), v: Math.min(100, base.v * 1.2) });
      // Same hue as the other three (monochromatic has none to spare) — a
      // 4th tint variant: notably lighter and softer than accent, rounding
      // out the shade/tint range primary/secondary/accent don't cover.
      quaternary = normalizeHSV({ ...base, s: Math.max(5, base.s * 0.3), v: Math.min(100, base.v * 1.3) });
      break;

    case 'analogous':
      primary = base;
      secondary = shiftHue(base, -hueSpread);
      accent = shiftHue(base, hueSpread);
      // The direct complement (180°) — "analogous + a complementary pop
      // accent" is a standard extension of a 3-hue analogous scheme, giving
      // a 4th color that contrasts with the other three instead of
      // extending the same narrow hue run further.
      quaternary = shiftHue(base, 180);
      break;

    case 'split-complementary':
      primary = base;
      secondary = shiftHue(base, 180 - hueSpread);
      accent = shiftHue(base, 180 + hueSpread);
      // The exact complement itself — split-complementary normally uses
      // only the two hues flanking it; adding the complement gives a 4th,
      // distinct "true opposite" punch color the other three don't cover.
      quaternary = shiftHue(base, 180);
      break;

    case 'triadic':
      primary = base;
      secondary = shiftHue(base, 120);
      accent = shiftHue(base, 240);
      // Triadic's own hues are already evenly spaced (0/120/240) with no
      // room for a 4th evenly-spaced point — the standard way to extend a
      // triadic scheme to 4 colors is adding the base's direct complement
      // (180°) as an accent, distinct from all three existing points.
      quaternary = shiftHue(base, 180);
      break;

    case 'tetradic':
      primary = base;
      secondary = shiftHue(base, hueSpread);
      accent = shiftHue(base, 180);
      // Completes the classic "rectangle" tetradic scheme (base,
      // base+spread, base+180, base+180+spread) — previously this mode
      // only ever produced 3 of its own 4 defining hues.
      quaternary = shiftHue(base, 180 + hueSpread);
      break;

    case 'protan-safe':
    case 'deutan-safe':
    case 'tritan-safe': {
      const kind = CVD_KIND[harmonyMode];
      const offsets = CVD_SUBTHEME_HUE_OFFSET[harmonyMode];
      const floored: HSVColor = {
        h: base.h,
        s: Math.max(base.s, CVD_SUBTHEME_S_FLOOR),
        v: Math.max(base.v, CVD_SUBTHEME_V_FLOOR),
      };
      const sub = (name: SubthemeName) =>
        generateMonochromaticSubTheme(SUBTHEME_ANCHOR_HUE[name] + offsets[name], floored, bgSurface, isDarkMode);
      subThemes = { error: sub('error'), success: sub('success'), warning: sub('warning'), info: sub('info') };
      [primary, secondary, accent, quaternary] = pickCvdRoles(
        base,
        kind,
        Object.values(subThemes).map((g) => g.main)
      );
      break;
    }
  }

  // The text/icon colors for content filled directly on top of each of the
  // four hue-based colors above (a primary-filled Button's own label), the
  // neutral text/border/scrollbar tones and the contrast solves are derived in
  // CSS from these literals (see paletteToCSSVariables), not stored here.
  const focusRing: HSVColor = isDarkMode
    ? normalizeHSV({ h: primary.h, s: Math.max(80, primary.s), v: Math.min(100, primary.v * 1.1) })
    : normalizeHSV({ h: primary.h, s: Math.max(60, primary.s), v: Math.max(50, primary.v) });

  // See primaryReadable's own doc comment on GeneratedPalette -- computed
  // here (not alongside primaryText above) because it needs bgSurface,
  // which isn't resolved yet at that point.
  // Checked against two backgrounds: the plain container surface, and the
  // soft tint colorVariant.ts paints (12% of the identity color mixed into
  // the surface), which in dark mode is lighter than the container and so
  // the harder case. Solved against both in one pass (see
  // ensureRenderedWCAGContrast on why not one after the other).
  const readableOn = (color: HSVColor) =>
    ensureRenderedWCAGContrast(color, [bgContainer, mixHSVInSRGB(color, bgSurface, 12)], 4.5, isDarkMode);
  const primaryReadable = readableOn(primary);
  const secondaryReadable = readableOn(secondary);

  // Monochromatic Subthemes carrying base SV axes with WCAG compliance
  // (The CVD modes already generated theirs in the switch above.)
  subThemes ??= {
    error: generateMonochromaticSubTheme(0, base, bgSurface, isDarkMode), // Red (0°)
    success: generateMonochromaticSubTheme(140, base, bgSurface, isDarkMode), // Green (140°)
    warning: generateMonochromaticSubTheme(38, base, bgSurface, isDarkMode), // Amber (38°)
    info: generateMonochromaticSubTheme(210, base, bgSurface, isDarkMode), // Blue (210°)
  };

  return {
    base,
    primary,
    secondary,
    accent,
    quaternary,
    primaryReadable,
    secondaryReadable,
    bgPrimary,
    bgSurface,
    bgContainer,
    focusRing,
    subThemes,
  };
}

/**
 * Fixed 8-slot categorical palette for chart series identity — deliberately
 * NOT derived from `generateHarmonyPalette`'s base/harmonyMode the way
 * primary/secondary/accent/quaternary are. Those four can legitimately
 * collapse onto the same hue (e.g. `harmonyMode: 'monochromatic'` is
 * *defined* as one hue at different S/V), which would silently break a
 * chart's colorblind-safe series separation the moment a consumer picked
 * that harmony mode. Charts need slots whose separation holds regardless of
 * the active theme, so — same precedent as `subThemes` below being fixed
 * hue anchors rather than harmony-derived — this is a second, independent
 * fixed anchor set: the validated default palette from the toolkit's own
 * dataviz color-formula method (8 hues, fixed order, adjacent-pair CVD
 * ΔE ≥ 8 / normal-vision ΔE ≥ 15 in both modes). Never reorder or
 * regenerate per-theme; the order itself is the safety mechanism.
 */
// Each variable name is written as a fully static string literal (never a
// loop or template literal) — scripts/lib/extract.js's manifest scanner
// finds CSS variable names via a raw-text regex over the source, and
// deliberately excludes anything followed by a trailing `-` to avoid
// catching a truncated template-literal prefix (`--ai-margin-${key}`, see
// that file's own comment). A computed key here would be invisible to the
// manifest for the same reason. Same convention as getMarginVariables in
// this directory's margin.ts.
const CHART_SERIES_LIGHT: Record<string, string> = {
  '--ai-chart-series-1': '#2a78d6', // blue
  '--ai-chart-series-2': '#eb6834', // orange
  '--ai-chart-series-3': '#1baf7a', // aqua
  '--ai-chart-series-4': '#eda100', // yellow
  '--ai-chart-series-5': '#ee6393', // magenta (re-stepped from #e87ba4: tritan adjacent dE to amber was 5.83, now 10.47)
  '--ai-chart-series-6': '#008300', // green
  '--ai-chart-series-7': '#4a3aa7', // violet
  '--ai-chart-series-8': '#e34948', // red
};

const CHART_SERIES_DARK: Record<string, string> = {
  '--ai-chart-series-1': '#3987e5', // blue
  '--ai-chart-series-2': '#d95926', // orange
  '--ai-chart-series-3': '#199e70', // aqua
  '--ai-chart-series-4': '#c98500', // yellow
  '--ai-chart-series-5': '#d55181', // magenta
  '--ai-chart-series-6': '#008300', // green
  '--ai-chart-series-7': '#9085e9', // violet
  '--ai-chart-series-8': '#e66767', // red
};

type Tone = { s: number; v: number };

// The starting tones of primary and secondary neutral text, shared by
// --ai-color-text/-muted and the surface level texts.
const TEXT_TONE_PRIMARY: Record<'light' | 'dark', Tone> = { light: { s: 20, v: 12 }, dark: { s: 4, v: 96 } };
export const TEXT_TONE_SECONDARY: Record<'light' | 'dark', Tone> = { light: { s: 15, v: 45 }, dark: { s: 10, v: 72 } };

// Surface level backgrounds (#1253), HSV saturation/value for levels 0 (page) to 3, at the base hue.
const SURFACE_TONES: Record<Size3, Record<'light' | 'dark', readonly [Tone, Tone, Tone, Tone]>> = {
  sm: {
    light: [{ s: 4, v: 99 }, { s: 5, v: 96.5 }, { s: 6, v: 94 }, { s: 7, v: 91.5 }],
    dark: [{ s: 25, v: 6 }, { s: 22, v: 10 }, { s: 20, v: 13 }, { s: 18, v: 16 }],
  },
  md: {
    light: [{ s: 4, v: 99 }, { s: 6, v: 95.5 }, { s: 8, v: 92 }, { s: 10, v: 88.5 }],
    dark: [{ s: 25, v: 6 }, { s: 21, v: 11 }, { s: 19, v: 15 }, { s: 17, v: 19 }],
  },
  lg: {
    light: [{ s: 4, v: 99 }, { s: 8, v: 93 }, { s: 12, v: 87 }, { s: 16, v: 81 }],
    dark: [{ s: 25, v: 6 }, { s: 22, v: 13 }, { s: 20, v: 20 }, { s: 18, v: 27 }],
  },
};

/** The surface level variables: each level's background, and both texts solved in CSS against that level. */
function surfaceVariables(
  baseHue: number,
  hueLeaf: (tone: Tone) => string,
  isDarkMode: boolean,
  surfaceContrast: unknown
): Record<string, string> {
  const mode = isDarkMode ? 'dark' : 'light';
  const level = (tone: Tone, lumRef: string) => ({
    lum: lumValue(getRenderedLuminance({ h: baseHue, ...tone })),
    bg: hueLeaf(tone),
    text: solveContrast(isDarkMode, hueLeaf(TEXT_TONE_PRIMARY[mode]), lumRef, solveRatio(4.5)),
    muted: solveContrast(isDarkMode, hueLeaf(TEXT_TONE_SECONDARY[mode]), lumRef, solveRatio(4.5)),
  });
  const [t0, t1, t2, t3] = SURFACE_TONES[resolveSurfaceContrast(surfaceContrast)][mode];
  const s0 = level(t0, 'var(--ai-lum-surface-0)');
  const s1 = level(t1, 'var(--ai-lum-surface-1)');
  const s2 = level(t2, 'var(--ai-lum-surface-2)');
  const s3 = level(t3, 'var(--ai-lum-surface-3)');
  // Static string literals on purpose: the manifest scanner reads names from source text.
  return {
    '--ai-lum-surface-0': s0.lum,
    '--ai-color-surface-0': s0.bg,
    '--ai-color-on-surface-0': s0.text,
    '--ai-color-on-surface-0-muted': s0.muted,
    '--ai-lum-surface-1': s1.lum,
    '--ai-color-surface-1': s1.bg,
    '--ai-color-on-surface-1': s1.text,
    '--ai-color-on-surface-1-muted': s1.muted,
    '--ai-lum-surface-2': s2.lum,
    '--ai-color-surface-2': s2.bg,
    '--ai-color-on-surface-2': s2.text,
    '--ai-color-on-surface-2-muted': s2.muted,
    '--ai-lum-surface-3': s3.lum,
    '--ai-color-surface-3': s3.bg,
    '--ai-color-on-surface-3': s3.text,
    '--ai-color-on-surface-3-muted': s3.muted,
  };
}

/**
 * Converts a generated palette into a map of CSS custom property names and CSS color/size values.
 */
export function paletteToCSSVariables(
  palette: GeneratedPalette,
  paddingMode: PaddingMode = 'md',
  cornerRadiusMode: CornerRadiusMode = 'md',
  marginMode: MarginMode = 'md',
  isDarkMode: boolean = false,
  surfaceContrast?: Size3
): Record<string, string> {
  const chartSeriesVars = isDarkMode ? CHART_SERIES_DARK : CHART_SERIES_LIGHT;
  const paddingVars = getPaddingVariables(paddingMode);
  const marginVars = getMarginVariables(marginMode);
  const radiusVars = getRadiusVariables(cornerRadiusMode);
  // A neutral tinted with the theme's base hue, via the shared hue variable.
  // S and L are what hsvToCSS prints for the same HSV, so it paints identically.
  const hueLeaf = ({ s, v }: { s: number; v: number }) => {
    const hsl = hsvToHslPercents({ h: palette.base.h, s, v });
    return `hsl(var(--ai-hue-base) ${hsl.s}% ${hsl.l}%)`;
  };

  return {
    // Fixed (not mode-driven, unlike padding/margin/radius above) — exists
    // so every component's font-weight literal can read from one named
    // scale instead of repeating the bare number, and so a consuming app
    // can retint all of them at once via a single global CSS override
    // without touching component source.
    '--ai-font-weight-normal': '400',
    '--ai-font-weight-medium': '500',
    '--ai-font-weight-semibold': '600',
    '--ai-font-weight-bold': '700',
    '--ai-font-weight-black': '900',
    ...paddingVars,
    ...marginVars,
    ...radiusVars,
    // Issue #1185: the neutral leaves share one hue variable, and the contrast
    // solves are CSS expressions over rendered-luminance numbers handed over
    // below (CSS cannot read one color's luminance into another's expression).
    '--ai-hue-base': String(Math.round(palette.base.h)),
    '--ai-lum-surface-container': lumValue(getRenderedLuminance(palette.bgContainer)),
    '--ai-lum-error-bg': lumValue(getRenderedLuminance(palette.subThemes.error.bg)),
    '--ai-lum-success-bg': lumValue(getRenderedLuminance(palette.subThemes.success.bg)),
    '--ai-lum-warning-bg': lumValue(getRenderedLuminance(palette.subThemes.warning.bg)),
    '--ai-lum-info-bg': lumValue(getRenderedLuminance(palette.subThemes.info.bg)),

    '--ai-color-base': hsvToCSS(palette.base),
    '--ai-color-primary': hsvToCSS(palette.primary),
    '--ai-color-on-primary': blackOrWhiteOn('var(--ai-color-primary)', lumValue(getRenderedLuminance(palette.primary))),
    '--ai-color-primary-readable': hsvToCSS(palette.primaryReadable),
    '--ai-color-secondary': hsvToCSS(palette.secondary),
    '--ai-color-on-secondary': blackOrWhiteOn('var(--ai-color-secondary)', lumValue(getRenderedLuminance(palette.secondary))),
    '--ai-color-secondary-readable': hsvToCSS(palette.secondaryReadable),
    '--ai-color-accent': hsvToCSS(palette.accent),
    '--ai-color-on-accent': blackOrWhiteOn('var(--ai-color-accent)', lumValue(getRenderedLuminance(palette.accent))),
    '--ai-color-quaternary': hsvToCSS(palette.quaternary),
    '--ai-color-on-quaternary': blackOrWhiteOn('var(--ai-color-quaternary)', lumValue(getRenderedLuminance(palette.quaternary))),

    '--ai-color-bg': hueLeaf(isDarkMode ? { s: 25, v: 6 } : { s: 4, v: 98 }),
    '--ai-color-surface': hueLeaf(isDarkMode ? { s: 20, v: 11 } : { s: 6, v: 100 }),
    '--ai-color-surface-container': hueLeaf(isDarkMode ? { s: 18, v: 16 } : { s: 8, v: 94 }),

    '--ai-color-text': hueLeaf(TEXT_TONE_PRIMARY[isDarkMode ? 'dark' : 'light']),
    // Solved against bgContainer, the darkest (dark mode) / lightest (light
    // mode) of the three surfaces relative to this text's tone, so passing
    // there guarantees the other two surfaces clear the same ratio too.
    '--ai-color-text-muted': solveContrast(
      isDarkMode,
      hueLeaf(TEXT_TONE_SECONDARY[isDarkMode ? 'dark' : 'light']),
      'var(--ai-lum-surface-container)',
      solveRatio(4.5)
    ),
    ...surfaceVariables(palette.base.h, hueLeaf, isDarkMode, surfaceContrast),
    '--ai-color-border': hueLeaf(isDarkMode ? { s: 25, v: 22 } : { s: 12, v: 85 }),
    '--ai-color-focus-ring': hsvToCSS(palette.focusRing),
    // Issue #353 -- the thumb is a neutral, grabbable gray tinted with the
    // base hue, more visible than the border; the track is exactly a recessed
    // container surface, so it reuses bgContainer rather than a tone of its own.
    '--ai-color-scrollbar-thumb': hueLeaf(isDarkMode ? { s: 20, v: 35 } : { s: 15, v: 70 }),
    '--ai-color-scrollbar-track': 'var(--ai-color-surface-container)',

    // Subthemes (Monochromatic schemes carrying base SV with WCAG compliance)
    '--ai-color-error': hsvToCSS(palette.subThemes.error.main),
    '--ai-color-error-bg': hsvToCSS(palette.subThemes.error.bg),
    '--ai-color-error-border': hsvToCSS(palette.subThemes.error.border),
    '--ai-color-error-text': solveContrast(isDarkMode, hsvToCSS(palette.subThemes.error.textSeed), 'var(--ai-lum-error-bg)', solveRatio(4.5)),
    '--ai-color-on-error': blackOrWhiteOn('var(--ai-color-error)', lumValue(getRenderedLuminance(palette.subThemes.error.main))),

    '--ai-color-success': hsvToCSS(palette.subThemes.success.main),
    '--ai-color-success-bg': hsvToCSS(palette.subThemes.success.bg),
    '--ai-color-success-border': hsvToCSS(palette.subThemes.success.border),
    '--ai-color-success-text': solveContrast(isDarkMode, hsvToCSS(palette.subThemes.success.textSeed), 'var(--ai-lum-success-bg)', solveRatio(4.5)),
    '--ai-color-on-success': blackOrWhiteOn('var(--ai-color-success)', lumValue(getRenderedLuminance(palette.subThemes.success.main))),

    '--ai-color-warning': hsvToCSS(palette.subThemes.warning.main),
    '--ai-color-warning-bg': hsvToCSS(palette.subThemes.warning.bg),
    '--ai-color-warning-border': hsvToCSS(palette.subThemes.warning.border),
    '--ai-color-warning-text': solveContrast(isDarkMode, hsvToCSS(palette.subThemes.warning.textSeed), 'var(--ai-lum-warning-bg)', solveRatio(4.5)),
    '--ai-color-on-warning': blackOrWhiteOn('var(--ai-color-warning)', lumValue(getRenderedLuminance(palette.subThemes.warning.main))),

    '--ai-color-info': hsvToCSS(palette.subThemes.info.main),
    '--ai-color-info-bg': hsvToCSS(palette.subThemes.info.bg),
    '--ai-color-info-border': hsvToCSS(palette.subThemes.info.border),
    '--ai-color-info-text': solveContrast(isDarkMode, hsvToCSS(palette.subThemes.info.textSeed), 'var(--ai-lum-info-bg)', solveRatio(4.5)),
    '--ai-color-on-info': blackOrWhiteOn('var(--ai-color-info)', lumValue(getRenderedLuminance(palette.subThemes.info.main))),

    ...chartSeriesVars,
  };
}
