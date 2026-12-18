/**
 * Issue #1214 (campaign #1202, phase 2D): the Progress track radius (ladder plus a
 * `round` boolean) and the HoverCard / Popup border width move onto the scale.
 * Example-based laws.
 *
 * Oracles: the issue's contract and its formulas, evaluated by the independent
 * evaluator in testUtils/cssCalc.ts (CSS Values 4 `calc()`):
 *   round true : calc(var(--ai-unit-radius) * var(--ai-scale) * var(--ai-scale-md) * F), F such that scale 1 = 0.625rem
 *   round false: resolveSize('radius', step, 1); none = bare 0
 *   border     : calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-<step>) * 0.5) solid var(--ai-color-border, #e5e7eb); none = the bare word
 * and the old DEFAULT values (0.625rem; 0.0625rem solid ...) as the regression
 * oracle for "defaults reproduce the old value exactly" and for nothing else.
 * Old non-default values drift by ruling and are never asserted.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getSparseVariables } from '../theme/slice';
import { STEP_MULTIPLIERS, SCALE_UNITS, resolveSize, type Size3, type Size5, type SizeNone } from '../theme/scale';
import { stripComments } from './testUtils/cssCalc';
import { setTo } from '../theme/patchAlgebra';
import { cornerRaw } from './testUtils/slicesBatch6';
import {
  PROGRESS, BORDERS, PROGRESS_STEPS, PROGRESS_VALUES, PROGRESS_LEGACY, BORDER_STEPS, BORDER_VALUES, BORDER_LEGACY, OLD_ROUND_REM, OLD_BORDER_REM,
  ROUND_FACTOR, OLD_BORDER, BORDER_TAIL, OTHER_FOR_RADIUS, OTHER_FOR_BORDER, REM_LITERAL, sliceOf, topLevelExprs, tokenize,
  progressVars, radiusOf, radiusOfRaw, borderOf, borderOfRaw, borderExpected, borderWidth, evalLength, scaledUnits, unknownRadius, unknownBorder,
  stripFallbacks, patchWith, undefinedPatch, defaultOf,
} from './testUtils/radiusBorderFields';
import type { ProgressTrackRadius } from '../components/Progress/ProgressSlice';
import type { HoverCardBorderStyle } from '../components/HoverCard/HoverCardSlice';
import type { PopupBorderStyle } from '../components/Overlay/PopupSlice';
import type { Progress } from '../components/Progress/Progress';
import type { ComponentProps } from 'react';

const SCALES = [0.5, 0.75, 1, 1.5, 2, 3];
const ROOT = path.resolve(__dirname, '..');
const RADIUS_UNIT = parseFloat(SCALE_UNITS.radius);
const THICKNESS_UNIT = parseFloat(SCALE_UNITS.thickness);

/** Mutual assignability: `true` exactly when A and B are the same set of values. */
type Eq<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type ProgressOverrides = NonNullable<ComponentProps<typeof Progress>['overrides']>;

