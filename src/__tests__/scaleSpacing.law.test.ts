/**
 * Issue #1208 (campaign #1202, phase 2A): every spacing-domain slice field moves
 * onto the scale (`resolveSize`, domain `space`). Example-based laws.
 *
 * Oracles: the issue's rulings 1-8 and the formula `value = unit x scale x step x
 * factor` (CSS Values 4 `calc()`, evaluated by the independent evaluator in
 * testUtils/cssCalc.ts); the per-field pre-change `normal` rem values as they
 * stood on main at 5e1859d (testUtils/spacingFields.ts) as the regression oracle
 * for "md at scale 1 equals the old normal value" and for nothing else. The
 * per-field factor is unknown to the tests, so every law is factor-free:
 *   - md at scale 1 == old normal (exact, per token);
 *   - value(step) = value(md) x STEP_MULTIPLIERS[step];
 *   - value(scale k) = k x value(scale 1); doubling --ai-unit-space doubles it.
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import fs from 'node:fs';
import path from 'node:path';
import { getSparseVariables } from '../theme/slice';
import { setTo } from '../theme/patchAlgebra';
import { STEP_MULTIPLIERS, SIZE5_STEPS, SIZE3_STEPS, scaleVariables, resolveSize, type Size5, type Size3, type SizeNone } from '../theme/scale';
import { stripComments } from './testUtils/cssCalc';
import {
  FIELDS, stepsOf, validValues, unknownValues, sliceOf, varsFor, evalTokens, REM_LITERAL, patchWith, undefinedPatch, defaultOf, type SpacingField,
} from './testUtils/spacingFields';
import type { CardPadding } from '../components/Card/CardSlice';
import type { AppShellDensity } from '../components/AppShell/AppShellSlice';
import type { ToolbarSlotGap } from '../components/Toolbar/ToolbarSlice';
import type { ButtonIconGap } from '../components/Form/ButtonSlice';
import type { TreeIndent, TreeItemGap } from '../components/Tree/TreeSlice';
import { drawerGrouped, type DrawerHeaderMargin, type DrawerSliceState } from '../components/Overlay/DrawerSlice';
import type { CollapsiblePadding } from '../components/Collapsible/CollapsibleSlice';
import type { AccordionHeaderPadding, AccordionItemGap } from '../components/Accordion/AccordionSlice';
import type { TogglePadding } from '../components/ToggleGroup/ToggleSlice';
import type { InputPadding } from '../components/Form/InputSlice';
import type { SelectPadding, SelectItemDensity } from '../components/Form/SelectSlice';
import type { ComboboxPadding, ComboboxItemDensity } from '../components/Form/ComboboxSlice';
import type { FileUploadDensity } from '../components/Form/FileUploadSlice';
import type { TableDensity } from '../components/DataTable/DataTableSlice';
import type { BreadcrumbGap } from '../components/Breadcrumb/BreadcrumbSlice';
import type { LabelGap } from '../components/Form/LabelSlice';
import type { RadioGroupGap } from '../components/Form/RadioGroupSlice';
import type { RatingGap } from '../components/Rating/RatingSlice';
import type { CommandPaletteItemDensity } from '../components/CommandPalette/CommandPaletteSlice';
import type { ContextMenuItemDensity } from '../components/ContextMenu/ContextMenuSlice';
import type { DropdownMenuItemDensity } from '../components/DropdownMenu/DropdownMenuSlice';
import type { SidebarItemGap } from '../components/Sidebar/SidebarSlice';

const SCALES = [0.5, 0.75, 1, 1.5, 2, 3];
const ROOT = path.resolve(__dirname, '..');

/** Mutual assignability: `true` exactly when A and B are the same set of values. */
type Eq<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

