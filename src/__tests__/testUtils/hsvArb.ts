import * as fc from 'fast-check';

/**
 * A finite double in [min, max] that is spread across the whole range.
 *
 * `fc.double({ min, max })` alone is heavily biased toward the range ends and
 * toward tiny magnitudes: measured, only 16 of 20000 hues landed in 60..120
 * (issue #1076 / #1106). A property over h/s/v that only sees the edges can miss
 * a wrong branch in the middle (a swapped HSV sextant, say). So mix a uniform
 * generator (integers scaled to millionths of the range) at weight 4 with the
 * edge-biased doubles at weight 1, the same mix `hsvConversions.law.property.test.ts`
 * uses for whole HSV colors.
 */
export function mixedDouble(min: number, max: number): fc.Arbitrary<number> {
  const STEPS = 1_000_000;
  // noBias: fc.integer on its own also leans toward small values and the ends.
  const uniform = fc.noBias(fc.integer({ min: 0, max: STEPS })).map((n) => min + ((max - min) * n) / STEPS);
  const edgeBiased = fc.double({ min, max, noNaN: true, noDefaultInfinity: true });
  return fc.oneof({ arbitrary: uniform, weight: 4 }, { arbitrary: edgeBiased, weight: 1 });
}