describe('the exported types are the ladders (type-level, checked by tsc)', () => {
  it('ProgressTrackRadius is Size5 | none; the two border types are Size3 | none; round is a boolean on the slice state', () => {
    const checks: true[] = [
      true as Eq<ProgressTrackRadius, Size5 | SizeNone>,
      true as Eq<HoverCardBorderStyle, Size3 | SizeNone>,
      true as Eq<PopupBorderStyle, Size3 | SizeNone>,
      // #1308 step 7 batch 6: `round` is the tag of the one group `corner` (a sum), the only override key
      true as Eq<keyof ProgressOverrides, 'corner'>,
    ];
    expect(checks).toHaveLength(4);
  });

  it('the old words no longer type-check', () => {
    // @ts-expect-error 'sharp' left ProgressTrackRadius
    const a: ProgressTrackRadius = 'sharp';
    // @ts-expect-error 'rounded' left ProgressTrackRadius
    const b: ProgressTrackRadius = 'rounded';
    // @ts-expect-error 'pill' left ProgressTrackRadius
    const c: ProgressTrackRadius = 'pill';
    // @ts-expect-error 'bordered' left HoverCardBorderStyle
    const d: HoverCardBorderStyle = 'bordered';
    // @ts-expect-error 'borderless' left PopupBorderStyle
    const e: PopupBorderStyle = 'borderless';
    // @ts-expect-error Size3 has no 'xs'
    const f: HoverCardBorderStyle = 'xs';
    // @ts-expect-error Size3 has no 'xl'
    const g: PopupBorderStyle = 'xl';
    expect([a, b, c, d, e, f, g]).toHaveLength(7);
  });

  it('the new steps do type-check', () => {
    const a: ProgressTrackRadius = 'xs';
    const b: ProgressTrackRadius = 'none';
    const c: HoverCardBorderStyle = 'none';
    const d: PopupBorderStyle = 'lg';
    expect([a, b, c, d]).toHaveLength(4);
  });
});

describe('defaults: trackRadius md + round true; border md; the default output equals the OLD default exactly at scale 1', () => {
  it('the Progress default state is { corner: { kind: round } } (round true; a radius md exists only on the rounded fiber)', () => {
    const d = sliceOf(PROGRESS.slice).defaultState as Record<string, unknown>;
    expect(d).toEqual({ corner: { kind: 'round' } });
    expect(radiusOf({ round: false })).toBe(resolveSize('radius', 'md', 1));
  });

  it('the Progress default output evaluates to the old default pill, 0.625rem', () => {
    const s = sliceOf(PROGRESS.slice);
    const v = (s.getCSSVariables(s.defaultState) as Record<string, string>)[PROGRESS.variable];
    expect(v).toBeTruthy();
    expect(v).not.toMatch(REM_LITERAL);
    expect(evalLength(v)).toBeCloseTo(OLD_ROUND_REM, 9);
    expect(v).toBe(radiusOf({ trackRadius: 'md', round: true }));
  });

  for (const b of BORDERS) {
    it(`${b.typeName}: the default is md, and its output is the old '${OLD_BORDER}' at scale 1`, () => {
      const s = sliceOf(b.slice);
      // #1308 step 7 batch 2: grouped, the default is the step of the group `border`
      expect(defaultOf(b)).toBe('md');
      const v = stripFallbacks((s.getCSSVariables(s.defaultState) as Record<string, string>)[b.variable]);
      expect(v).not.toMatch(REM_LITERAL);
      expect(borderWidth(v)).toBeCloseTo(OLD_BORDER_REM, 9);
      expect(tokenize(v).slice(1).join(' ')).toBe(BORDER_TAIL);
      expect(v).toBe(borderOf(b, 'md'));
      // the old text is the same string once the width is evaluated (the literal colour fallback is ignored, #1308 step 7)
      expect(`${borderWidth(v)}rem ${BORDER_TAIL}`).toBe(stripFallbacks(OLD_BORDER));
    });
  }
});

