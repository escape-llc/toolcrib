// Collects everything the theme emits, over a fixed set of inputs, into one plain
// JSON-able object (kit:theme-emission-collector). Issue #1255 used it twice: once on
// main 3357709 to write a frozen rename oracle, and by `tokenRename.law.test.ts` to
// compare against it. That oracle and the rename isomorphism (law R1) were retired
// by #1262, which intentionally changes emitted values; what remains is the
// collector, used for the rename's post-conditions.
// It only calls exported theme functions; it never reads their internals.

import {
  generateHarmonyPalette,
  paletteToCSSVariables,
  type HarmonyMode,
  type ThemeParameters,
} from '../../theme/harmonies';
import { computeServerThemeCSS, defaultParameters } from '../../theme/serverThemeCSS';
import { scaleInitialValuesCSS, type Size3 } from '../../theme/scale';
import { getAnimationVariables, defaultAnimationState, type AnimationSliceState } from '../../theme/animation';
import { setTo } from '../../theme/patchAlgebra';
import { getTypographyVariables, type TypographySliceState, type FontFamilyPreset, type MonoFamilyPreset } from '../../theme/typography';
import { resolveBaseMode } from '../../theme/responsive';

// The Record keyed by the exported HarmonyMode union makes tsc fail if a mode is
// added or removed and this list is not updated.
const HARMONY_MODE_RECORD: Record<HarmonyMode, true> = {
  monochromatic: true,
  analogous: true,
  'split-complementary': true,
  triadic: true,
  tetradic: true,
  'protan-safe': true,
  'deutan-safe': true,
  'tritan-safe': true,
};
export const HARMONY_MODES = Object.keys(HARMONY_MODE_RECORD) as HarmonyMode[];

export const SURFACE_CONTRASTS: readonly Size3[] = ['sm', 'md', 'lg'];

export const BASE_COLORS = {
  dark: { h: 240, s: 60, v: 20 },
  light: { h: 50, s: 20, v: 98 },
  saturated: { h: 0, s: 100, v: 100 },
  nearGray: { h: 200, s: 3, v: 50 },
} as const;

export const MODES = [false, true] as const;

export interface EmissionInput {
  id: string;
  params: ThemeParameters & { surfaceContrast: Size3 };
}

/** Full cross product: base color x mode x harmony x surfaceContrast. */
export function emissionInputs(): EmissionInput[] {
  const out: EmissionInput[] = [];
  for (const [colorName, baseColor] of Object.entries(BASE_COLORS)) {
    for (const isDarkMode of MODES) {
      for (const harmonyMode of HARMONY_MODES) {
        for (const surfaceContrast of SURFACE_CONTRASTS) {
          out.push({
            id: `${colorName}|${isDarkMode ? 'dark' : 'light'}|${harmonyMode}|${surfaceContrast}`,
            params: { ...defaultParameters, baseColor: { ...baseColor }, isDarkMode, harmonyMode, surfaceContrast },
          });
        }
      }
    }
  }
  return out;
}

const motionState = (over: Partial<AnimationSliceState['motion']>): AnimationSliceState => ({
  ...defaultAnimationState,
  motion: { ...defaultAnimationState.motion, ...over },
});

export const ANIMATION_STATES: Record<string, AnimationSliceState> = {
  default: motionState({ preset: 'smooth', speed: 1.0, enableHoverEffects: true, reducedMotion: 'auto' }),
  spring: motionState({ preset: 'spring', speed: 0.5, enableHoverEffects: false, reducedMotion: 'never' }),
  none: motionState({ preset: 'none', speed: 2.0, enableHoverEffects: true, reducedMotion: 'always' }),
};

// #1308 step 7, batch 9a: typography is grouped; the families are choices (`{ family }`), the master font size and the line height
// numbers (`{ value }`). The values are the ones the flat states held.
const typo = (fontFamily: FontFamilyPreset, monoFamily: MonoFamilyPreset, masterFontSize: number, baseLineHeight: number): TypographySliceState => ({
  fontFamily: { family: fontFamily },
  monoFamily: { family: monoFamily },
  masterFontSize: { value: masterFontSize },
  baseLineHeight: { value: baseLineHeight },
});

export const TYPOGRAPHY_STATES: Record<string, TypographySliceState> = {
  default: typo('system', 'system', 16, 1.5),
  custom: typo('serif', 'courier', 20, 1.8),
  mono: typo('monospace', 'fira', 12, 1.2),
};

/** Slice-state overrides passed to computeServerThemeCSS for the one non-default server input (a grouped slice takes patches). */
const SERVER_SLICE_OVERRIDE = {
  typography: {
    fontFamily: setTo(TYPOGRAPHY_STATES.custom.fontFamily),
    monoFamily: setTo(TYPOGRAPHY_STATES.custom.monoFamily),
    masterFontSize: setTo(TYPOGRAPHY_STATES.custom.masterFontSize),
    baseLineHeight: setTo(TYPOGRAPHY_STATES.custom.baseLineHeight),
  },
  animation: { motion: setTo(ANIMATION_STATES.spring.motion) },
} as never;

