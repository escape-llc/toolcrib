/**
 * Issue #1210 (campaign #1202, phase 2B): every control-size and thickness slice
 * field moves onto the scale (`resolveSize`, domains `control` and `thickness`).
 * Example-based laws.
 *
 * Oracles: the issue's rulings 1-7 and the formula `value = unit x scale x step x
 * factor` (CSS Values 4 `calc()`, evaluated by the independent evaluator in
 * testUtils/cssCalc.ts); the per-field pre-change `normal`/`md` rem values as they
 * stood on main at 73eadfc (testUtils/controlFields.ts) as the regression oracle
 * for "md at scale 1 equals the old value" and for nothing else. The per-field
 * factor is unknown to the tests, so every law is factor-free:
 *   - md at scale 1 == old md (exact, per token);
 *   - value(step) = value(md) x STEP_MULTIPLIERS[step];
 *   - value(scale k) = k x value(scale 1); doubling the field's own domain unit
 *     doubles it, doubling any other domain unit leaves it alone.
 *
 * TextScale is the one exception to the formula laws: its outputs are font sizes
 * (ratios of the master font size, typography-owned, ruling 3), so only the
 * mapping laws (md exact, ordering, default, unknown) apply to it.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getSparseVariables } from '../theme/slice';
import { setTo } from '../theme/patchAlgebra';
import { STEP_MULTIPLIERS, SIZE5_STEPS, SIZE3_STEPS, scaleVariables, resolveSize, type Size5, type Size3, type SizeNone } from '../theme/scale';
import { stripComments } from './testUtils/cssCalc';
import {
  FIELDS, SLICE_IDS, TEXT_OLD_FACTOR, TEXT_RAMP_PX, UNIT_VAR, OTHER_DOMAINS, doubleUnits, stepsOf, validValues, unknownValues,
  sliceOf, varsFor, evalVar, REM_LITERAL, type ControlField,
} from './testUtils/controlFields';
import { defaultOf, patchWith, undefinedPatch } from './testUtils/spacingFields';
import type { CarouselArrowSize, CarouselDotSize, CarouselSliceState } from '../components/Carousel/CarouselSlice';
import type { DatePickerCellSize } from '../components/DatePicker/DatePickerSlice';
import type { RadioGroupDotSize } from '../components/Form/RadioGroupSlice';
import type { SliderThumbSize, SliderTrackHeight } from '../components/Form/SliderSlice';
import type { ToggleControlSize } from '../components/Form/ToggleControlSlice';
import type { RatingIconSize } from '../components/Rating/RatingSlice';
import type { StepperSize } from '../components/Stepper/StepperSlice';
import type { TabSize } from '../components/TabStrip/TabSlice';
import type { ViewerNavButtonSize } from '../components/Viewer/ViewerSlice';
import type { TooltipSize } from '../components/Tooltip/TooltipSlice';
import type { TextScale } from '../components/Text/TextSlice';
import type { InputBorderWidth } from '../components/Form/InputSlice';
import type { SeparatorThickness } from '../components/Separator/SeparatorSlice';
import type { ScrollbarWidth } from '../components/ScrollArea/ScrollAreaSlice';
import type { UIGroupOverlap } from '../components/UIGroup/UIGroupSlice';

const SCALES = [0.5, 0.75, 1, 1.5, 2, 3];
const ROOT = path.resolve(__dirname, '..');
const BOX = FIELDS.filter((f) => f.domain !== null);
const TEXT = FIELDS.find((f) => f.slice === 'text')!;
/** Rows without a state patch: the ones whose sparse/override behaviour is the plain field. */
const PLAIN = FIELDS.filter((f) => !f.base);

/** Mutual assignability: `true` exactly when A and B are the same set of values. */
type Eq<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