describe('Progress radius, round true: the ladder is ignored and the value is the pill, scaled', () => {
  const round = (step: unknown = 'md', extra: Record<string, unknown> = {}) => radiusOf({ round: true, trackRadius: step, ...extra });

  it('every ladder value, none included, gives the identical string while round is true', () => {
    const want = round('md');
    for (const s of PROGRESS_VALUES) expect(round(s), s).toBe(want);
  });

  it('is one calc() over the radius unit, --ai-scale and the md step, with no rem literal and no other step', () => {
    const v = round();
    expect(v).not.toMatch(REM_LITERAL);
    const exprs = topLevelExprs(v);
    expect(exprs, v).toHaveLength(1);
    expect(exprs[0]).toBe(v);
    expect(v).toContain('var(--ai-unit-radius)');
    expect(v).toContain('var(--ai-scale)');
    expect(v).toContain('var(--ai-scale-md)');
    expect(v).not.toMatch(/var\(--ai-scale-(xs|sm|lg|xl)\)/);
    for (const u of OTHER_FOR_RADIUS) expect(v).not.toContain(`--ai-unit-${u}`);
  });

  it('equals 0.625rem at scale 1 and is linear in --ai-scale (factor 0.625 / radius unit)', () => {
    const v = round();
    expect(evalLength(v, 1)).toBeCloseTo(OLD_ROUND_REM, 9);
    for (const k of SCALES) expect(evalLength(v, k), `scale ${k}`).toBeCloseTo(OLD_ROUND_REM * k, 9);
    expect(evalLength(v, 1) / RADIUS_UNIT).toBeCloseTo(ROUND_FACTOR, 9);
  });

  it('the radius unit scales it and no other unit does', () => {
    const v = round();
    expect(evalLength(v, 1, scaledUnits(['radius'], 2))).toBeCloseTo(OLD_ROUND_REM * 2, 9);
    expect(evalLength(v, 1, scaledUnits(OTHER_FOR_RADIUS, 2))).toBeCloseTo(OLD_ROUND_REM, 12);
  });

  it('round beats the md ladder step: the pill is larger than the round-false md radius, at every scale', () => {
    for (const k of SCALES) expect(evalLength(round(), k)).toBeGreaterThan(evalLength(radiusOf({ round: false, trackRadius: 'md' }), k));
  });
});

describe('Progress radius, round false: the ladder through resolveSize(radius, step, 1)', () => {
  const flat = (step: unknown) => radiusOf({ round: false, trackRadius: step });

  for (const step of PROGRESS_STEPS) {
    it(`${step} is exactly resolveSize('radius', '${step}', 1)`, () => {
      expect(flat(step)).toBe(resolveSize('radius', step as Size5, 1));
      expect(flat(step)).not.toMatch(REM_LITERAL);
    });
  }

  it("none is exactly the bare '0'", () => {
    expect(flat('none')).toBe('0');
    expect(flat('none')).toBe(resolveSize('radius', 'none', 1));
  });

  it('md is the radius unit at scale 1, and the ratio law holds for every step', () => {
    expect(evalLength(flat('md'))).toBeCloseTo(RADIUS_UNIT, 9);
    const md = evalLength(flat('md'));
    for (const s of PROGRESS_STEPS) expect(evalLength(flat(s)) / md, s).toBeCloseTo(STEP_MULTIPLIERS[s as Size5], 9);
  });

  it('is linear in --ai-scale, scaled by the radius unit only', () => {
    for (const s of PROGRESS_STEPS) {
      const base = evalLength(flat(s));
      expect(base, s).toBeGreaterThan(0);
      for (const k of SCALES) expect(evalLength(flat(s), k), `${s} @${k}`).toBeCloseTo(base * k, 9);
      expect(evalLength(flat(s), 1, scaledUnits(['radius'], 2)), s).toBeCloseTo(base * 2, 9);
      expect(evalLength(flat(s), 1, scaledUnits(OTHER_FOR_RADIUS, 2)), s).toBeCloseTo(base, 12);
    }
  });

  it('none < xs < sm < md < lg < xl, strictly, at every scale', () => {
    for (const k of SCALES) {
      const seq = PROGRESS_VALUES.map((s) => evalLength(flat(s), k));
      expect(seq).toHaveLength(6);
      expect(seq[0]).toBe(0);
      for (let i = 1; i < seq.length; i++) expect(seq[i], `${PROGRESS_VALUES[i]} @${k}`).toBeGreaterThan(seq[i - 1]);
    }
  });

  it('round defaults to true: a ladder choice without round changes nothing visible', () => {
    // contract: ladder ignored while round is true, and round's default is true
    expect(radiusOf({ trackRadius: 'xl' })).toBe(radiusOf({ round: true, trackRadius: 'md' }));
    expect(radiusOf({ trackRadius: 'none' })).toBe(radiusOf({ round: true, trackRadius: 'md' }));
  });
});