describe('ruling 1: each exported type is the ladder (type-level, checked by tsc)', () => {
  it('the type names are kept and their definitions are Size5 / Size3 (+none) exactly', () => {
    // each element must be the literal `true`: a wrong definition is a tsc error naming the line
    const checks: true[] = [
      // Size5 + none
      true as Eq<CardPadding, Size5 | SizeNone>,
      true as Eq<AppShellDensity, Size5 | SizeNone>,
      true as Eq<ToolbarSlotGap, Size5 | SizeNone>,
      true as Eq<ButtonIconGap, Size5 | SizeNone>,
      true as Eq<TreeIndent, Size5 | SizeNone>,
      true as Eq<DrawerHeaderMargin, Size5 | SizeNone>,
      // Size5
      true as Eq<CollapsiblePadding, Size5>,
      true as Eq<AccordionHeaderPadding, Size5>,
      true as Eq<TogglePadding, Size5>,
      true as Eq<InputPadding, Size5>,
      true as Eq<SelectPadding, Size5>,
      true as Eq<ComboboxPadding, Size5>,
      true as Eq<FileUploadDensity, Size5>,
      true as Eq<TableDensity, Size5>,
      true as Eq<BreadcrumbGap, Size5>,
      true as Eq<LabelGap, Size5>,
      true as Eq<RadioGroupGap, Size5>,
      true as Eq<RatingGap, Size5>,
      // Size3
      true as Eq<CommandPaletteItemDensity, Size3>,
      true as Eq<ContextMenuItemDensity, Size3>,
      true as Eq<DropdownMenuItemDensity, Size3>,
      true as Eq<ComboboxItemDensity, Size3>,
      true as Eq<SelectItemDensity, Size3>,
      // Size3 + none
      true as Eq<SidebarItemGap, Size3 | SizeNone>,
      true as Eq<AccordionItemGap, Size3 | SizeNone>,
      true as Eq<TreeItemGap, Size3 | SizeNone>,
      // `detached` leaves DrawerHeaderMargin and becomes the tag of the header sum (#1307)
      true as Eq<DrawerSliceState['header']['detached'], boolean>,
    ];
    expect(checks).toHaveLength(27);
    expect(FIELDS.map((f) => f.typeName)).toHaveLength(26);
  });

  it('the old words no longer type-check in these fields', () => {
    // @ts-expect-error 'compact' left CardPadding
    const a: CardPadding = 'compact';
    // @ts-expect-error 'normal' left SelectItemDensity
    const b: SelectItemDensity = 'normal';
    // @ts-expect-error 'spacious' left TableDensity
    const c: TableDensity = 'spacious';
    // @ts-expect-error 'detached' left DrawerHeaderMargin (it is a separate boolean now)
    const d: DrawerHeaderMargin = 'detached';
    // @ts-expect-error 'none' is not offered by BreadcrumbGap (it did not opt in)
    const e: BreadcrumbGap = 'none';
    // @ts-expect-error Size3 has no 'xl'
    const f: CommandPaletteItemDensity = 'xl';
    // @ts-expect-error Size3 has no 'xs'
    const g: SidebarItemGap = 'xs';
    expect([a, b, c, d, e, f, g]).toHaveLength(7);
  });
});

describe('ruling 2: default is the mapped step of the current default', () => {
  for (const f of FIELDS) {
    it(`${f.slice}.${f.key} defaults to '${f.def}'`, () => {
      expect(defaultOf(f)).toBe(f.def);
    });
  }

  it('the Drawer header is not detached by default', () => {
    expect((sliceOf('drawer').defaultState as Record<string, Record<string, unknown>>).header.detached).toBe(false);
  });
});

describe('ruling 2: md at scale 1 equals the pre-change normal value exactly', () => {
  for (const f of FIELDS) {
    it(`${f.typeName}: ${Object.keys(f.old).length} variable(s) at 'md' evaluate to the old normal rem tokens`, () => {
      const vars = varsFor(f, 'md');
      for (const [name, oldTokens] of Object.entries(f.old)) {
        expect(vars[name], `${f.slice} ${name} is emitted`).toBeTypeOf('string');
        const got = evalTokens(vars[name], 1);
        expect(got, `${name}: ${vars[name]}`).toHaveLength(oldTokens.length);
        got.forEach((n, i) => expect(n, `${name}[${i}]`).toBeCloseTo(oldTokens[i], 9));
      }
    });
  }
});