describe('ruling 1: each exported type is the ladder (type-level, checked by tsc)', () => {
  it('the type names are kept and their definitions are Size5 / Size3 (+none) exactly', () => {
    // each element must be the literal `true`: a wrong definition is a tsc error naming the line
    const checks: true[] = [
      // control domain, Size3
      true as Eq<CarouselArrowSize, Size3>,
      true as Eq<CarouselDotSize, Size3>,
      true as Eq<CarouselSliceState['gap']['step'], Size3>, // #1308 step 7 batch 5: Carousel is grouped
      true as Eq<DatePickerCellSize, Size3>,
      true as Eq<RadioGroupDotSize, Size3>,
      true as Eq<SliderThumbSize, Size3>,
      true as Eq<ToggleControlSize, Size3>,
      true as Eq<RatingIconSize, Size3>,
      true as Eq<StepperSize, Size3>,
      true as Eq<TabSize, Size3>,
      true as Eq<ViewerNavButtonSize, Size3>,
      true as Eq<TooltipSize, Size3>,
      true as Eq<TextScale, Size3>,
      // thickness domain
      true as Eq<InputBorderWidth, Size5 | SizeNone>,
      true as Eq<SeparatorThickness, Size5 | SizeNone>,
      true as Eq<SliderTrackHeight, Size3>,
      true as Eq<ScrollbarWidth, Size3>,
      true as Eq<UIGroupOverlap, Size3 | SizeNone>,
    ];
    expect(checks).toHaveLength(18);
    // #1308 step 7 batch 5: grouped rows share the leaf `step`, so a row is its group too
    expect(new Set(FIELDS.map((f) => `${f.slice}.${f.group ?? ""}.${f.key}`)).size).toBe(18);
  });

  it('the old words no longer type-check in these fields', () => {
    // @ts-expect-error 'normal' left SliderTrackHeight
    const a: SliderTrackHeight = 'normal';
    // @ts-expect-error 'thin' left InputBorderWidth
    const b: InputBorderWidth = 'thin';
    // @ts-expect-error 'thick' left SeparatorThickness
    const c: SeparatorThickness = 'thick';
    // @ts-expect-error 'compact' left TextScale
    const d: TextScale = 'compact';
    // @ts-expect-error 'large' left TextScale
    const e: TextScale = 'large';
    // @ts-expect-error 'normal' left UIGroupOverlap
    const g: UIGroupOverlap = 'normal';
    // @ts-expect-error 'none' is not offered by ScrollbarWidth (it did not opt in)
    const h: ScrollbarWidth = 'none';
    // @ts-expect-error 'none' is not offered by StepperSize
    const i: StepperSize = 'none';
    // @ts-expect-error Size3 has no 'xl'
    const j: TabSize = 'xl';
    // @ts-expect-error Size3 has no 'xs' (TooltipSize was sm|md, now the full Size3)
    const k: TooltipSize = 'xs';
    // @ts-expect-error Size3 has no 'xs'
    const l: UIGroupOverlap = 'xs';
    // @ts-expect-error SliderTrackHeight is Size3, not Size5
    const m: SliderTrackHeight = 'xl';
    expect([a, b, c, d, e, g, h, i, j, k, l, m]).toHaveLength(12);
  });

  it('the new steps do type-check where the field offers them', () => {
    const xs: InputBorderWidth = 'xs';
    const none: SeparatorThickness = 'none';
    const lg: TooltipSize = 'lg';
    const text: TextScale = 'lg';
    const gone: UIGroupOverlap = 'none';
    expect([xs, none, lg, text, gone]).toHaveLength(5);
  });
});

