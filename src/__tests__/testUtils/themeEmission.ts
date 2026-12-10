// Issue #1255 (law R1): collects everything the theme emits, over a fixed set of
// inputs, into one plain JSON-able object. Used twice:
//   - once, on main 3357709, to write the frozen oracle
//     `src/__tests__/fixtures/tokenRenameOracle.json` (see the generator
//     `tokenRenameOracle.generate.test.ts` for the exact procedure), and
//   - by `tokenRename.law.test.ts`, which runs it again against the code under
//     test and compares the result with `rename(oracle)`.
// It only calls exported theme functions; it never reads their internals.

import {
  generateHarmonyPalette,
  paletteToCSSVariables,
  type HarmonyMode,
  type ThemeParameters,
} from '../../theme/harmonies';
import { computeServerThemeCSS, defaultParameters } from '../../theme/serverThemeCSS';
import { scaleInitialValuesCSS, type Size3 } from '../../theme/scale';
import { getAnimationVariables, type AnimationSliceState } from '../../theme/animation';
import { getTypographyVariables, type TypographySliceState } from '../../theme/typography';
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

export const ANIMATION_STATES: Record<string, AnimationSliceState> = {
  default: { preset: 'smooth', speed: 1.0, enableHoverEffects: true, reducedMotion: 'auto' },
  spring: { preset: 'spring', speed: 0.5, enableHoverEffects: false, reducedMotion: 'never' },
  none: { preset: 'none', speed: 2.0, enableHoverEffects: true, reducedMotion: 'always' },
};

export const TYPOGRAPHY_STATES: Record<string, TypographySliceState> = {
  default: { fontFamily: 'system', monoFamily: 'system', masterFontSize: 16, baseLineHeight: 1.5 },
  custom: { fontFamily: 'serif', monoFamily: 'courier', masterFontSize: 20, baseLineHeight: 1.8 },
  mono: { fontFamily: 'monospace', monoFamily: 'fira', masterFontSize: 12, baseLineHeight: 1.2 },
};

/** Slice-state overrides passed to computeServerThemeCSS for the one non-default server input. */
const SERVER_SLICE_OVERRIDE = {
  typography: TYPOGRAPHY_STATES.custom,
  animation: ANIMATION_STATES.spring,
} as never;

export interface ServerEmission {
  rootVariables: Record<string, string>;
  responsiveCSS: string | null;
  extentCSS: string;
  typographyCSS: string;
  linkCSS: string;
  keyframesCSS: string;
  transitionsCSS: string;
  livingColorCSS: string;
  scrollbarCSS: string;
}

/**
 * A set of same-shaped maps stored compactly: `base` is the first map, and each
 * id keeps only the entries that differ from it (`set`) and the base keys it
 * lacks (`removed`). Lossless; `expandDeltas` is the inverse.
 */
export interface DeltaMaps {
  base: Record<string, string>;
  deltas: Record<string, { set: Record<string, string>; removed: string[] }>;
}

export function compressMaps(maps: Record<string, Record<string, string>>): DeltaMaps {
  const ids = Object.keys(maps);
  if (ids.length === 0) throw new Error('compressMaps: nothing to compress');
  const base = maps[ids[0]];
  const deltas: DeltaMaps['deltas'] = {};
  for (const id of ids) {
    const m = maps[id];
    const set: Record<string, string> = {};
    for (const [k, v] of Object.entries(m)) if (base[k] !== v) set[k] = v;
    const removed = Object.keys(base).filter((k) => !(k in m));
    deltas[id] = { set, removed };
  }
  return { base, deltas };
}

export function expandDeltas(d: DeltaMaps): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const [id, { set, removed }] of Object.entries(d.deltas)) {
    const m = { ...d.base, ...set };
    for (const k of removed) delete m[k];
    out[id] = m;
  }
  if (Object.keys(out).length === 0) throw new Error('expandDeltas: nothing to expand');
  return out;
}

const MISSING = '\u0000missing';

/** `ServerEmission` with `rootVariables` held out (stored once, via `DeltaMaps`). */
export type ServerStatics = Omit<ServerEmission, 'rootVariables'>;

/** What is committed in `tokenRenameOracle.json` (compressed). */
export interface EmissionOracle {
  meta: { source: string; inputCount: number; note: string };
  palette: DeltaMaps;
  serverExtrasBase: Record<string, string>;
  serverRootVariables: DeltaMaps;
  serverStatics: ServerStatics;
  serverSliceOverride: ServerEmission;
  scaleInitialValuesCSS: string;
  animation: Record<string, Record<string, string>>;
  typography: Record<string, Record<string, string>>;
}

