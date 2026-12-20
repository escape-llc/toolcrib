/**
 * Issue #1212 (campaign #1202, phase 2C): every shadow-depth, backdrop-blur,
 * emphasis and overlay-darkness slice field moves onto the scale (`resolveSize`,
 * domains `blur` and `alpha`). Example-based laws.
 *
 * Oracles: the issue's rulings 1-5 and its formulas, evaluated by the independent
 * evaluator in testUtils/cssCalc.ts (CSS Values 4 `calc()` and `min()`):
 *   length = calc(var(--ai-unit-blur) * var(--ai-scale) * var(--ai-scale-<step>) * f)
 *   alpha  = min(1, calc(var(--ai-unit-alpha) * var(--ai-scale-<step>) * f)), no --ai-scale;
 * and each variable's old DEFAULT value as it stood on main at e4d8717
 * (testUtils/intensityFields.ts) as the regression oracle for "md at scale 1 equals
 * the old default" and for nothing else. The per-field factor is unknown to the
 * tests, so every law is factor-free:
 *   - md at scale 1 == the old default (exact, per token);
 *   - value(step) = value(md) x STEP_MULTIPLIERS[step], for lengths and for alphas;
 *   - lengths are linear in --ai-scale, alphas ignore it, and an alpha never exceeds 1;
 *   - the blur unit scales lengths only, the alpha unit scales alphas only.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getSparseVariables } from '../theme/slice';
import { setTo } from '../theme/patchAlgebra';
import { STEP_MULTIPLIERS, resolveSize, type Size3, type Size5, type SizeNone } from '../theme/scale';
import { stripComments } from './testUtils/cssCalc';
import {
  FIELDS, ALL_VARS, SLICE_IDS, STEPS, OTHER_UNITS, validValues, unknownValues, sliceOf, varsFor, parseVar, parseChecked, evalFree, scaledUnits,
  topLevelExprs, REM_LITERAL, patchWith, undefinedPatch, defaultOf, fieldPath, type IntensityField,
} from './testUtils/intensityFields';
import type { ChartTooltipShadow, ChartHoverEmphasis } from '../components/Chart/ChartSlice';
import type { ContextMenuShadowDepth } from '../components/ContextMenu/ContextMenuSlice';
import type { DropdownMenuShadowDepth } from '../components/DropdownMenu/DropdownMenuSlice';
import type { HoverCardShadowDepth } from '../components/HoverCard/HoverCardSlice';
import type { PopupShadowDepth } from '../components/Overlay/PopupSlice';
import type { ToastShadowDepth } from '../components/Toast/ToastSlice';
import type { ModalBackdropBlur, ModalOverlayDarkness, ModalNestedRecede } from '../components/Overlay/ModalSlice';
import type { AlertDialogBackdropBlur, AlertDialogOverlayDarkness } from '../components/AlertDialog/AlertDialogSlice';
import type { DrawerBackdrop } from '../components/Overlay/DrawerSlice';
import type { ScrollAreaEdgeFade } from '../components/ScrollArea/ScrollAreaSlice';

const SCALES = [0.5, 0.75, 1, 1.5, 2, 3];
const ROOT = path.resolve(__dirname, '..');
const MEASURED = ALL_VARS.filter((x) => x.v.kind !== 'unitless');

/** Mutual assignability: `true` exactly when A and B are the same set of values. */
type Eq<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