describe('arbiter ruling 3: default rendering does not change (default step = old default value, exact where representable)', () => {
  for (const f of PLAIN) {
    it(`${f.slice}.${f.key} defaults to '${f.def}'`, () => {
      expect(defaultOf(f)).toBe(f.def);
    });
  }

  const target = (f: ControlField) => ({ ...f.old, ...f.oldDefault });
  for (const f of PLAIN.filter((x) => x.defaultExact)) {
    it(`${f.name}: the default state at scale 1 equals the OLD DEFAULT value exactly`, () => {
      const s = sliceOf(f.slice);
      const vars = s.getCSSVariables(s.defaultState) as Record<string, string>;
      for (const [name, tokens] of Object.entries(target(f))) {
        const got = evalVar(f, vars, name, 1);
        expect(got, name).toHaveLength(tokens.length);
        got.forEach((n, i) => expect(n, `${name}[${i}]`).toBeCloseTo(tokens[i], 9));
      }
    });
  }

  for (const f of PLAIN.filter((x) => !x.defaultExact)) {
    it(`${f.name}: documented drift, the old default is not on the ladder, so the mapped step '${f.def}' is the default`, () => {
      for (const [name, tokens] of Object.entries(target(f))) {
        for (const step of validValues(f)) {
          evalVar(f, varsFor(f, step), name, 1).forEach((n, i) => expect(n, `${step} ${name}`).not.toBeCloseTo(tokens[i], 9));
        }
      }
    });
  }

  it('the documented exceptions are exactly UIGroupOverlap', () => {
    expect(PLAIN.filter((f) => !f.defaultExact).map((f) => f.name)).toEqual(['UIGroupOverlap']);
  });

  it('where the old default was thin (0.0625rem) on a Size5 thickness field, the default is xs', () => {
    expect(PLAIN.filter((f) => f.oldDefault && f.defaultExact).map((f) => `${f.name}=${f.def}`).sort()).toEqual(['InputBorderWidth=xs', 'SeparatorThickness=xs']);
  });
});

describe('ruling 1: md at scale 1 equals the pre-change normal/md value exactly', () => {
  for (const f of FIELDS) {
    it(`${f.name}: ${Object.keys(f.old).length} variable(s) at 'md' evaluate to the old rem tokens`, () => {
      const vars = varsFor(f, 'md');
      for (const [name, oldTokens] of Object.entries(f.old)) {
        expect(vars[name], `${f.slice} ${name} is emitted`).toBeTypeOf('string');
        const got = evalVar(f, vars, name, 1);
        expect(got, `${name}: ${vars[name]}`).toHaveLength(oldTokens.length);
        got.forEach((n, i) => expect(n, `${name}[${i}]`).toBeCloseTo(oldTokens[i], 9));
      }
    });
  }
});

describe('ruling 2: value = unit x scale x step x factor, as calc over the scale variables', () => {
  for (const f of BOX) {
    const unit = UNIT_VAR[f.domain!];

    it(`${f.name}: no step emits a rem literal; each non-none step cites its own ${f.domain} unit, --ai-scale and step, and no other domain's unit`, () => {
      for (const step of validValues(f)) {
        const vars = varsFor(f, step);
        for (const name of Object.keys(f.old)) {
          const v = vars[name];
          expect(v, `${step} ${name}`).not.toMatch(REM_LITERAL);
          if (step === 'none' || f.derived?.includes(name)) continue;
          expect(v, `${step} ${name}`).toContain(`var(${unit})`);
          expect(v, `${step} ${name}`).toContain('var(--ai-scale)');
          expect(v, `${step} ${name}`).toContain(`var(--ai-scale-${step})`);
          for (const other of OTHER_DOMAINS(f.domain!)) expect(v, `${step} ${name} must not cite ${other}`).not.toContain(`var(--ai-unit-${other})`);
        }
      }
    });

    it(`${f.name}: ratio law, value(step) = value(md) x STEP_MULTIPLIERS[step], token by token`, () => {
      const md = varsFor(f, 'md');
      for (const step of stepsOf(f)) {
        const vars = varsFor(f, step);
        for (const name of Object.keys(f.old)) {
          const a = evalVar(f, vars, name, 1);
          const b = evalVar(f, md, name, 1);
          expect(a.length, `${step} ${name}`).toBe(b.length);
          a.forEach((n, i) => expect(n / b[i], `${step} ${name}[${i}]`).toBeCloseTo(STEP_MULTIPLIERS[step as Size5], 9));
        }
      }
    });

    it(`${f.name}: --ai-scale linearity (k x at scale 1)`, () => {
      for (const step of stepsOf(f)) {
        const vars = varsFor(f, step);
        for (const name of Object.keys(f.old)) {
          const base = evalVar(f, vars, name, 1);
          for (const k of SCALES) {
            evalVar(f, vars, name, k).forEach((n, i) => expect(n, `${step} ${name}[${i}] @${k}`).toBeCloseTo(base[i] * k, 9));
          }
        }
      }
    });

    it(`${f.name}: the ${f.domain} unit is the multiplicand and no other domain unit matters`, () => {
      const base = scaleVariables()[unit];
      for (const step of stepsOf(f)) {
        const vars = varsFor(f, step);
        for (const name of Object.keys(f.old)) {
          const one = evalVar(f, vars, name, 1);
          const doubled = evalVar(f, vars, name, 1, { [unit]: `calc(${base} * 2)` });
          doubled.forEach((n, i) => expect(n, `${step} ${name}[${i}] unit x2`).toBeCloseTo(one[i] * 2, 9));
          const others = evalVar(f, vars, name, 1, doubleUnits(OTHER_DOMAINS(f.domain!)));
          others.forEach((n, i) => expect(n, `${step} ${name}[${i}] other units x2`).toBeCloseTo(one[i], 9));
        }
      }
    });

    it(`${f.name}: the ladder is monotonic in magnitude, strictly increasing`, () => {
      for (const name of Object.keys(f.old)) {
        const seq = stepsOf(f).map((s) => evalVar(f, varsFor(f, s), name, 1).map(Math.abs));
        for (let t = 0; t < seq[0].length; t++) {
          for (let i = 1; i < seq.length; i++) expect(seq[i][t], `${name}[${t}] ${stepsOf(f)[i]}`).toBeGreaterThan(seq[i - 1][t]);
        }
      }
    });
  }

  it('a negative overlap stays negative on every step (UIGroupOverlap)', () => {
    const f = FIELDS.find((x) => x.slice === 'uigroup')!;
    for (const s of stepsOf(f)) expect(evalVar(f, varsFor(f, s), '--ai-uigroup-overlap')[0], s).toBeLessThan(0);
  });
});