describe('ruling 2 + 5: value = unit x scale x step x factor, as calc over the scale variables', () => {
  for (const f of FIELDS) {
    it(`${f.typeName}: no step emits a rem literal and each non-none step cites the space unit, --ai-scale and its own step`, () => {
      for (const step of validValues(f)) {
        const vars = varsFor(f, step);
        for (const name of Object.keys(f.old)) {
          const v = vars[name];
          expect(v, `${step} ${name}`).not.toMatch(REM_LITERAL);
          if (step === 'none' || f.slice === 'table') continue; // table padding may reuse the global token
          expect(v, `${step} ${name}`).toContain('var(--ai-unit-space)');
          expect(v, `${step} ${name}`).toContain('var(--ai-scale)');
          expect(v, `${step} ${name}`).toContain(`var(--ai-scale-${step})`);
        }
      }
    });

    it(`${f.typeName}: ratio law, value(step) = value(md) x STEP_MULTIPLIERS[step], token by token`, () => {
      const md = varsFor(f, 'md');
      for (const step of stepsOf(f)) {
        const vars = varsFor(f, step);
        for (const name of Object.keys(f.old)) {
          if (f.noRatio?.includes(name)) continue;
          const a = evalTokens(vars[name], 1);
          const b = evalTokens(md[name], 1);
          expect(a.length, `${step} ${name}`).toBe(b.length);
          a.forEach((n, i) => {
            if (b[i] === 0) expect(n, `${step} ${name}[${i}] stays 0`).toBe(0);
            else expect(n / b[i], `${step} ${name}[${i}]`).toBeCloseTo(STEP_MULTIPLIERS[step as Size5], 9);
          });
        }
      }
    });

    it(`${f.typeName}: --ai-scale linearity (k x at scale 1) and the space unit is the multiplicand`, () => {
      for (const step of stepsOf(f)) {
        const vars = varsFor(f, step);
        for (const name of Object.keys(f.old)) {
          const base = evalTokens(vars[name], 1);
          for (const k of SCALES) {
            evalTokens(vars[name], k).forEach((n, i) => expect(n, `${step} ${name}[${i}] @${k}`).toBeCloseTo(base[i] * k, 9));
          }
          const doubled = evalTokens(vars[name], 1, { '--ai-unit-space': `calc(${scaleVariables()['--ai-unit-space']} * 2)` });
          doubled.forEach((n, i) => expect(n, `${step} ${name}[${i}] unit x2`).toBeCloseTo(base[i] * 2, 9));
        }
      }
    });

    it(`${f.typeName}: the ladder is monotonic, strictly increasing for every non-zero token`, () => {
      for (const name of Object.keys(f.old)) {
        const seq = stepsOf(f).map((s) => evalTokens(varsFor(f, s)[name], 1));
        for (let t = 0; t < seq[0].length; t++) {
          for (let i = 1; i < seq.length; i++) {
            if (seq[0][t] === 0 && seq[seq.length - 1][t] === 0) continue;
            expect(seq[i][t], `${name}[${t}] ${stepsOf(f)[i]}`).toBeGreaterThan(seq[i - 1][t]);
          }
        }
      }
    });
  }

  it('the table row height is monotonic, scales linearly with --ai-scale and has no rem literal', () => {
    const f = FIELDS.find((x) => x.slice === 'table')!;
    const name = '--ai-table-row-height';
    const seq = stepsOf(f).map((s) => evalTokens(varsFor(f, s)[name], 1)[0]);
    for (let i = 1; i < seq.length; i++) expect(seq[i], stepsOf(f)[i]).toBeGreaterThan(seq[i - 1]);
    for (const s of stepsOf(f)) {
      const v = varsFor(f, s)[name];
      expect(v).not.toMatch(REM_LITERAL);
      const base = evalTokens(v, 1)[0];
      for (const k of SCALES) expect(evalTokens(v, k)[0], `${s} @${k}`).toBeCloseTo(base * k, 9);
    }
  });
});

describe("ruling 1/2: 'none' is a real zero where the field opted in, and unknown where it did not", () => {
  for (const f of FIELDS.filter((x) => x.none)) {
    it(`${f.typeName}: 'none' makes every token 0 (no calc needed)`, () => {
      const vars = varsFor(f, 'none');
      for (const name of Object.keys(f.old)) {
        if (f.noneNonZero?.includes(name)) continue;
        const toks = evalTokens(vars[name], 1);
        expect(toks.length, name).toBeGreaterThan(0);
        for (const n of toks) expect(n, `${name}: ${vars[name]}`).toBe(0);
        expect(vars[name], name).not.toMatch(REM_LITERAL);
      }
    });
  }

  for (const f of FIELDS.filter((x) => !x.none)) {
    it(`${f.typeName}: 'none' is rejected and resolves to the default step '${f.def}'`, () => {
      expect(varsFor(f, 'none')).toEqual(varsFor(f, f.def));
    });
  }
});

