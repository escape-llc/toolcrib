// Issue #1262: the input grid every contrast-domain law (T50-T56) runs over, and the root-token
// checks too. From the contract: hues 0-330 step 30 at (s,v) = (76,96), (90,60), (30,90), plus
// `defaultParameters.baseColor`, x every harmony mode x light/dark x surfaceContrast sm/md/lg.
// It only calls the existing exported palette functions, so it works before and after #1262.

import {
  generateHarmonyPalette,
  paletteToCSSVariables,
  type GeneratedPalette,
  type ThemeParameters,
} from '../../theme/harmonies';
import { defaultParameters } from '../../theme/defaultParameters';
import { type Size3 } from '../../theme/scale';
import { HARMONY_MODES, SURFACE_CONTRASTS } from './themeEmission';

const SV_PAIRS = [[76, 96], [90, 60], [30, 90]] as const;
export interface BaseColor { h: number; s: number; v: number }

/** Hues 0-330 step 30 at three (s,v) pairs, plus `defaultParameters.baseColor`: 37 colors. */
export function gridBaseColors(): BaseColor[] {
  const out: BaseColor[] = [];
  for (let h = 0; h < 360; h += 30) for (const [s, v] of SV_PAIRS) out.push({ h, s, v });
  out.push({ ...defaultParameters.baseColor });
  return out;
}

export interface Theme {
  id: string;
  params: ThemeParameters & { surfaceContrast: Size3 };
  palette: GeneratedPalette;
  isDarkMode: boolean;
  surfaceContrast: Size3;
  /** The root map `paletteToCSSVariables` returns (the domains' backgrounds come from it). */
  root: Record<string, string>;
}

export function makeTheme(
  baseColor: BaseColor,
  harmonyMode: ThemeParameters['harmonyMode'],
  isDarkMode: boolean,
  surfaceContrast: Size3
): Theme {
  const params = { ...defaultParameters, baseColor: { ...baseColor }, harmonyMode, isDarkMode, surfaceContrast };
  const palette = generateHarmonyPalette(params);
  return {
    id: `h${baseColor.h} s${baseColor.s} v${baseColor.v}|${harmonyMode}|${isDarkMode ? 'dark' : 'light'}|${surfaceContrast}`,
    params,
    palette,
    isDarkMode,
    surfaceContrast,
    root: paletteToCSSVariables(palette, 'md', 'md', 'md', isDarkMode, surfaceContrast),
  };
}

/** The full grid: 37 colors x 8 harmony modes x light/dark x sm/md/lg = 1776 themes. `stride` thins it deterministically. */
export function* gridThemes(stride = 1): Generator<Theme> {
  let i = 0;
  for (const baseColor of gridBaseColors()) {
    for (const harmonyMode of HARMONY_MODES) {
      for (const isDarkMode of [false, true]) {
        for (const surfaceContrast of SURFACE_CONTRASTS) {
          if (i++ % stride === 0) yield makeTheme(baseColor, harmonyMode, isDarkMode, surfaceContrast);
        }
      }
    }
  }
}

export const GRID_SIZE = 37 * 8 * 2 * 3;