describe('ruling 2: derived dimensions stay consistent on every step', () => {
  const toggle = FIELDS.find((f) => f.slice === 'togglecontrol')!;
  const num = (f: ControlField, vars: Record<string, string>, name: string) => evalVar(f, vars, name)[0];
  const W = '--ai-togglecontrol-switch-width';
  const H = '--ai-togglecontrol-switch-height';
  const T = '--ai-togglecontrol-switch-thumb-size';
  const I = '--ai-togglecontrol-switch-thumb-inset';
  const D = '--ai-togglecontrol-switch-thumb-travel';

  it('switch geometry: thumb + 2 x inset + travel = width, and thumb + 2 x inset = height (true of all three pre-change sizes)', () => {
    for (const step of stepsOf(toggle)) {
      const v = varsFor(toggle, step);
      expect(num(toggle, v, T) + 2 * num(toggle, v, I) + num(toggle, v, D), `${step} width`).toBeCloseTo(num(toggle, v, W), 9);
      expect(num(toggle, v, T) + 2 * num(toggle, v, I), `${step} height`).toBeCloseTo(num(toggle, v, H), 9);
    }
  });

  it('switch geometry holds at any --ai-scale', () => {
    for (const k of SCALES) {
      const v = varsFor(toggle, 'lg');
      const n = (name: string) => evalVar(toggle, v, name, k)[0];
      expect(n(T) + 2 * n(I) + n(D), `@${k}`).toBeCloseTo(n(W), 9);
    }
  });

  const slider = FIELDS.find((f) => f.name === 'SliderThumbSize')!;
  const cap = FIELDS.find((f) => f.name === 'SliderThumbSize[cap]')!;
  it('slider thumb: round is size x size; the cap is 0.6 x size wide and 1.2 x size tall, on every step', () => {
    for (const step of stepsOf(slider)) {
      const r = varsFor(slider, step);
      const c = varsFor(cap, step);
      const size = evalVar(slider, r, '--ai-slider-thumb-size')[0];
      expect(evalVar(slider, r, '--ai-slider-thumb-width')[0], `${step} round w`).toBeCloseTo(size, 9);
      expect(evalVar(slider, r, '--ai-slider-thumb-height')[0], `${step} round h`).toBeCloseTo(size, 9);
      expect(evalVar(cap, c, '--ai-slider-thumb-size')[0], `${step} cap size`).toBeCloseTo(size, 9);
      expect(evalVar(cap, c, '--ai-slider-thumb-width')[0], `${step} cap w`).toBeCloseTo(size * 0.6, 9);
      expect(evalVar(cap, c, '--ai-slider-thumb-height')[0], `${step} cap h`).toBeCloseTo(size * 1.2, 9);
    }
  });
});

