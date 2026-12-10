import { test, expect } from '@playwright/test';
import { generateHarmonyPalette, paletteToCSSVariables, type HarmonyMode } from '../src/theme/harmonies';
import { defaultParameters } from '../src/theme/defaultParameters';
import { paint8, paintCss, type RGB8 } from '../src/__tests__/testUtils/cssEval';

// Issue #1185: the contrast-derived colors are emitted as CSS expressions
// (color(from ... srgb-linear calc(...)), hsl(var(--ai-hue-base) S% L%), var()).
// The unit properties evaluate them with a test-only evaluator; this spec proves
// the evaluator and the real engines agree. For the emitted variable map of a
// theme, each derived variable is applied to a probe element in a real browser and
// the computed color must be within 1 step per 8-bit channel of the evaluator's
// paint. Chromium and WebKit both run it (see playwright.config.ts).
//
// The variables are set on the probe itself, so what is checked is the emitted
// map's own text, independent of whichever theme the demo happens to boot with.

const SUBTHEMES = ['error', 'success', 'warning', 'info'] as const;
const ROLES = ['primary', 'secondary', 'accent', 'quaternary'] as const;
const DERIVED = [
  '--ai-color-bg',
  '--ai-color-surface',
  '--ai-color-surface-container',
  '--ai-color-text',
  '--ai-color-text-muted',
  '--ai-color-border',
  '--ai-color-scrollbar-thumb',
  '--ai-color-scrollbar-track',
  ...ROLES.map((r) => `--ai-color-on-${r}`),
  ...SUBTHEMES.flatMap((n) => [`--ai-color-on-${n}`, `--ai-color-${n}-text`]),
  // Surface levels (#1253): backgrounds and their solved texts, at the default surfaceContrast.
  ...[0, 1, 2, 3].flatMap((n) => [`--ai-color-surface-${n}`, `--ai-color-on-surface-${n}`, `--ai-color-on-surface-${n}-muted`]),
];

// Chromium serializes a computed relative color as `rgb(...)` or `color(srgb r g b)`
// (components 0..1); WebKit may do either. Both reduce to 8-bit channels.
function parseComputed(s: string): RGB8 {
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(s);
  if (rgb) return [Math.round(+rgb[1]), Math.round(+rgb[2]), Math.round(+rgb[3])];
  const srgb = /^color\(srgb\s+([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)/.exec(s);
  if (srgb) return [+srgb[1], +srgb[2], +srgb[3]].map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255)) as RGB8;
  // A computed color(from ... srgb-linear ...) keeps its space: color(srgb-linear r g b [/ a]).
  const lin = /^color\(srgb-linear\s+([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)(?:\s*\/\s*[\d.%]+)?\s*\)/.exec(s);
  if (lin) return paint8([+lin[1], +lin[2], +lin[3]]);
  throw new Error(`unrecognized computed color: ${s}`);
}

const cases: Array<{ mode: HarmonyMode; dark: boolean; base: { h: number; s: number; v: number } }> = [];
for (const dark of [false, true]) {
  cases.push({ mode: 'analogous', dark, base: defaultParameters.baseColor });
  cases.push({ mode: 'protan-safe', dark, base: { h: 28, s: 80, v: 70 } });
  cases.push({ mode: 'tetradic', dark, base: { h: 300, s: 35, v: 95 } });
}

for (const { mode, dark, base } of cases) {
  test(`derived colors agree with the evaluator within 1 step: ${mode}, ${dark ? 'dark' : 'light'}, h=${base.h}`, async ({ page }) => {
    const palette = generateHarmonyPalette({ ...defaultParameters, baseColor: base, harmonyMode: mode, isDarkMode: dark });
    const vars = paletteToCSSVariables(palette, 'md', 'md', 'md', dark);

    await page.goto('/');

    const computed = await page.evaluate(
      ({ map, names }) => {
        const probe = document.createElement('div');
        // The demo animates color changes on every element; a transition would make the
        // computed value lag the one just set. No transition, so reading it is immediate.
        probe.style.setProperty('transition', 'none', 'important');
        document.body.appendChild(probe);
        for (const [k, v] of Object.entries(map)) probe.style.setProperty(k, v);
        const out: Record<string, string> = {};
        for (const n of names) {
          probe.style.color = '';
          probe.style.color = `var(${n})`;
          out[n] = getComputedStyle(probe).color;
        }
        probe.remove();
        return out;
      },
      { map: vars, names: DERIVED }
    );

    for (const name of DERIVED) {
      const want = paintCss(vars[name], vars);
      const got = parseComputed(computed[name]);
      for (let i = 0; i < 3; i++) {
        expect(Math.abs(got[i] - want[i]), `${name} channel ${i}: browser ${got} vs evaluator ${want} (${computed[name]})`).toBeLessThanOrEqual(1);
      }
    }
  });
}