describe('Progress radius: unknown and legacy values fall back to the field default', () => {
  it('sharp / rounded / pill and junk resolve to the default step (md), under round false', () => {
    for (const bad of unknownRadius()) {
      expect(() => radiusOf({ round: false, trackRadius: bad }), JSON.stringify(bad)).not.toThrow();
      expect(radiusOf({ round: false, trackRadius: bad }), JSON.stringify(bad)).toBe(resolveSize('radius', 'md', 1));
    }
  });

  it('under round true, legacy and junk values still give the round value', () => {
    const want = radiusOf({ round: true, trackRadius: 'md' });
    for (const bad of unknownRadius()) expect(radiusOf({ round: true, trackRadius: bad }), JSON.stringify(bad)).toBe(want);
  });

  it('a persisted legacy state with no round key paints the default (round) value, not an invalid length', () => {
    const want = radiusOf({ round: true, trackRadius: 'md' });
    for (const w of PROGRESS_LEGACY) {
      expect(radiusOfRaw({ trackRadius: w }), w).toBe(want);
      expect(radiusOfRaw({ trackRadius: w }), w).not.toMatch(REM_LITERAL);
    }
    expect(radiusOfRaw({})).toBe(want);
  });

  it('a legacy word with round false is the default step, not a ladder step (sharp is not none, pill is not xl)', () => {
    expect(radiusOfRaw({ round: false, trackRadius: 'sharp' })).toBe(resolveSize('radius', 'md', 1));
    expect(radiusOfRaw({ round: false, trackRadius: 'pill' })).toBe(resolveSize('radius', 'md', 1));
    expect(radiusOfRaw({ round: false, trackRadius: 'rounded' })).toBe(resolveSize('radius', 'md', 1));
  });

  it("a non-boolean round ('true', 0, null, ...) falls back to the default true (arbiter ruling)", () => {
    const want = radiusOf({ round: true, trackRadius: 'md' });
    for (const bad of ['true', 'false', '', 0, 1, null, {}, [], NaN]) {
      expect(radiusOf({ round: bad, trackRadius: 'xl' }), JSON.stringify(bad)).toBe(want);
      expect(radiusOfRaw({ round: bad, trackRadius: 'none' }), JSON.stringify(bad)).toBe(want);
    }
  });

  it('an undefined round falls back to the default true', () => {
    expect(radiusOf({ round: undefined, trackRadius: 'xl' })).toBe(radiusOf({ round: true, trackRadius: 'md' }));
    expect(radiusOfRaw({ round: undefined })).toBe(radiusOf({ round: true, trackRadius: 'md' }));
  });
});