describe('ruling 1/3: TextScale maps compact/normal/large onto sm/md/lg without moving the font ramp', () => {
  const sizeVars = Object.keys(TEXT.old);
  // px values (#1238): master 16 x ratio x scale factor
  const px = (step: string, name: string) => evalVar(TEXT, varsFor(TEXT, step), name)[0];

  it('md is the master x ratio ramp exactly in px, and the ramp is ordered xs < sm < md < lg < xl', () => {
    const seq = sizeVars.map((n) => px('md', n));
    expect(seq).toEqual(Object.values(TEXT_RAMP_PX).map((x) => expect.closeTo(x, 9)));
    for (let i = 1; i < seq.length; i++) expect(seq[i]).toBeGreaterThan(seq[i - 1]);
  });

  it('sm is the md ramp x 0.9 and lg is the md ramp x 1.125 (the issue maps compact=sm, large=lg)', () => {
    const rampKeys = Object.keys(TEXT_RAMP_PX) as Array<keyof typeof TEXT_RAMP_PX>;
    sizeVars.forEach((name, i) => {
      expect(px('sm', name), `sm ${name}`).toBeCloseTo(TEXT_RAMP_PX[rampKeys[i]] * TEXT_OLD_FACTOR.sm, 3);
      expect(px('lg', name), `lg ${name}`).toBeCloseTo(TEXT_RAMP_PX[rampKeys[i]] * TEXT_OLD_FACTOR.lg, 3);
    });
  });

  it('every variable grows strictly sm < md < lg', () => {
    for (const name of sizeVars) {
      expect(px('md', name)).toBeGreaterThan(px('sm', name));
      expect(px('lg', name)).toBeGreaterThan(px('md', name));
    }
  });
});

describe("ruling 4: 'none' is a bare 0 where the field opted in, and unknown where it did not", () => {
  for (const f of FIELDS.filter((x) => x.none)) {
    it(`${f.name}: 'none' emits exactly '0' for every variable`, () => {
      const vars = varsFor(f, 'none');
      for (const name of Object.keys(f.old)) expect(vars[name], name).toBe('0');
    });
  }

  for (const f of FIELDS.filter((x) => !x.none)) {
    it(`${f.name}: 'none' is rejected and resolves to the default step '${f.def}'`, () => {
      expect(varsFor(f, 'none')).toEqual(varsFor(f, f.def));
    });
  }

  it('the opt-ins are exactly InputBorderWidth, SeparatorThickness and UIGroupOverlap', () => {
    expect(FIELDS.filter((f) => f.none).map((f) => f.name).sort()).toEqual(['InputBorderWidth', 'SeparatorThickness', 'UIGroupOverlap']);
  });
});

describe('ruling 2: unknown or legacy stored values resolve to the field default step and never throw', () => {
  for (const f of FIELDS) {
    it(`${f.name}: legacy words, junk and out-of-ladder steps equal the '${f.def}' output`, () => {
      const want = varsFor(f, f.def);
      for (const bad of unknownValues(f)) {
        expect(() => varsFor(f, bad), `${f.slice}.${f.key} ${JSON.stringify(bad)}`).not.toThrow();
        expect(varsFor(f, bad), `${f.slice}.${f.key} ${JSON.stringify(bad)}`).toEqual(want);
      }
    });
  }

  it('the old thickness words are unknown to the new fields, not aliases (thin is not sm)', () => {
    for (const f of FIELDS.filter((x) => x.domain === 'thickness')) {
      for (const w of ['thin', 'normal', 'thick']) expect(varsFor(f, w), `${f.name} ${w}`).toEqual(varsFor(f, f.def));
    }
  });
});