/**
 * Server root variables = the palette's variables for the same input plus the
 * same slice/scale extras every time. Held as a delta against
 * `{ ...palette[id], ...extrasBase }`, so only real differences are stored.
 */
function serverExtrasBase(d: EmissionDump): Record<string, string> {
  const id0 = Object.keys(d.server)[0];
  const extras: Record<string, string> = {};
  for (const [k, v] of Object.entries(d.server[id0].rootVariables)) {
    if (d.palette[id0][k] !== v) extras[k] = v;
  }
  return extras;
}

export function compressDump(d: EmissionDump): EmissionOracle {
  const extrasBase = serverExtrasBase(d);
  const serverRoot: Record<string, Record<string, string>> = {};
  let serverStatics: ServerStatics | undefined;
  for (const [id, s] of Object.entries(d.server)) {
    const { rootVariables, ...rest } = s;
    // Relative to the expected (palette + extras), so compressMaps sees small deltas.
    const expected = { ...d.palette[id], ...extrasBase };
    const rel: Record<string, string> = {};
    for (const [k, v] of Object.entries(rootVariables)) if (expected[k] !== v) rel[k] = v;
    const missing = Object.keys(expected).filter((k) => !(k in rootVariables));
    for (const k of missing) rel[k] = MISSING;
    serverRoot[id] = rel;
    if (serverStatics && JSON.stringify(serverStatics) !== JSON.stringify(rest)) {
      throw new Error(`server static CSS differs between inputs (${id}); the oracle stores it once`);
    }
    serverStatics = rest;
  }
  return {
    meta: d.meta,
    palette: compressMaps(d.palette),
    serverExtrasBase: extrasBase,
    serverRootVariables: compressMaps(serverRoot),
    serverStatics: serverStatics!,
    serverSliceOverride: d.serverSliceOverride,
    scaleInitialValuesCSS: d.scaleInitialValuesCSS,
    animation: d.animation,
    typography: d.typography,
  };
}

export function expandOracle(o: EmissionOracle): EmissionDump {
  const palette = expandDeltas(o.palette);
  const rel = expandDeltas(o.serverRootVariables);
  const server: Record<string, ServerEmission> = {};
  for (const id of Object.keys(palette)) {
    const m = { ...palette[id], ...o.serverExtrasBase };
    for (const [k, v] of Object.entries(rel[id])) {
      if (v === MISSING) delete m[k];
      else m[k] = v;
    }
    server[id] = { ...o.serverStatics, rootVariables: m };
  }
  const dump: EmissionDump = {
    meta: o.meta,
    palette,
    server,
    serverSliceOverride: o.serverSliceOverride,
    scaleInitialValuesCSS: o.scaleInitialValuesCSS,
    animation: o.animation,
    typography: o.typography,
  };
  assertNonEmpty(dump);
  return dump;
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

/** Parses `:root {\n  --a: b;\n ... }` into a name->value map. Throws when it finds nothing. */
export function parseRootDeclarations(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of css.split('\n')) {
    const m = /^\s*(--[\w-]+):\s*(.*);\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  if (Object.keys(out).length === 0) throw new Error('parseRootDeclarations: no declarations found');
  return out;
}

function toServerEmission(css: ReturnType<typeof computeServerThemeCSS>): ServerEmission {
  return {
    rootVariables: parseRootDeclarations(css.rootVariablesCSS),
    responsiveCSS: css.responsiveCSS,
    extentCSS: css.extentCSS,
    typographyCSS: css.typographyCSS,
    linkCSS: css.linkCSS,
    keyframesCSS: css.keyframesCSS,
    transitionsCSS: css.transitionsCSS,
    livingColorCSS: css.livingColorCSS,
    scrollbarCSS: css.scrollbarCSS,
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
      note: 'Frozen name->value dump of everything the theme emits; see themeEmission.ts and tokenRenameOracle.generate.test.ts',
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
    for (const k of ['typographyCSS', 'linkCSS', 'keyframesCSS', 'transitionsCSS', 'livingColorCSS', 'scrollbarCSS', 'extentCSS'] as const) {
      need(v[k].length > 0, `server.${k}`);
    }
  }
  need(dump.scaleInitialValuesCSS.length > 0, 'scaleInitialValuesCSS');
  for (const v of [...Object.values(dump.animation), ...Object.values(dump.typography)]) {
    need(Object.keys(v).length > 0, 'slice variables');
  }
}