describe('border width (HoverCard, Popup): Size3 + none, thickness unit', () => {
  for (const b of BORDERS) {
    describe(b.typeName, () => {
      for (const step of BORDER_STEPS) {
        it(`${step} is exactly '${borderExpected(step)}'`, () => {
          expect(borderOf(b, step)).toBe(borderExpected(step));
        });
      }

      it("none emits exactly the bare word 'none'", () => {
        expect(borderOf(b, 'none')).toBe('none');
      });

      it('no value of any step contains a rem literal', () => {
        for (const s of BORDER_VALUES) expect(borderOf(b, s), s).not.toMatch(REM_LITERAL);
      });

      it('width evaluates to the thickness unit x step x 0.5; ratio law against md', () => {
        const md = borderWidth(borderOf(b, 'md'));
        expect(md).toBeCloseTo(THICKNESS_UNIT * 0.5, 9);
        for (const s of BORDER_STEPS) expect(borderWidth(borderOf(b, s)) / md, s).toBeCloseTo(STEP_MULTIPLIERS[s as Size3], 9);
      });

      it('width is linear in --ai-scale, scaled by the thickness unit only', () => {
        for (const s of BORDER_STEPS) {
          const v = borderOf(b, s);
          const base = borderWidth(v);
          for (const k of SCALES) expect(borderWidth(v, k), `${s} @${k}`).toBeCloseTo(base * k, 9);
          expect(borderWidth(v, 1, scaledUnits(['thickness'], 2)), s).toBeCloseTo(base * 2, 9);
          expect(borderWidth(v, 1, scaledUnits(OTHER_FOR_BORDER, 2)), s).toBeCloseTo(base, 12);
        }
      });

      it('sm < md < lg, strictly, at every scale', () => {
        for (const k of SCALES) {
          const seq = BORDER_STEPS.map((s) => borderWidth(borderOf(b, s), k));
          for (let i = 1; i < seq.length; i++) expect(seq[i], `${BORDER_STEPS[i]} @${k}`).toBeGreaterThan(seq[i - 1]);
        }
      });

      it('legacy words and off-ladder steps fall back to md, never throwing', () => {
        const want = borderOf(b, 'md');
        for (const bad of unknownBorder()) {
          expect(() => borderOf(b, bad), JSON.stringify(bad)).not.toThrow();
          expect(borderOf(b, bad), JSON.stringify(bad)).toBe(want);
        }
        // a persisted legacy word, in the group's own place, retracts to md; the old flat key names no group and paints md too
        for (const w of BORDER_LEGACY) expect(borderOfRaw(b, { [b.group]: { step: w } }), w).toBe(want);
        for (const w of BORDER_LEGACY) expect(borderOfRaw(b, { borderStyle: w }), `flat ${w}`).toBe(want);
      });

      it('a persisted state with no border group paints the default md border', () => {
        expect(borderOfRaw(b, {})).toBe(borderOf(b, 'md'));
      });
    });
  }

  it('the two slices emit the same border value at every step (one formula, two variables)', () => {
    for (const s of BORDER_VALUES) expect(borderOf(BORDERS[0], s), s).toBe(borderOf(BORDERS[1], s));
  });
});