describe('ruling 2: overrides and getSparseVariables emit only touched variables', () => {
  for (const f of PLAIN) {
    it(`${f.name}: a partial override emits exactly the variables this field changes, with the merged values`, () => {
      const slice = sliceOf(f.slice);
      // ground truth, by differential: the variables whose value differs across the field's own values
      const outs = validValues(f).map((v) => varsFor(f, v));
      const touched = new Set<string>();
      for (const k of Object.keys(outs[0])) if (outs.some((o) => o[k] !== outs[0][k])) touched.add(k);
      expect([...touched].sort(), 'the field changes at least its own variables').toEqual(
        expect.arrayContaining(Object.keys(f.old).sort()),
      );
      const step = f.ladder === 'S5' ? 'xl' : 'lg';
      const sparse = getSparseVariables(slice, patchWith(f, step));
      // a sum group (the slider thumb) emits every variable it owns, including those this field never changes (`groupVars`)
      expect(Object.keys(sparse).sort()).toEqual([...touched, ...(f.groupVars ?? [])].sort());
      const full = varsFor(f, step);
      for (const [k, v] of Object.entries(sparse)) expect(v, k).toBe(full[k]);
    });
  }

  it('an empty override emits nothing, and an override of only `undefined` emits nothing', () => {
    for (const f of PLAIN) {
      const slice = sliceOf(f.slice);
      expect(getSparseVariables(slice, {}), f.slice).toEqual({});
      expect(getSparseVariables(slice, undefinedPatch(f)), f.slice).toEqual({});
    }
  });

  it('a legacy value in an override falls back to the field default, without throwing', () => {
    for (const f of PLAIN) {
      const slice = sliceOf(f.slice);
      expect(() => getSparseVariables(slice, patchWith(f, 'compact')), f.slice).not.toThrow();
      expect(getSparseVariables(slice, patchWith(f, 'compact')), f.slice).toEqual(getSparseVariables(slice, patchWith(f, f.def)));
    }
  });

  it('changing one field leaves the other fields of the same slice out (carousel, slider)', () => {
    // #1308 step 7 batch 5: Carousel is grouped; an override is a group patch
    const car = sparseKeys('carousel', { arrow: setTo({ step: 'xl' }) });
    expect(car).toEqual(['--ai-carousel-arrow-size']);
    expect(sparseKeys('carousel', { gap: setTo({ step: 'lg' }) })).toEqual(['--ai-carousel-slide-gap']);
    // #1308 step 7 batch 7: Slider is grouped (`trackHeight` is a `{ step }`)
    expect(sparseKeys('slider', { trackHeight: setTo({ step: 'lg' }) })).toEqual(['--ai-slider-track-height']);
  });

  function sparseKeys(id: string, o: Record<string, unknown>): string[] {
    return Object.keys(getSparseVariables(sliceOf(id), o)).sort();
  }
});