describe('ruling 1: each exported type is the ladder (type-level, checked by tsc)', () => {
  it('the type names are kept and their definitions are Size3 (+none) exactly', () => {
    // each element must be the literal `true`: a wrong definition is a tsc error naming the line
    const checks: true[] = [
      // shadow depth, Size3 + none
      true as Eq<ChartTooltipShadow, Size3 | SizeNone>,
      true as Eq<ContextMenuShadowDepth, Size3 | SizeNone>,
      true as Eq<DropdownMenuShadowDepth, Size3 | SizeNone>,
      true as Eq<HoverCardShadowDepth, Size3 | SizeNone>,
      true as Eq<PopupShadowDepth, Size3 | SizeNone>,
      true as Eq<ToastShadowDepth, Size3 | SizeNone>,
      // backdrop blur, Size3 + none
      true as Eq<ModalBackdropBlur, Size3 | SizeNone>,
      true as Eq<AlertDialogBackdropBlur, Size3 | SizeNone>,
      true as Eq<DrawerBackdrop, Size3 | SizeNone>,
      true as Eq<ModalNestedRecede, Size3 | SizeNone>,
      true as Eq<ScrollAreaEdgeFade, Size3 | SizeNone>,
      // emphasis and overlay darkness, Size3
      true as Eq<ChartHoverEmphasis, Size3>,
      true as Eq<ModalOverlayDarkness, Size3>,
      true as Eq<AlertDialogOverlayDarkness, Size3>,
    ];
    expect(checks).toHaveLength(14);
    expect(new Set(FIELDS.map((f) => `${f.slice}.${fieldPath(f)}`)).size).toBe(14);
  });

  it('the old words no longer type-check in these fields', () => {
    // @ts-expect-error 'subtle' left PopupShadowDepth
    const a: PopupShadowDepth = 'subtle';
    // @ts-expect-error 'elevated' left ToastShadowDepth
    const b: ToastShadowDepth = 'elevated';
    // @ts-expect-error 'heavy' left ModalBackdropBlur
    const c: ModalBackdropBlur = 'heavy';
    // @ts-expect-error 'strong' left ModalNestedRecede
    const d: ModalNestedRecede = 'strong';
    // @ts-expect-error 'strong' left ScrollAreaEdgeFade
    const e: ScrollAreaEdgeFade = 'strong';
    // @ts-expect-error 'bold' left ChartHoverEmphasis
    const g: ChartHoverEmphasis = 'bold';
    // @ts-expect-error 'normal' left ModalOverlayDarkness
    const h: ModalOverlayDarkness = 'normal';
    // @ts-expect-error 'dark' left AlertDialogOverlayDarkness
    const i: AlertDialogOverlayDarkness = 'dark';
    // @ts-expect-error 'none' is not offered by ChartHoverEmphasis (it did not opt in)
    const j: ChartHoverEmphasis = 'none';
    // @ts-expect-error 'none' is not offered by ModalOverlayDarkness
    const k: ModalOverlayDarkness = 'none';
    // @ts-expect-error Size3 has no 'xs'
    const l: DrawerBackdrop = 'xs';
    // @ts-expect-error Size3 has no 'xl'
    const m: ChartTooltipShadow = 'xl';
    expect([a, b, c, d, e, g, h, i, j, k, l, m]).toHaveLength(12);
  });

  it('the new steps do type-check where the field offers them', () => {
    const none: HoverCardShadowDepth = 'none';
    const md: ContextMenuShadowDepth = 'md';
    const lg: DropdownMenuShadowDepth = 'lg';
    const sm: ChartHoverEmphasis = 'sm';
    const dark: ModalOverlayDarkness = 'lg';
    const fade: ScrollAreaEdgeFade = 'none';
    expect([none, md, lg, sm, dark, fade]).toHaveLength(6);
  });
});

describe('ruling 1: the default is md, and the default state at scale 1 equals the OLD DEFAULT value exactly', () => {
  for (const f of FIELDS) {
    it(`${f.slice}.${fieldPath(f)} defaults to 'md'`, () => {
      expect(defaultOf(f)).toBe('md');
    });
  }

  for (const { f, name, v } of MEASURED) {
    it(`${f.name} ${name}: the default state at scale 1 evaluates to the old default tokens`, () => {
      const s = sliceOf(f.slice);
      const vars = s.getCSSVariables(s.defaultState) as Record<string, string>;
      const got = parseVar(vars[name]);
      expect(got.lengths, `${name}: ${vars[name]}`).toHaveLength(v.lengths.length);
      expect(got.alphas, `${name}: ${vars[name]}`).toHaveLength(v.alphas.length);
      got.lengths.forEach((n, i) => expect(n, `${name} length[${i}]`).toBeCloseTo(v.lengths[i], 9));
      got.alphas.forEach((n, i) => expect(n, `${name} alpha[${i}]`).toBeCloseTo(v.alphas[i], 9));
    });

    it(`${f.name} ${name}: the explicit 'md' output is the same as the default state's`, () => {
      const s = sliceOf(f.slice);
      expect(varsFor(f, 'md')[name]).toBe((s.getCSSVariables(s.defaultState) as Record<string, string>)[name]);
    });
  }

  for (const { f, name, v } of ALL_VARS.filter((x) => x.v.kind === 'unitless')) {
    it(`${f.name} ${name}: the default state at scale 1 equals the old default number`, () => {
      expect(evalFree(varsFor(f, 'md')[name])).toBeCloseTo(v.free!, 9);
    });
  }

  it('the old non-default values are documented, not asserted: every field records them', () => {
    for (const f of FIELDS) expect(f.oldOther.length, f.name).toBeGreaterThan(0);
  });
});