describe('overrides and getSparseVariables emit only touched variables', () => {
  // #1308 step 7 batch 6: an override is a PATCH on the group `corner`; the old flat keys are the corner value (`cornerRaw`)
  const corner = (round: unknown, radius?: unknown) => ({ corner: setTo(cornerRaw(round, radius)) });
  const radiusOnly = (radius: unknown) => ({ corner: { kind: 'fiber', fibers: { rounded: { radius: setTo(radius) } } } });

  it('Progress: the rounded corner alone emits exactly the radius variable, with the merged value', () => {
    const sparse = getSparseVariables(sliceOf(PROGRESS.slice), corner(false, 'md') as never);
    expect(Object.keys(sparse)).toEqual([PROGRESS.variable]);
    expect(sparse[PROGRESS.variable]).toBe(resolveSize('radius', 'md', 1));
  });

  it('Progress: a radius patch alone (on the rounded fiber) shows nothing new: the state stays round, so the variable is the pill', () => {
    const sparse = getSparseVariables(sliceOf(PROGRESS.slice), radiusOnly('lg') as never);
    expect(Object.keys(sparse)).toEqual([PROGRESS.variable]);
    expect(sparse[PROGRESS.variable]).toBe(radiusOf({ round: true }));
  });

  it('Progress: rounded plus a radius give the ladder step', () => {
    const sparse = getSparseVariables(sliceOf(PROGRESS.slice), corner(false, 'lg') as never);
    expect(sparse[PROGRESS.variable]).toBe(resolveSize('radius', 'lg', 1));
  });

  it('Progress: none with round false is a bare 0', () => {
    expect(getSparseVariables(sliceOf(PROGRESS.slice), corner(false, 'none') as never)[PROGRESS.variable]).toBe('0');
  });

  it('Progress: a legacy radius in an override does not throw and falls back like the md corner', () => {
    for (const w of PROGRESS_LEGACY) {
      expect(() => getSparseVariables(sliceOf(PROGRESS.slice), corner(false, w) as never), w).not.toThrow();
      expect(getSparseVariables(sliceOf(PROGRESS.slice), corner(false, w) as never), w).toEqual(getSparseVariables(sliceOf(PROGRESS.slice), corner(false, 'md') as never));
    }
  });

  for (const b of BORDERS) {
    it(`${b.typeName}: the border group alone emits exactly the border variable, with the merged value`, () => {
      const slice = sliceOf(b.slice);
      for (const v of BORDER_VALUES) {
        const sparse = getSparseVariables(slice, patchWith(b, v) as never);
        expect(Object.keys(sparse), v).toEqual([b.variable]);
        expect(stripFallbacks(sparse[b.variable] as string), v).toBe(borderOf(b, v));
      }
    });

    it(`${b.typeName}: an empty override and an undefined one emit nothing; a legacy one equals md`, () => {
      const slice = sliceOf(b.slice);
      expect(getSparseVariables(slice, {})).toEqual({});
      expect(getSparseVariables(slice, undefinedPatch(b) as never)).toEqual({});
      expect(getSparseVariables(slice, patchWith(b, 'bordered') as never)).toEqual(getSparseVariables(slice, patchWith(b, 'md') as never));
    });
  }

  it('an empty Progress override and an override of only undefined emit nothing', () => {
    expect(getSparseVariables(sliceOf(PROGRESS.slice), {})).toEqual({});
    expect(getSparseVariables(sliceOf(PROGRESS.slice), { corner: undefined } as never)).toEqual({});
  });

  it('changing the radius leaves the other Progress variables alone', () => {
    const full = progressVars({ round: false, trackRadius: 'xl' });
    const base = progressVars({});
    for (const k of Object.keys(base)) if (k !== PROGRESS.variable) expect(full[k], k).toBe(base[k]);
  });
});