describe('ruling 2: zero rem literals for these fields in the touched slice files', () => {
  // The literals that stay because they are not box-size fields in this batch (the
  // typography-owned font sizes, a gradient centre line, the edge fade, borders).
  // Anything else that carries a rem value in these files is a leftover sizer.
  type Keep = string | RegExp;
  const FILES: Array<{ file: string; keep: Keep[] }> = [
    { file: 'Carousel/CarouselSlice.tsx', keep: [] },
    { file: 'DatePicker/DatePickerSlice.tsx', keep: [] },
    { file: 'Form/InputSlice.tsx', keep: [] },
    { file: 'Form/RadioGroupSlice.tsx', keep: [] },
    { file: 'Form/SliderSlice.tsx', keep: [/linear-gradient\(/] },
    { file: 'Form/ToggleControlSlice.tsx', keep: [] },
    { file: 'Rating/RatingSlice.tsx', keep: [] },
    { file: 'ScrollArea/ScrollAreaSlice.tsx', keep: ['1.5rem', '3rem'] },
    { file: 'Separator/SeparatorSlice.tsx', keep: [] },
    { file: 'Stepper/StepperSlice.tsx', keep: [] },
    { file: 'TabStrip/TabSlice.tsx', keep: ['0.0625rem solid var(--ai-color-border, #e5e7eb)'] },
    { file: 'Tooltip/TooltipSlice.tsx', keep: [] },
    { file: 'UIGroup/UIGroupSlice.tsx', keep: [] },
    { file: 'Viewer/ViewerSlice.tsx', keep: [] },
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
    it(`${file} keeps no box-size rem literal`, () => {
      const left = remLiterals(fs.readFileSync(path.join(ROOT, 'components', file), 'utf8')).filter((l) => !kept(l, keep));
      expect(left, `${file} still holds: ${left.join(' | ')}`).toEqual([]);
    });
  }

  it('every touched slice file is scanned (one per slice with a field, Text excluded: its ramp is typography-owned)', () => {
    expect(FILES).toHaveLength(SLICE_IDS.filter((id) => id !== 'text').length);
  });

  it('the scan can fail (self-test of the literal finder)', () => {
    expect(remLiterals("const a = { md: '0.5rem 0.75rem' };")).toEqual(['0.5rem 0.75rem']);
    expect(remLiterals('const p = `${s.width}rem`;')).toEqual(['${s.width}rem']);
    expect(remLiterals("// '1rem' in a comment\nconst a = 'calc(var(--ai-unit-control) * 1)';")).toEqual([]);
    expect(remLiterals("const g = `linear-gradient(a 0.125rem)`; const s = '1.5rem';").filter((l) => !kept(l, [/linear-gradient\(/]))).toEqual(['1.5rem']);
  });
});

describe('ruling 2: the components that read these variables carry no rem fallback', () => {
  const VARS = [...new Set(BOX.flatMap((f) => Object.keys(f.old)))];

  function walk(dir: string, out: string[] = []): string[] {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (/\.(ts|tsx)$/.test(e.name) && !/Slice\.tsx?$/.test(e.name)) out.push(p);
    }
    return out;
  }

  /** Every `var(--name, fallback...)` for one of the variables, balanced to its closing paren. */
  function fallbacks(code: string): string[] {
    const hits: string[] = [];
    for (const name of VARS) {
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

  it('no component writes var(--<control or thickness variable>, ...rem...)', () => {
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
    const hits = fallbacks("width: 'var(--ai-carousel-arrow-size, 2.75rem)'");
    expect(hits).toHaveLength(1);
    expect(REM_LITERAL.test(hits[0])).toBe(true);
    expect(fallbacks("width: 'var(--ai-carousel-arrow-size)'")).toEqual([]);
  });
});

describe('ladder sanity (guards the oracle itself)', () => {
  it('the table covers exactly the 18 fields of the issue, each once (the slider thumb twice, under both shapes)', () => {
    expect(new Set(FIELDS.map((f) => f.name)).size).toBe(FIELDS.length);
    expect(FIELDS).toHaveLength(19);
    expect(BOX.filter((f) => f.domain === 'control' && !f.base)).toHaveLength(12);
    expect(BOX.filter((f) => f.domain === 'thickness')).toHaveLength(5);
    expect(FIELDS.filter((f) => f.ladder === 'S5')).toHaveLength(2);
    expect(FIELDS.filter((f) => f.ladder === 'S3')).toHaveLength(17);
    expect(SIZE3_STEPS.every((s) => (SIZE5_STEPS as readonly string[]).includes(s))).toBe(true);
  });

  it('the evaluator agrees with a hand computation on the control and thickness units (self-test of the oracle)', () => {
    // 2rem x scale 1.5 x lg 1.5 x factor 0.5 = 2.25 ; 0.125rem x 2 x xl 2 x factor 1 = 0.5
    const f = FIELDS[0];
    expect(evalVar(f, { x: resolveSize('control', 'lg', 0.5) }, 'x', 1.5)[0]).toBeCloseTo(2.25, 12);
    expect(evalVar(f, { x: resolveSize('thickness', 'xl', 1) }, 'x', 2)[0]).toBeCloseTo(0.5, 12);
    expect(evalVar(f, { x: resolveSize('control', 'none', 3) }, 'x', 2)).toEqual([0]);
  });

  it('every oracle value is a finite number', () => {
    const bad = (f: ControlField) => Object.values(f.old).flat().some((n) => !Number.isFinite(n));
    expect(FIELDS.filter(bad)).toEqual([]);
  });
});