describe('ruling 3: unknown or legacy stored values resolve to the field default step and never throw', () => {
  for (const f of FIELDS) {
    it(`${f.typeName}: legacy words, junk and out-of-ladder steps equal the '${f.def}' output`, () => {
      const want = varsFor(f, f.def);
      for (const bad of unknownValues(f)) {
        expect(() => varsFor(f, bad), `${f.slice}.${f.key} ${JSON.stringify(bad)}`).not.toThrow();
        expect(varsFor(f, bad), `${f.slice}.${f.key} ${JSON.stringify(bad)}`).toEqual(want);
      }
    });
  }

  it("a legacy 'detached' header margin is just an unknown value (not detached) and stays at the field default", () => {
    const f = FIELDS.find((x) => x.slice === 'drawer')!;
    const out = varsFor(f, 'detached');
    expect(out).toEqual(varsFor(f, 'none'));
    expect(out['--ai-drawer-header-border-radius']).toBe('0');
  });

  it("a legacy 'detached' value is not a sibling field any more: the header is one sum, so a stale flat key is rejected", () => {
    expect(sliceOf('drawer').normalizePatch!({ detached: true, headerMargin: 'md' })).toEqual({});
    expect(sliceOf('drawer').patchSchema!(z).safeParse({ detached: true }).success).toBe(false);
  });
});

describe('ruling 4: overrides and getSparseVariables emit only touched variables', () => {
  for (const f of FIELDS) {
    it(`${f.typeName}: a partial override emits exactly the variables this field changes, with the merged values`, () => {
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
      // A group is the unit of override (#1307): the sparse set is every variable the group owns, so a sibling variable
      // the field never changes (the Drawer header's radius) rides along.
      expect(Object.keys(sparse).sort()).toEqual([...touched, ...(f.groupVars ?? [])].sort());
      const full = varsFor(f, step);
      for (const [k, v] of Object.entries(sparse)) expect(v, k).toBe(full[k]);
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
      expect(() => getSparseVariables(slice, patchWith(f, 'compact')), f.slice).not.toThrow();
      expect(getSparseVariables(slice, patchWith(f, 'compact')), f.slice).toEqual(getSparseVariables(slice, patchWith(f, f.def)));
    }
  });
});

