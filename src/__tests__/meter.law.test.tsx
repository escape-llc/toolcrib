import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Meter } from '../components/Meter/Meter';

// LAWS.md C20 (issue #1087): <Meter> clamps its value to [min, max], keeps
// low <= high after normalization, and puts the value in the optimum /
// suboptimal / even-less-good region exactly as the HTML algorithm does.
//
// Oracle: HTML Living Standard, 4.10.14 "The meter element", written below from
// the spec text (no code under test was read). Quoted steps:
//
//  minimum: the min value, "Otherwise, the minimum is zero."
//  maximum: candidate = max value (Otherwise 1.0). "If the candidate maximum
//    value is greater than or equal to the minimum value, then it is the
//    maximum value. Otherwise, the maximum value is the same as the minimum value."
//  actual value: candidate = value (Otherwise zero). "If the candidate actual
//    value is less than the minimum value, then the actual value is the minimum
//    value. Otherwise, if the candidate actual value is greater than the maximum
//    value, then the actual value is the maximum value."
//  low boundary: candidate = low (Otherwise the minimum value). Less than the
//    minimum -> minimum; greater than the maximum -> maximum.
//  high boundary: candidate = high (Otherwise the maximum value). "If the
//    candidate high boundary is less than the low boundary, then the high
//    boundary is the low boundary. Otherwise, if the candidate high boundary is
//    greater than the maximum value, then the high boundary is the maximum value."
//  optimum point: candidate = optimum (Otherwise the midpoint of minimum and
//    maximum). Clamped to [minimum, maximum].
//  regions: "If the optimum point is equal to the low boundary or the high
//    boundary, or anywhere in between them, then the region between the low and
//    high boundaries of the gauge must be treated as the optimum region, and the
//    low and high parts, if any, as suboptimal." If the optimum point is lower
//    than the low boundary, min..low is optimum, low..high suboptimal and the rest
//    "an even less good region"; if higher than the high boundary, high..max is
//    optimum, low..high suboptimal and the rest even less good.
//
// Spec does not say which region a value exactly equal to low or high is in
// (the ranges share their end point). Convention used here, matching <Meter>'s
// own documented "0 below low, 2 above high" and browsers: low part is
// value < low, high part is value > high, the middle includes both boundaries.
//
// Differences from the HTML defaults, taken from <Meter>'s props JSDoc: omitted
// max defaults to 100 (not 1.0). min defaults to 0.
// Band colouring is documented as off until at least one of low/high/optimum is
// set; then data-ai-band is optimal | suboptimal | critical (distance 0 / 1 / 2).
// Observable surface: aria-valuenow (clamped value) and data-ai-band (the
// test hook the existing Meter.test.tsx reads).
//
// Sweep: exhaustive over the grids below (no randomness, so no seed), reusing a
// single mounted Meter via rerender to stay fast.

type Opt = number | undefined;

const clamp = (n: number, lo: number, hi: number) => (n < lo ? lo : n > hi ? hi : n);

function oracle(p: { value: number; min: Opt; max: Opt; low: Opt; high: Opt; optimum: Opt }) {
  const minimum = p.min ?? 0;
  const candMax = p.max ?? 100;
  const maximum = candMax >= minimum ? candMax : minimum;
  const actual = clamp(p.value, minimum, maximum);
  const low = clamp(p.low ?? minimum, minimum, maximum);
  const candHigh = p.high ?? maximum;
  const high = candHigh < low ? low : candHigh > maximum ? maximum : candHigh;
  const optimum = clamp(p.optimum ?? (minimum + maximum) / 2, minimum, maximum);
  const region = (n: number) => (n < low ? 0 : n > high ? 2 : 1);
  const distance = Math.abs(region(actual) - region(optimum));
  const banded = p.low !== undefined || p.high !== undefined || p.optimum !== undefined;
  return {
    actual,
    band: banded ? (['optimal', 'suboptimal', 'critical'] as const)[distance] : null,
  };
}

const RANGES: Array<[Opt, Opt]> = [
  [undefined, undefined], // 0..100 defaults
  [0, 4],
  [-2, 2],
  [3, 1], // max < min: maximum collapses to minimum
];
const VALUES = [-3, -2, 0, 1, 2, 3, 4, 7, 150];
const OPTS: Opt[] = [undefined, -3, 0, 1, 2, 4, 7];

describe('LAWS.md C20: <Meter> clamp and regions follow the HTML meter algorithm', () => {
  for (const [min, max] of RANGES) {
    it(`min=${min} max=${max}: every placement of value, low, high, optimum`, () => {
      const first = render(<Meter aria-label="m" value={0} min={min} max={max} />);
      let checked = 0;
      for (const value of VALUES) {
        for (const low of OPTS) {
          for (const high of OPTS) {
            for (const optimum of OPTS) {
              const props = { value, min, max, low, high, optimum };
              first.rerender(<Meter aria-label="m" {...props} />);
              const el = first.container.querySelector('[role="meter"]')!;
              const want = oracle(props);
              const ctx = JSON.stringify(props, (_k, v) => (v === undefined ? 'omitted' : v));
              expect(Number(el.getAttribute('aria-valuenow')), `clamped value for ${ctx}`).toBe(want.actual);
              expect(el.getAttribute('data-ai-band'), `band for ${ctx}`).toBe(want.band);
              checked++;
            }
          }
        }
      }
      expect(checked).toBe(VALUES.length * OPTS.length ** 3);
      first.unmount();
    });
  }
});