export interface ServerEmission {
  rootVariables: Record<string, string>;
  /** The whole root sheet, `@media` blocks included (#1308 A10: the responsive and extent tiers live here). */
  rootVariablesCSS: string;
  typographyCSS: string;
  linkCSS: string;
  keyframesCSS: string;
  transitionsCSS: string;
  livingColorCSS: string;
  scrollbarCSS: string;
  /** #1262: the `[data-ai-domain]` rules. */
  contrastDomainsCSS: string;
}

export interface EmissionDump {
  meta: { source: string; inputCount: number; note: string };
  palette: Record<string, Record<string, string>>;
  server: Record<string, ServerEmission>;
  serverSliceOverride: ServerEmission;
  scaleInitialValuesCSS: string;
  animation: Record<string, Record<string, string>>;
  typography: Record<string, Record<string, string>>;
}

/**
 * Parses the base rule of a root sheet (`:root {\n  --a: b;\n ... }`) into a name->value map: the values at the
 * default point of the environment. The sheet's `@media` blocks (#1308 A10) follow the base rule and are not
 * read. Throws when it finds nothing.
 */
export function parseRootDeclarations(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of css.split('\n')) {
    if (line.startsWith('@media')) break;
    const m = /^\s*(--[\w-]+):\s*(.*);\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  if (Object.keys(out).length === 0) throw new Error('parseRootDeclarations: no declarations found');
  return out;
}

function toServerEmission(css: ReturnType<typeof computeServerThemeCSS>): ServerEmission {
  return {
    rootVariables: parseRootDeclarations(css.rootVariablesCSS),
    rootVariablesCSS: css.rootVariablesCSS,
    typographyCSS: css.typographyCSS,
    linkCSS: css.linkCSS,
    keyframesCSS: css.keyframesCSS,
    transitionsCSS: css.transitionsCSS,
    livingColorCSS: css.livingColorCSS,
    scrollbarCSS: css.scrollbarCSS,
    contrastDomainsCSS: (css as unknown as { contrastDomainsCSS: string }).contrastDomainsCSS,
  };
}

export function emitAll(source: string): EmissionDump {
  const inputs = emissionInputs();
  const palette: EmissionDump['palette'] = {};
  const server: EmissionDump['server'] = {};
  for (const { id, params } of inputs) {
    const pal = generateHarmonyPalette(params);
    palette[id] = paletteToCSSVariables(
      pal,
      resolveBaseMode(params.paddingMode),
      resolveBaseMode(params.cornerRadiusMode),
      resolveBaseMode(params.marginMode || 'md'),
      params.isDarkMode,
      params.surfaceContrast
    );
    server[id] = toServerEmission(computeServerThemeCSS(params));
  }
  const animation: EmissionDump['animation'] = {};
  for (const [k, s] of Object.entries(ANIMATION_STATES)) animation[k] = { ...getAnimationVariables(s) };
  const typography: EmissionDump['typography'] = {};
  for (const [k, s] of Object.entries(TYPOGRAPHY_STATES)) typography[k] = { ...getTypographyVariables(s) };
  const dump: EmissionDump = {
    meta: {
      source,
      inputCount: inputs.length,
      note: 'Name->value dump of everything the theme emits; see themeEmission.ts',
    },
    palette,
    server,
    serverSliceOverride: toServerEmission(
      computeServerThemeCSS({ ...defaultParameters, isDarkMode: true }, SERVER_SLICE_OVERRIDE)
    ),
    scaleInitialValuesCSS: scaleInitialValuesCSS(),
    animation,
    typography,
  };
  assertNonEmpty(dump);
  return dump;
}

/** Guards against a vacuous dump: every section must hold real content. */
export function assertNonEmpty(dump: EmissionDump): void {
  const need = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`emission dump is empty or incomplete: ${what}`);
  };
  need(Object.keys(dump.palette).length > 0, 'palette');
  need(Object.keys(dump.server).length === Object.keys(dump.palette).length, 'server');
  for (const v of Object.values(dump.palette)) need(Object.keys(v).length > 0, 'palette entry');
  for (const v of Object.values(dump.server)) {
    need(Object.keys(v.rootVariables).length > 0, 'server rootVariables');
    for (const k of ['rootVariablesCSS', 'typographyCSS', 'linkCSS', 'keyframesCSS', 'transitionsCSS', 'livingColorCSS', 'scrollbarCSS'] as const) {
      need(v[k].length > 0, `server.${k}`);
    }
  }
  need(dump.scaleInitialValuesCSS.length > 0, 'scaleInitialValuesCSS');
  for (const v of [...Object.values(dump.animation), ...Object.values(dump.typography)]) {
    need(Object.keys(v).length > 0, 'slice variables');
  }
}