describe('ruling 1: the Drawer `detached` tag of the header sum', () => {
  const drawer = () => sliceOf('drawer');
  const out = (patch: Record<string, unknown>) => drawer().getCSSVariables({ ...drawer().defaultState, ...patch }) as Record<string, string>;

  it('detached paints the header radius with the radius token (the pre-change detached behaviour), not detached is 0', () => {
    expect(out({ header: { detached: true, margin: 'md' } })['--ai-drawer-header-border-radius']).toBe('var(--ai-radius-md)');
    expect(out({ header: { detached: false, margin: 'none' } })['--ai-drawer-header-border-radius']).toBe('0');
    expect(out({})['--ai-drawer-header-border-radius']).toBe('0');
  });

  it("'none' stays a size: header margin none with detached off is a zero margin", () => {
    const off = evalTokens(out({ header: { detached: false, margin: 'none' } })['--ai-drawer-header-margin'], 1);
    expect(off.every((n) => n === 0)).toBe(true);
  });

  it('a detached header margin is a scale expression: no rem literal, finite, non-negative, for every size', () => {
    for (const step of ['none', ...SIZE5_STEPS]) {
      const v = out({ header: drawerGrouped.groups.header.normalize({ detached: true, margin: step }) })['--ai-drawer-header-margin'];
      expect(v, step).not.toMatch(REM_LITERAL);
      for (const n of evalTokens(v, 1)) {
        expect(Number.isFinite(n), `${step}: ${v}`).toBe(true);
        expect(n, `${step}: ${v}`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('toggling detached alone is a sparse override that emits the radius variable and nothing from other fields', () => {
    const sparse = getSparseVariables(drawer(), { header: setTo({ detached: true, margin: 'md' }) });
    expect(Object.keys(sparse)).toContain('--ai-drawer-header-border-radius');
    for (const other of ['--ai-drawer-width', '--ai-drawer-backdrop-blur', '--ai-drawer-duration', '--ai-drawer-easing']) {
      expect(Object.keys(sparse), other).not.toContain(other);
    }
  });

  it('every other Drawer variable is independent of the header group', () => {
    const base = out({});
    for (const patch of [{ header: { detached: true, margin: 'md' } }, { header: { detached: false, margin: 'xl' } }, { header: { detached: true, margin: 'lg' } }]) {
      const o = out(patch);
      for (const k of ['--ai-drawer-width', '--ai-drawer-duration', '--ai-drawer-easing', '--ai-drawer-backdrop-blur']) {
        expect(o[k], k).toBe(base[k]);
      }
    }
  });
});

describe('ruling 5: zero rem literals for these fields in the touched slice files', () => {
  // The exact string literals that stay because they are not spacing fields in this batch
  // (widths, blur, borders, icon/dot sizes, shadows, a free CSS length). Anything else that
  // carries a rem value in these files is a leftover sizer.
  const KEEP: Record<string, string[]> = {
    Card: ['0.0625rem solid var(--ai-color-border, #e5e7eb)'],
    Overlay: ['0rem', '0.125rem', '0.5rem'], // #1240: the 20/26/36rem width presets are gone
    Accordion: ['0.0625rem solid var(--ai-color-border, #e5e7eb)'],
    Form: ['0.875rem', '0.375rem', '1.125rem', '0.5rem', '1.375rem', '0.625rem', '0.0625rem', '0.125rem', '0.1875rem'],
    Rating: ['1rem', '1.375rem', '1.75rem'],
    DataTable: ['0.0625rem solid var(--ai-color-border, #e5e7eb)'],
    CommandPalette: [], // #1308 step 7 batch 4 (D4): the free `21.875rem` list height is the size ladder `list`; no rem literal is left
    ContextMenu: ['0 0.625rem 1.5625rem -0.3125rem rgba(0,0,0,0.15)', '0 1.25rem 2.5rem -0.5rem rgba(0,0,0,0.28)'],
    DropdownMenu: ['0 0.625rem 1.5625rem -0.3125rem rgba(0,0,0,0.15)', '0 1.25rem 2.5rem -0.5rem rgba(0,0,0,0.28)'],
  };
  // per file, which of those literals are legitimately kept there
  const FILES: Array<{ file: string; keep: string[] }> = [
    { file: 'Card/CardSlice.tsx', keep: KEEP.Card },
    { file: 'Overlay/DrawerSlice.tsx', keep: KEEP.Overlay },
    { file: 'Tree/TreeSlice.tsx', keep: [] },
    { file: 'AppShell/AppShellSlice.tsx', keep: [] },
    { file: 'Toolbar/ToolbarSlice.tsx', keep: [] },
    { file: 'Form/ButtonSlice.tsx', keep: [] },
    { file: 'Accordion/AccordionSlice.tsx', keep: KEEP.Accordion },
    { file: 'Collapsible/CollapsibleSlice.tsx', keep: [] },
    { file: 'ToggleGroup/ToggleSlice.tsx', keep: [] },
    { file: 'Breadcrumb/BreadcrumbSlice.tsx', keep: [] },
    { file: 'Form/LabelSlice.tsx', keep: [] },
    { file: 'Form/RadioGroupSlice.tsx', keep: ['0.875rem', '0.375rem', '1.125rem', '0.5rem', '1.375rem', '0.625rem'] },
    { file: 'Rating/RatingSlice.tsx', keep: KEEP.Rating },
    { file: 'Form/InputSlice.tsx', keep: ['0.0625rem', '0.125rem', '0.1875rem'] },
    { file: 'Form/SelectSlice.tsx', keep: [] },
    { file: 'Form/ComboboxSlice.tsx', keep: [] },
    { file: 'Form/FileUploadSlice.tsx', keep: [] },
    { file: 'DataTable/DataTableSlice.tsx', keep: KEEP.DataTable },
    { file: 'CommandPalette/CommandPaletteSlice.tsx', keep: KEEP.CommandPalette },
    { file: 'ContextMenu/ContextMenuSlice.tsx', keep: KEEP.ContextMenu },
    { file: 'DropdownMenu/DropdownMenuSlice.tsx', keep: KEEP.DropdownMenu },
    { file: 'Sidebar/SidebarSlice.tsx', keep: [] },
  ];

  /** Every string/template literal in executable text that holds a rem value. */
  function remLiterals(src: string): string[] {
    const code = stripComments(src);
    const out: string[] = [];
    for (const m of code.matchAll(/(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) if (REM_LITERAL.test(m[2])) out.push(m[2]);
    return out;
  }

  for (const { file, keep } of FILES) {
    it(`${file} keeps no spacing rem literal`, () => {
      const left = remLiterals(fs.readFileSync(path.join(ROOT, 'components', file), 'utf8')).filter((l) => !keep.includes(l));
      expect(left, `${file} still holds: ${left.join(' | ')}`).toEqual([]);
    });
  }

  it('the scan can fail (self-test of the literal finder)', () => {
    expect(remLiterals("const a = { normal: '0.5rem 0.75rem' };")).toEqual(['0.5rem 0.75rem']);
    expect(remLiterals('const p = `${px / 16}rem`;')).toEqual(['${px / 16}rem']);
    expect(remLiterals("// '1rem' in a comment\nconst a = 'calc(var(--ai-unit-space) * 1)';")).toEqual([]);
  });
});

describe('ruling 5: the components that read these variables carry no rem fallback', () => {
  const VARS = [...new Set([...FIELDS.flatMap((f) => Object.keys(f.old)), '--ai-drawer-header-border-radius'])];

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

  it('no component writes var(--<spacing variable>, ...rem...)', () => {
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
    const hits = fallbacks("padding: 'var(--ai-card-padding, var(--ai-padding-sm, 0.5rem 1rem))'");
    expect(hits).toHaveLength(1);
    expect(REM_LITERAL.test(hits[0])).toBe(true);
    expect(fallbacks("padding: 'var(--ai-card-padding)'")).toEqual([]);
  });
});

describe('ladder sanity (guards the oracle itself)', () => {
  it('the table covers exactly the 26 fields of the issue, each once', () => {
    expect(new Set(FIELDS.map((f) => f.typeName)).size).toBe(26);
    expect(FIELDS.filter((f) => f.ladder === 'S5' && f.none)).toHaveLength(6);
    expect(FIELDS.filter((f) => f.ladder === 'S5' && !f.none)).toHaveLength(12);
    expect(FIELDS.filter((f) => f.ladder === 'S3' && !f.none)).toHaveLength(5);
    expect(FIELDS.filter((f) => f.ladder === 'S3' && f.none)).toHaveLength(3);
    expect(SIZE3_STEPS.every((s) => (SIZE5_STEPS as readonly string[]).includes(s))).toBe(true);
  });

  it('the token evaluator agrees with a hand computation (self-test of the oracle)', () => {
    // 0.5rem x scale 1.5 x lg 1.5 x factor 2.5 = 2.8125 ; second token factor 3 = 3.375 ; a literal 0 stays 0
    const v = `${resolveSize('space', 'lg', 2.5)} ${resolveSize('space', 'lg', 3)} 0`;
    const toks = evalTokens(v, 1.5);
    expect(toks).toHaveLength(3);
    expect(toks[0]).toBeCloseTo(2.8125, 12);
    expect(toks[1]).toBeCloseTo(3.375, 12);
    expect(toks[2]).toBe(0);
    expect(evalTokens(resolveSize('space', 'none', 3), 2)).toEqual([0]);
    // a reference to a global padding token expands to that token's md table entry (two tokens)
    expect(evalTokens('var(--ai-padding-sm)', 1)).toHaveLength(2);
  });

  it('every oracle value is a finite number', () => {
    const bad = (f: SpacingField) => Object.values(f.old).flat().some((n) => !Number.isFinite(n));
    expect(FIELDS.filter(bad)).toEqual([]);
  });
});