describe('ruling 2: lengths and alphas are calc/min expressions over the scale variables', () => {
  for (const { f, name, v } of MEASURED) {
    it(`${f.name} ${name}: no step emits a rem literal and each non-none step cites exactly its own units`, () => {
      for (const step of validValues(f)) {
        const value = varsFor(f, step)[name];
        expect(value, `${step} ${name}`).not.toMatch(REM_LITERAL);
        if (step === 'none') continue;
        const exprs = topLevelExprs(value);
        const lengthExprs = exprs.filter((e) => e.startsWith('calc('));
        const alphaExprs = exprs.filter((e) => e.startsWith('min('));
        const parsed = parseVar(value);
        // one expression per token of the old default; a zero offset may be a bare 0 or a zero expression
        expect(parsed.lengths, `${step} ${name} lengths`).toHaveLength(v.lengths.length);
        expect(parsed.alphas, `${step} ${name} alphas`).toHaveLength(v.alphas.length);
        expect(lengthExprs.length + alphaExprs.length, `${step} ${name} expression count`).toBeGreaterThanOrEqual(v.lengths.length + v.alphas.length);
        for (const e of lengthExprs) {
          expect(e, `${step} ${name} length`).toContain('var(--ai-unit-blur)');
          expect(e, `${step} ${name} length`).toContain('var(--ai-scale)');
          expect(e, `${step} ${name} length`).toContain(`var(--ai-scale-${step})`);
          expect(e, `${step} ${name} length must not use the alpha unit`).not.toContain('--ai-unit-alpha');
          for (const other of OTHER_UNITS) expect(e, `${step} ${name} must not cite ${other}`).not.toContain(`--ai-unit-${other}`);
        }
        for (const e of alphaExprs) {
          expect(e, `${step} ${name} alpha shape`).toMatch(/^min\(1,\s*calc\(/);
          expect(e, `${step} ${name} alpha`).toContain('var(--ai-unit-alpha)');
          expect(e, `${step} ${name} alpha`).toContain(`var(--ai-scale-${step})`);
          expect(e, `${step} ${name} alpha is not a size: it must NOT cite --ai-scale`).not.toMatch(/var\(--ai-scale\)/);
          expect(e, `${step} ${name} alpha must not use the blur unit`).not.toContain('--ai-unit-blur');
        }
      }
    });

    it(`${f.name} ${name}: ratio law, value(step) = value(md) x STEP_MULTIPLIERS[step], token by token`, () => {
      const md = parseChecked(varsFor(f, 'md')[name], v);
      for (const step of STEPS) {
        const got = parseChecked(varsFor(f, step)[name], v);
        got.lengths.forEach((n, i) => expect(n / md.lengths[i], `${step} ${name} length[${i}]`).toBeCloseTo(STEP_MULTIPLIERS[step as Size5], 9));
        got.alphas.forEach((n, i) => expect(n / md.alphas[i], `${step} ${name} alpha[${i}]`).toBeCloseTo(STEP_MULTIPLIERS[step as Size5], 9));
      }
    });

    it(`${f.name} ${name}: lengths are linear in --ai-scale, alphas ignore it`, () => {
      for (const step of STEPS) {
        const value = varsFor(f, step)[name];
        const base = parseChecked(value, v, 1);
        for (const k of SCALES) {
          const got = parseChecked(value, v, k);
          got.lengths.forEach((n, i) => expect(n, `${step} ${name} length[${i}] @${k}`).toBeCloseTo(base.lengths[i] * k, 9));
          got.alphas.forEach((n, i) => expect(n, `${step} ${name} alpha[${i}] @${k}`).toBeCloseTo(base.alphas[i], 12));
        }
      }
    });

    it(`${f.name} ${name}: the blur unit scales lengths only, the alpha unit alphas only, no other unit matters`, () => {
      for (const step of STEPS) {
        const value = varsFor(f, step)[name];
        const one = parseChecked(value, v);
        const blur2 = parseChecked(value, v, 1, scaledUnits(['blur'], 2));
        blur2.lengths.forEach((n, i) => expect(n, `${step} ${name} blur x2 length[${i}]`).toBeCloseTo(one.lengths[i] * 2, 9));
        blur2.alphas.forEach((n, i) => expect(n, `${step} ${name} blur x2 alpha[${i}]`).toBeCloseTo(one.alphas[i], 12));
        // x1.2 keeps every alpha of every step below the clamp (the largest is 0.75 x 1.2)
        const alpha2 = parseChecked(value, v, 1, scaledUnits(['alpha'], 1.2));
        alpha2.lengths.forEach((n, i) => expect(n, `${step} ${name} alpha x1.2 length[${i}]`).toBeCloseTo(one.lengths[i], 12));
        alpha2.alphas.forEach((n, i) => expect(n, `${step} ${name} alpha x1.2 alpha[${i}]`).toBeCloseTo(one.alphas[i] * 1.2, 9));
        const others = parseChecked(value, v, 1, scaledUnits(OTHER_UNITS, 2));
        others.lengths.forEach((n, i) => expect(n, `${step} ${name} other units length[${i}]`).toBeCloseTo(one.lengths[i], 12));
        others.alphas.forEach((n, i) => expect(n, `${step} ${name} other units alpha[${i}]`).toBeCloseTo(one.alphas[i], 12));
      }
    });

    it(`${f.name} ${name}: an alpha never exceeds 1, however large the unit or the step`, () => {
      for (const step of STEPS) {
        const value = varsFor(f, step)[name];
        for (const u of ['0.01', '1', '2', '100', '1e6']) {
          for (const a of parseChecked(value, v, 1, { '--ai-unit-alpha': u }).alphas) expect(a, `${step} ${name} unit-alpha ${u}`).toBeLessThanOrEqual(1);
        }
        const clamped = parseChecked(value, v, 1, { '--ai-unit-alpha': '100' }).alphas;
        expect(clamped, `${step} ${name} has alphas to clamp`).toHaveLength(v.alphas.length);
        for (const a of clamped) expect(a, `${step} ${name} clamped`).toBe(1);
      }
    });

    it(`${f.name} ${name}: the ladder is strictly increasing in magnitude, tokenwise`, () => {
      const seq = STEPS.map((s) => parseChecked(varsFor(f, s)[name], v));
      for (let i = 1; i < seq.length; i++) {
        seq[i].lengths.forEach((n, t) => expect(Math.abs(n), `${name} length[${t}] ${STEPS[i]}`).toBeGreaterThan(Math.abs(seq[i - 1].lengths[t])));
        seq[i].alphas.forEach((n, t) => expect(n, `${name} alpha[${t}] ${STEPS[i]}`).toBeGreaterThan(seq[i - 1].alphas[t]));
      }
    });
  }

  // arbiter rulings on #1212: unitless values are offset + calc(unit-alpha x step x f), no --ai-scale, no rem
  for (const { f, name, v } of ALL_VARS.filter((x) => x.v.kind === 'unitless')) {
    const off = v.offset!;
    const delta = (value: string, scale = 1, extra: Record<string, string> = {}) => evalFree(value, scale, extra) - off;
    it(`${f.name} ${name} [unitless]: cites the alpha unit and its step, never --ai-scale, the blur unit or a rem literal`, () => {
      for (const step of STEPS) {
        const value = varsFor(f, step)[name];
        expect(value, `${step}`).not.toMatch(REM_LITERAL);
        expect(value, `${step} alpha unit`).toContain('var(--ai-unit-alpha)');
        expect(value, `${step} step`).toContain(`var(--ai-scale-${step})`);
        expect(value, `${step} is not a size: no --ai-scale`).not.toMatch(/var\(--ai-scale\)/);
        expect(value, `${step} no blur unit`).not.toContain('--ai-unit-blur');
        expect(value, `${step} no clamp (it is not a colour alpha)`).not.toContain('min(');
        for (const other of OTHER_UNITS) expect(value, `${step} no ${other}`).not.toContain(`--ai-unit-${other}`);
      }
    });
    it(`${f.name} ${name} [unitless]: ratio law on the step-scaled part, invariant under --ai-scale, scaled by the alpha unit only`, () => {
      const md = delta(varsFor(f, 'md')[name]);
      expect(md, 'md part').toBeCloseTo(v.free! - off, 9);
      for (const step of STEPS) {
        const value = varsFor(f, step)[name];
        expect(delta(value) / md, `${step} ratio`).toBeCloseTo(STEP_MULTIPLIERS[step as Size5], 9);
        for (const k of SCALES) expect(delta(value, k), `${step} @${k}`).toBeCloseTo(delta(value), 12);
        expect(delta(value, 1, scaledUnits(['alpha'], 2)), `${step} alpha unit x2`).toBeCloseTo(delta(value) * 2, 9);
        expect(delta(value, 1, scaledUnits(['blur', ...OTHER_UNITS], 2)), `${step} other units x2`).toBeCloseTo(delta(value), 12);
      }
    });
    it(`${f.name} ${name} [unitless]: strictly increasing along the ladder`, () => {
      const nums = STEPS.map((s) => evalFree(varsFor(f, s)[name]));
      for (let i = 1; i < nums.length; i++) expect(nums[i], `${name} ${STEPS[i]}`).toBeGreaterThan(nums[i - 1]);
    });
  }

  it('a negative shadow spread stays negative on every step', () => {
    const f = FIELDS.find((x) => x.name === 'PopupShadowDepth')!;
    const v = f.old['--ai-popup-shadow'];
    for (const s of STEPS) expect(parseChecked(varsFor(f, s)['--ai-popup-shadow'], v).lengths[2], s).toBeLessThan(0);
  });

  it('a two-layer shadow keeps both layers on every step, each with its own alpha (Toast)', () => {
    const f = FIELDS.find((x) => x.name === 'ToastShadowDepth')!;
    for (const s of STEPS) {
      const p = parseChecked(varsFor(f, s)['--ai-toast-shadow'], f.old['--ai-toast-shadow']);
      expect(p.lengths, s).toHaveLength(6);
      expect(p.alphas, s).toHaveLength(2);
      expect(p.alphas[0], s).toBeGreaterThan(p.alphas[1]);
    }
  });
});

describe("ruling 2: 'none' is the bare word for shadows and a bare 0 for lengths, and unknown where the field did not opt in", () => {
  for (const f of FIELDS.filter((x) => x.none)) {
    for (const [name, v] of Object.entries(f.old)) {
      const want = v.kind === 'shadow' ? 'none' : '0';
      it(`${f.name} ${name}: 'none' emits exactly '${want}'`, () => {
        expect(varsFor(f, 'none')[name]).toBe(want);
      });
    }
  }

  for (const f of FIELDS.filter((x) => !x.none)) {
    it(`${f.name}: 'none' is rejected and resolves to the default step 'md'`, () => {
      expect(varsFor(f, 'none')).toEqual(varsFor(f, 'md'));
    });
  }

  it('the opt-ins are exactly the six shadows and the five blur/recede/fade fields', () => {
    expect(FIELDS.filter((f) => f.none).map((f) => f.name).sort()).toEqual([
      'AlertDialogBackdropBlur', 'ChartTooltipShadow', 'ContextMenuShadowDepth', 'DrawerBackdrop', 'DropdownMenuShadowDepth', 'HoverCardShadowDepth',
      'ModalBackdropBlur', 'ModalNestedRecede', 'PopupShadowDepth', 'ScrollAreaEdgeFade', 'ToastShadowDepth',
    ]);
  });

  it('no output keeps the old zero spellings 0rem / 0px', () => {
    for (const f of FIELDS) {
      for (const name of Object.keys(f.old)) {
        for (const step of validValues(f)) expect(varsFor(f, step)[name], `${f.name} ${step}`).not.toMatch(/(^|\s)0(rem|px)\b/);
      }
    }
  });
});

describe('ruling 3: unknown or legacy stored values resolve to the field default step and never throw', () => {
  for (const f of FIELDS) {
    it(`${f.name}: legacy words, junk and out-of-ladder steps equal the 'md' output`, () => {
      const want = varsFor(f, 'md');
      for (const bad of unknownValues(f)) {
        expect(() => varsFor(f, bad), `${f.slice}.${f.key} ${JSON.stringify(bad)}`).not.toThrow();
        expect(varsFor(f, bad), `${f.slice}.${f.key} ${JSON.stringify(bad)}`).toEqual(want);
      }
    });
  }

  it('the old words are unknown to the new fields, not aliases (subtle is not sm, elevated is not lg)', () => {
    for (const f of FIELDS) {
      for (const w of ['subtle', 'elevated', 'heavy', 'strong', 'bold', 'light', 'normal', 'dark']) {
        expect(varsFor(f, w), `${f.name} ${w}`).toEqual(varsFor(f, 'md'));
      }
    }
  });
});

describe('ruling 3: overrides and getSparseVariables emit only touched variables', () => {
  for (const f of FIELDS) {
    it(`${f.name}: a partial override emits exactly the variables this field changes, with the merged values`, () => {
      const slice = sliceOf(f.slice);
      // ground truth, by differential: the variables whose value differs across the field's own values
      const outs = validValues(f).map((v) => varsFor(f, v));
      const touched = new Set<string>();
      for (const k of Object.keys(outs[0])) if (outs.some((o) => o[k] !== outs[0][k])) touched.add(k);
      expect([...touched].sort(), 'the field changes at least its own variables').toEqual(expect.arrayContaining(Object.keys(f.old).sort()));
      const sparse = getSparseVariables(slice, patchWith(f, 'lg'));
      expect(Object.keys(sparse).sort()).toEqual([...touched].sort());
      const full = varsFor(f, 'lg');
      for (const [k, v] of Object.entries(sparse)) expect(v, k).toBe(full[k]);
      // 'lg' is a real step now: it differs from the default's output in every variable of the field
      const md = varsFor(f, 'md');
      for (const name of Object.keys(f.old)) expect(sparse[name], `${name} at lg differs from md`).not.toBe(md[name]);
    });
  }

  it('an empty override emits nothing, and an override of only `undefined` emits nothing', () => {
    for (const f of FIELDS) {
      const slice = sliceOf(f.slice);
      expect(getSparseVariables(slice, {}), f.slice).toEqual({});
      expect(getSparseVariables(slice, undefinedPatch(f)), f.slice).toEqual({});
    }
  });

  it('a legacy value in an override falls back to the field default, without throwing', () => {
    for (const f of FIELDS) {
      const slice = sliceOf(f.slice);
      expect(() => getSparseVariables(slice, patchWith(f, 'subtle')), f.slice).not.toThrow();
      expect(getSparseVariables(slice, patchWith(f, 'subtle')), f.slice).toEqual(getSparseVariables(slice, patchWith(f, 'md')));
    }
  });

  it('changing one field leaves the other fields of the same slice out (modal, chart)', () => {
    expect(sparseKeys('modal', { backdrop: setTo({ step: 'lg' }) })).toEqual(['--ai-modal-backdrop-blur']);
    expect(sparseKeys('modal', { overlay: setTo({ step: 'lg' }) })).toEqual(['--ai-modal-overlay-bg']);
    expect(sparseKeys('modal', { recede: setTo({ step: 'lg' }) })).toEqual(['--ai-modal-nested-scale-step']);
    // #1308 step 7 batch 2: the two-group slices are grouped, one group per old field
    expect(sparseKeys('alertdialog', { backdrop: setTo({ step: 'lg' }) })).toEqual(['--ai-alertdialog-backdrop-blur']);
    expect(sparseKeys('alertdialog', { overlay: setTo({ step: 'lg' }) })).toEqual(['--ai-alertdialog-overlay-bg']);
    expect(sparseKeys('popup', { shadow: setTo({ step: 'lg' }) })).toEqual(['--ai-popup-shadow']);
    expect(sparseKeys('hoverCard', { shadow: setTo({ step: 'lg' }) })).toEqual(['--ai-hovercard-shadow']);
    expect(sparseKeys('dropdownmenu', { shadow: setTo({ step: 'lg' }) })).toEqual(['--ai-dropdownmenu-shadow']);
    expect(sparseKeys('contextmenu', { shadow: setTo({ step: 'lg' }) })).toEqual(['--ai-contextmenu-shadow']);
    expect(sparseKeys('toast', { shadow: setTo({ step: 'lg' }) })).toEqual(['--ai-toast-shadow']);
    // #1308 step 7 batch 5: Chart is grouped (`tooltip` and `hover`, each a `{ step }`)
    expect(sparseKeys('chart', { tooltip: setTo({ step: 'lg' }) })).toEqual(['--ai-chart-tooltip-shadow']);
    expect(sparseKeys('chart', { hover: setTo({ step: 'lg' }) })).toEqual(['--ai-chart-hover-brightness', '--ai-chart-hover-ring-width']);
  });

  function sparseKeys(id: string, o: Record<string, unknown>): string[] {
    return Object.keys(getSparseVariables(sliceOf(id), o)).sort();
  }
});

describe('ruling 3: zero rem literals for these fields in the touched slice files', () => {
  // The literals that stay because they are not intensity fields in this batch
  // (a hairline border, the toast accent stripe). The drawer keeps none since #1240.
  // Anything else that carries a rem value in these files is a leftover.
  type Keep = string | RegExp;
  const FILES: Array<{ file: string; keep: Keep[] }> = [
    { file: 'Chart/ChartSlice.tsx', keep: [] },
    { file: 'ContextMenu/ContextMenuSlice.tsx', keep: [] },
    { file: 'DropdownMenu/DropdownMenuSlice.tsx', keep: [] },
    { file: 'HoverCard/HoverCardSlice.tsx', keep: ['0.0625rem solid var(--ai-color-border, #e5e7eb)'] },
    { file: 'Overlay/PopupSlice.tsx', keep: ['0.0625rem solid var(--ai-color-border, #e5e7eb)'] },
    { file: 'Toast/ToastSlice.tsx', keep: [] },
    { file: 'Overlay/ModalSlice.tsx', keep: [] },
    { file: 'AlertDialog/AlertDialogSlice.tsx', keep: [] },
    { file: 'Overlay/DrawerSlice.tsx', keep: [] },
    { file: 'ScrollArea/ScrollAreaSlice.tsx', keep: [] },
  ];

  /** Every string/template literal in executable text that holds a rem value. */
  function remLiterals(src: string): string[] {
    const code = stripComments(src);
    const out: string[] = [];
    for (const m of code.matchAll(/(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) if (REM_LITERAL.test(m[2])) out.push(m[2]);
    return out;
  }
  const kept = (l: string, keep: Keep[]) => keep.some((k) => (typeof k === 'string' ? k === l : k.test(l)));

  for (const { file, keep } of FILES) {
    it(`${file} keeps no intensity rem literal`, () => {
      const left = remLiterals(fs.readFileSync(path.join(ROOT, 'components', file), 'utf8')).filter((l) => !kept(l, keep));
      expect(left, `${file} still holds: ${left.join(' | ')}`).toEqual([]);
    });
  }

  it('every touched slice file is scanned (one per slice with a field)', () => {
    expect(FILES).toHaveLength(SLICE_IDS.length);
  });

  it('the scan can fail (self-test of the literal finder)', () => {
    expect(remLiterals("const a = { md: '0 0.25rem 0.75rem' };")).toEqual(['0 0.25rem 0.75rem']);
    expect(remLiterals('const p = `${s.width}rem`;')).toEqual(['${s.width}rem']);
    expect(remLiterals("// '1rem' in a comment\nconst a = 'calc(var(--ai-unit-blur) * 1)';")).toEqual([]);
    expect(remLiterals("const g = '0rem'; const s = '1.5rem';").filter((l) => !kept(l, ['0rem']))).toEqual(['1.5rem']);
  });
});

describe('ruling 3: the components that read these variables carry no rem fallback', () => {
  const VARS = [...new Set(ALL_VARS.map((x) => x.name))];

  function walk(dir: string, out: string[] = []): string[] {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (/\.(ts|tsx)$/.test(e.name) && !/Slice\.tsx?$/.test(e.name)) out.push(p);
    }
    return out;
  }

  /** Every `var(--name, fallback...)` for one of the variables, balanced to its closing paren. */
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

  it('no component writes var(--<intensity variable>, ...rem...)', () => {
    const bad: string[] = [];
    for (const file of walk(path.join(ROOT, 'components'))) {
      if (file.includes('__tests__')) continue;
      for (const h of fallbacks(stripComments(fs.readFileSync(file, 'utf8')))) {
        if (REM_LITERAL.test(h)) bad.push(`${path.relative(ROOT, file)}: ${h}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('the scan can fail (self-test of the fallback finder)', () => {
    const hits = fallbacks("boxShadow: 'var(--ai-popup-shadow, 0 0.625rem 1.5625rem -0.3125rem rgba(0,0,0,0.15))'");
    expect(hits).toHaveLength(1);
    expect(REM_LITERAL.test(hits[0])).toBe(true);
    expect(fallbacks("boxShadow: 'var(--ai-popup-shadow)'")).toEqual([]);
  });
});

describe('ladder sanity (guards the oracle itself)', () => {
  it('the table covers exactly the 14 fields of the issue, each once', () => {
    expect(new Set(FIELDS.map((f) => f.name)).size).toBe(14);
    expect(FIELDS.filter((f) => f.none)).toHaveLength(11);
    expect(FIELDS.flatMap((f) => Object.keys(f.old))).toHaveLength(15);
    expect(SLICE_IDS).toHaveLength(10);
  });

  it('the evaluator agrees with a hand computation on the blur and alpha formulas (self-test of the oracle)', () => {
    // 0.5rem x scale 1.5 x lg 1.5 x factor 0.5 = 0.5625 ; alpha 0.5 x lg 1.5 x 0.3 = 0.225 at any scale
    expect(parseVar(resolveSize('blur', 'lg', 0.5), 1.5).lengths).toEqual([expect.closeTo(0.5625, 12)]);
    for (const k of SCALES) expect(parseVar(`rgba(0, 0, 0, ${resolveSize('alpha', 'lg', 0.3)})`, k).alphas).toEqual([expect.closeTo(0.225, 12)]);
    // the clamp: 0.5 x xl 2 x 4 = 4 -> 1
    expect(parseVar(resolveSize('alpha', 'xl', 4)).alphas).toEqual([1]);
    expect(parseVar('0 calc(var(--ai-unit-blur) * 1) none').lengths).toEqual([0.5]);
    expect(parseVar('none')).toEqual({ lengths: [], alphas: [] });
  });

  it('every oracle value is finite, every alpha is in (0, 1]', () => {
    for (const { v } of ALL_VARS) {
      for (const n of [...v.lengths, ...v.alphas, ...(v.free === undefined ? [] : [v.free])]) expect(Number.isFinite(n)).toBe(true);
      for (const a of v.alphas) { expect(a).toBeGreaterThan(0); expect(a).toBeLessThanOrEqual(1); }
    }
  });

  it('the two unitless variables are the recede step (offset 0) and the chart hover brightness (offset 1), by arbiter ruling', () => {
    const u: IntensityField[] = FIELDS.filter((f) => Object.values(f.old).some((v) => v.kind === 'unitless'));
    expect(u.map((f) => f.name)).toEqual(['ModalNestedRecede', 'ChartHoverEmphasis']);
    expect(ALL_VARS.filter((x) => x.v.kind === 'unitless').map((x) => [x.v.free, x.v.offset])).toEqual([[0.04, 0], [1.1, 1]]);
  });
});