describe('zero rem literals for the migrated fields in the touched slice files', () => {
  type Keep = string | RegExp;
  // Allowlist, per file. Empty: the radius and the border were the only rem literals
  // these three fields' code held. If ProgressSlice holds another unmigrated rem
  // field, the arbiter extends this list; the implementer must not.
  const FILES: Array<{ file: string; keep: Keep[] }> = [
    { file: 'Progress/ProgressSlice.tsx', keep: [] },
    { file: 'HoverCard/HoverCardSlice.tsx', keep: [] },
    { file: 'Overlay/PopupSlice.tsx', keep: [] },
  ];

  function remLiterals(src: string): string[] {
    const code = stripComments(src);
    const out: string[] = [];
    for (const m of code.matchAll(/(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) if (REM_LITERAL.test(m[2])) out.push(m[2]);
    return out;
  }
  const kept = (l: string, keep: Keep[]) => keep.some((k) => (typeof k === 'string' ? k === l : k.test(l)));

  for (const { file, keep } of FILES) {
    it(`${file} keeps no rem literal`, () => {
      const src = fs.readFileSync(path.join(ROOT, 'components', file), 'utf8');
      expect(src.length, `${file} is read`).toBeGreaterThan(200);
      const left = remLiterals(src).filter((l) => !kept(l, keep));
      expect(left, `${file} still holds: ${left.join(' | ')}`).toEqual([]);
    });
  }

  it('the scan can fail (self-test of the literal finder)', () => {
    expect(remLiterals("const a = { md: '0.625rem' };")).toEqual(['0.625rem']);
    expect(remLiterals("const b = '0.0625rem solid var(--ai-color-border, #e5e7eb)';")).toEqual(['0.0625rem solid var(--ai-color-border, #e5e7eb)']);
    expect(remLiterals('const p = `${s.width}rem`;')).toEqual(['${s.width}rem']);
    expect(remLiterals("// '1rem' in a comment\nconst a = 'calc(var(--ai-unit-radius) * 1)';")).toEqual([]);
    expect(remLiterals("const g = '0rem'; const s = '1.5rem';").filter((l) => !kept(l, ['0rem']))).toEqual(['1.5rem']);
  });
});

describe('the components that read these variables carry no rem fallback', () => {
  const VARS = [PROGRESS.variable, ...BORDERS.map((b) => b.variable)];

  function walk(dir: string, out: string[] = []): string[] {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (/\.(ts|tsx)$/.test(e.name) && !/Slice\.tsx?$/.test(e.name)) out.push(p);
    }
    return out;
  }

  function fallbacks(code: string, names = VARS): string[] {
    const hits: string[] = [];
    for (const name of names) {
      let from = 0;
      for (;;) {
        const i = code.indexOf(`var(${name},`, from);
        if (i < 0) break;
        let depth = 0;
        let j = i + 3;
        for (; j < code.length; j++) {
          if (code[j] === '(') depth++;
          else if (code[j] === ')' && --depth === 0) break;
        }
        hits.push(code.slice(i, j + 1));
        from = j;
      }
    }
    return hits;
  }

  it('no component writes var(--<radius or border variable>, ...rem...)', () => {
    const bad: string[] = [];
    let scanned = 0;
    for (const file of walk(path.join(ROOT, 'components'))) {
      if (file.includes('__tests__')) continue;
      scanned++;
      for (const h of fallbacks(stripComments(fs.readFileSync(file, 'utf8')))) if (REM_LITERAL.test(h)) bad.push(`${path.relative(ROOT, file)}: ${h}`);
    }
    expect(scanned, 'the walk finds component files').toBeGreaterThan(50);
    expect(bad).toEqual([]);
  });

  it('the scan can fail (self-test of the fallback finder)', () => {
    const hits = fallbacks("borderRadius: 'var(--ai-progress-radius, 0.625rem)'");
    expect(hits).toEqual(['var(--ai-progress-radius, 0.625rem)']);
    expect(REM_LITERAL.test(hits[0])).toBe(true);
    expect(fallbacks("border: 'var(--ai-popup-border, 0.0625rem solid var(--ai-color-border, #e5e7eb))'")).toHaveLength(1);
    expect(fallbacks("borderRadius: 'var(--ai-progress-radius)'")).toEqual([]);
  });
});

describe('oracle sanity (guards the fixture itself)', () => {
  it('the round factor times the radius unit is the old pill, and the border factor times the thickness unit is the old hairline', () => {
    expect(RADIUS_UNIT * ROUND_FACTOR).toBeCloseTo(0.625, 12);
    expect(THICKNESS_UNIT * 0.5).toBeCloseTo(0.0625, 12);
  });

  it('the evaluator agrees with a hand computation (self-test of the oracle)', () => {
    // 0.375 x 1.5 x lg 1.5 x 1 = 0.84375 ; thickness 0.125 x 2 x xl-less lg 1.5 x 0.5 = 0.1875
    expect(evalLength(resolveSize('radius', 'lg', 1), 1.5)).toBeCloseTo(0.84375, 12);
    expect(borderWidth(borderExpected('lg'), 2)).toBeCloseTo(0.1875, 12);
    expect(() => borderWidth('0.0625rem solid var(--ai-color-border, #e5e7eb)')).toThrow();
    expect(() => borderWidth('none')).toThrow();
  });

  it('the ladders are the contract: five steps and none for the radius, three and none for the borders', () => {
    expect(PROGRESS_VALUES).toEqual(['none', 'xs', 'sm', 'md', 'lg', 'xl']);
    expect(BORDER_VALUES).toEqual(['none', 'sm', 'md', 'lg']);
    expect(BORDERS).toHaveLength(2);
  });
});
