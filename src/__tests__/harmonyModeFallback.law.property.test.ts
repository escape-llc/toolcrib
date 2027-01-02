/**
 * LAWS.md T37 (issue #1098), owner ruling 2026-12-04: a `harmonyMode` that is
 * not a member of the `HarmonyMode` union must never make
 * `generateHarmonyPalette` or `computeServerThemeCSS` throw, and the output
 * must deep-equal the output for the same inputs with `harmonyMode` replaced by
 * `defaultParameters.harmonyMode`.
 *
 * Oracle: the owner ruling itself, the `HarmonyMode` union's members (read from
 * its type declaration, mirrored in VALID_MODES below) and the exported
 * `defaultParameters`. The expected output is the same function called with the
 * default mode: the law is an equivalence, not a value.
 *
 * Scope: the ruling covers `harmonyMode` ONLY. The owner explicitly does not
 * want a general "any invalid parameter falls back" rule, so nothing here
 * asserts anything about other invalid parameters; they are varied only within
 * their valid types.
 *
 * Non-string modes (undefined, null, 42, {}, ...) are forced past the type with
 * a cast, as a consumer's JSON or untyped call site could supply them.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { generateHarmonyPalette, type HarmonyMode, type ThemeParameters } from '../theme/harmonies';
import { computeServerThemeCSS, defaultParameters } from '../theme/serverThemeCSS';

const VALID_MODES: readonly string[] = ['monochromatic', 'analogous', 'split-complementary', 'triadic', 'tetradic'];

const nearMisses = [
  'Analogous', 'ANALOGOUS', 'triadic ', ' triadic', '', ' ', '__proto__', 'constructor', 'toString',
  'hasOwnProperty', 'valueOf', 'split_complementary', 'splitcomplementary', 'complementary',
  'square', 'tetradic\n', 'monochromatic\0', 'default', 'undefined', 'null',
];

const invalidString: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom(...nearMisses),
  fc.string(),
  fc.constantFrom(...VALID_MODES).chain((m) =>
    fc.oneof(
      fc.constant(m + 'x'),
      fc.constant(m.toUpperCase()),
      fc.constant(m.slice(1)),
      fc.constant(' ' + m),
    ),
  ),
).filter((s) => !VALID_MODES.includes(s));

// Forced past the type on purpose (see header).
const invalidNonString: fc.Arbitrary<unknown> = fc.constantFrom<unknown>(
  undefined, null, 42, 0, NaN, true, false, {}, [], ['triadic'], Symbol.iterator,
);

const invalidMode: fc.Arbitrary<unknown> = fc.oneof(invalidString, invalidNonString);

const otherParams = fc.record({
  baseColor: fc.record({
    h: fc.double({ min: 0, max: 359.99, noNaN: true }),
    s: fc.integer({ min: 0, max: 100 }),
    v: fc.integer({ min: 0, max: 100 }),
  }),
  hueSpread: fc.integer({ min: 0, max: 180 }),
  darkenLightenFactor: fc.double({ min: 0.5, max: 1.5, noNaN: true }),
  saturationFactor: fc.double({ min: 0.5, max: 1.5, noNaN: true }),
  isDarkMode: fc.boolean(),
  paddingMode: fc.constantFrom('none', 'xs', 'sm', 'md', 'lg', 'xl'),
  cornerRadiusMode: fc.constantFrom('none', 'xs', 'sm', 'md', 'lg', 'xl'),
});

const runs = { seed: 37, numRuns: 300 };

describe('LAWS.md T37 -- an unknown harmonyMode falls back to the default mode', () => {
  it('generateHarmonyPalette never throws and equals the default-mode palette', async () => {
    await fc.assert(
      fc.property(otherParams, invalidMode, (rest, mode) => {
        const withDefault = { ...defaultParameters, ...rest } as ThemeParameters;
        const expected = generateHarmonyPalette({ ...withDefault, harmonyMode: defaultParameters.harmonyMode });
        let actual;
        expect(() => {
          actual = generateHarmonyPalette({ ...withDefault, harmonyMode: mode as HarmonyMode });
        }, `harmonyMode=${String(typeof mode === 'symbol' ? 'symbol' : JSON.stringify(mode))}`).not.toThrow();
        expect(actual).toEqual(expected);
        return true;
      }),
      runs,
    );
  });

  it('computeServerThemeCSS never throws and equals the default-mode output', async () => {
    await fc.assert(
      fc.property(otherParams, invalidMode, (rest, mode) => {
        const expected = computeServerThemeCSS({ ...rest, harmonyMode: defaultParameters.harmonyMode } as never);
        let actual;
        expect(() => {
          actual = computeServerThemeCSS({ ...rest, harmonyMode: mode as HarmonyMode } as never);
        }, `harmonyMode=${String(typeof mode === 'symbol' ? 'symbol' : JSON.stringify(mode))}`).not.toThrow();
        expect(actual).toEqual(expected);
        return true;
      }),
      runs,
    );
  });

  it('self-test: the generator never yields a valid mode, and valid modes differ from the default', async () => {
    await fc.assert(
      fc.property(invalidString, (s) => !VALID_MODES.includes(s)),
      { seed: 37, numRuns: 200 },
    );
    // If every mode produced the same palette the equivalence would be vacuous.
    const base = { ...defaultParameters } as ThemeParameters;
    const pal = (m: HarmonyMode) => JSON.stringify(generateHarmonyPalette({ ...base, harmonyMode: m }));
    expect(pal('tetradic')).not.toEqual(pal('analogous'));
  });
});
