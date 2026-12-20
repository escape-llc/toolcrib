/**
 * #1308 step 7, batch 1 (Separator, Breadcrumb, Toolbar, UIGroup, Gallery, Kbd): the six slices become grouped.
 *
 * Contract (#1308 step 7 comment, "Contract for every batch", items 1-3; owner ruling D1). Oracle for every expected
 * value: `fixtures/slicesPre1308s7a.json`, the emission of the flat slices at cd645b8, and the owner ruling D1 (Breadcrumb
 * and Toolbar start moving under `densityShift`, the other four do not). Nothing here is read from the grouped code.
 * The group names and the `<id>Grouped` exports are the test author's API choices; see `testUtils/slicesBatch1.ts`.
 *
 * Laws: T-step (a spacing group moves one ladder step per `shift`, clamped, `none` a fixed point), the patch algebra
 * of a grouped slice (set / shift / strict schema), and the group emission contract. These tests fail until the slices
 * are grouped (they build grouped overrides and read the grouped exports); the baseline test passes before and after.
 *
 * MUTATION PROOFS (plausible misreadings, and the test that catches each; the planted ones are run against the
 * implementation once it exists):
 *  M1 a field mapped to the wrong variable (e.g. Kbd's `flat` written to a new name, Gallery's ratio to `--ai-gallery-ratio`)
 *     -> `sparseVariables` of a constant patch has exactly the baseline variable name ("an override writes the baseline site").
 *  M2 a site left off the scale (Toolbar or Breadcrumb gap written with a literal rem, not `--ai-unit-space`)
 *     -> the baseline test's evaluated values at scale 1.5; "densityShift moves the gap" (a literal does not move).
 *  M3 a density shift missing (Breadcrumb or Toolbar built from `stepGroup`, which has no spacing axis; or Separator built
 *     from `spacingGroup`) -> "densityShift names exactly the spacing slices" and "a shift of by lands on the baseline step".
 *  M4 an override that writes the wrong site (a constant patch writing every group's variable, or the default's)
 *     -> "a constant writes only its own variable, equal to the baseline value of the chosen step".
 *  M5 `none` treated as a step (a +1 shift from `none` becomes `xs`) on the spacing slice -> "none is a fixed point".
 *  M6 a hand-written `getCSSVariables` / `fieldVars` / `XCSSVariables` left in the slice file -> the construction scan.
 *  M7 a flat key still accepted by the patch schema or by a saved theme -> "flat keys are rejected".
 *  M8 the component keeps reading a renamed variable, or ignores the instance override -> "the component reads the
 *     group's variable": the nearest carrier of the variable its own style names holds the override's value.
 *  M9 a clamp off by one at the ladder's top (xl + 1 lands on a sixth step) -> "a shift clamps at the top".
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, renderHook, act, cleanup } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { z } from 'zod';
import baseline from './fixtures/slicesPre1308s7a.json';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { densityShift, applyDensityShift } from '../theme/densityShift';
import { setTo, shift } from '../theme/patchAlgebra';
import { isThemeSnapshotLike } from '../theme/themePersistence';
import type { GroupedSlice, GroupDefs } from '../theme/groupedSlice';
import type { ThemeSliceContext } from '../theme/slice';
import { sliceOf } from './testUtils/spacingFields';
import { rootVar } from './testUtils/documentStyles';
import { BATCH, SPACING_IDS, groupValue, groupedState, type BatchSlice } from './testUtils/slicesBatch1';
import * as SeparatorMod from '../components/Separator/SeparatorSlice';
import * as BreadcrumbMod from '../components/Breadcrumb/BreadcrumbSlice';
import * as ToolbarMod from '../components/Toolbar/ToolbarSlice';
import * as UIGroupMod from '../components/UIGroup/UIGroupSlice';
import * as GalleryMod from '../components/Gallery/GallerySlice';
import * as KbdMod from '../components/Kbd/KbdSlice';
import { Separator } from '../components/Separator/Separator';
import { Breadcrumb } from '../components/Breadcrumb/Breadcrumb';
import { Toolbar } from '../components/Toolbar/Toolbar';
import { Gallery } from '../components/Gallery/Gallery';
import { Kbd } from '../components/Kbd/Kbd';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('style');
});

interface Frozen { slices: Record<string, { states: Record<string, { vars: Record<string, string> }> }> }
const FROZEN = baseline as unknown as Frozen;
const noFallback = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
/** The frozen value of a slice's variable for one field value. */
const frozen = (s: BatchSlice, value: string): string => noFallback(FROZEN.slices[s.id].states[value].vars[s.variable]);

const MODS: Record<string, Record<string, unknown>> = {
  separator: SeparatorMod, breadcrumb: BreadcrumbMod, toolbar: ToolbarMod, uigroup: UIGroupMod, gallery: GalleryMod, kbd: KbdMod,
};
const groupedOf = (s: BatchSlice): GroupedSlice<GroupDefs> | undefined => MODS[s.id][s.groupedExport] as GroupedSlice<GroupDefs> | undefined;

const SRC = path.join(__dirname, '..');
/** The slice file with comments stripped (a scan sees only executable text). */
const sliceSource = (s: BatchSlice): string =>
  fs.readFileSync(path.join(SRC, 'components', s.dir, `${s.dir}Slice.tsx`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');

/** The size ladder (without `none`) of a size field, in order. */
const ladderOf = (s: BatchSlice): string[] => s.values.filter((v) => v !== 'none');
const ctxWith = (s: BatchSlice, state: unknown): ThemeSliceContext => ({ sliceStates: { [s.id]: state } }) as unknown as ThemeSliceContext;

// ------------------------------------------------------------------------------------------------ construction
describe.each(BATCH)('$id: the slice is built by defineGroupedSlice', (s) => {
  it('exports its grouped slice, with exactly one group holding the field', () => {
    const g = groupedOf(s);
    expect(g, `${s.groupedExport} must be exported from ${s.dir}Slice.tsx`).toBeDefined();
    expect(g!.id).toBe(s.id);
    expect(Object.keys(g!.groups)).toEqual([s.group]);
    expect(g!.defaultState).toEqual(groupedState(s, s.def));
  });

  it('the group owns exactly the one variable, and every value of the field emits the frozen value of it', () => {
    const g = groupedOf(s)!;
    expect(g.groups[s.group].vars).toEqual([s.variable]);
    for (const value of s.values) {
      const emitted = g.emit(groupedState(s, value) as never) as Record<string, string>;
      expect(Object.keys(emitted), value).toEqual([s.variable]);
      expect(noFallback(emitted[s.variable]), `${s.id}=${value}`).toBe(frozen(s, value));
    }
  });

  it('the registered ThemeSlice is the grouped one: sparse variables, moves, a strict patch schema, a derived field map', () => {
    const slice = sliceOf(s.id);
    expect(slice.defaultState).toEqual(groupedState(s, s.def));
    expect(typeof slice.sparseVariables).toBe('function');
    expect(typeof slice.compileMoves).toBe('function');
    expect(typeof slice.normalizePatch).toBe('function');
    expect(typeof slice.patchSchema).toBe('function');
    expect(slice.ownedVars).toEqual({ [s.group]: [s.variable] });
  });

  it('the slice file holds no hand-written getCSSVariables, no fieldVars, no XCSSVariables interface, and exports the ThemeSlice object literal', () => {
    const src = sliceSource(s);
    expect(src).toMatch(/defineGroupedSlice\s*\(/);
    expect(src).not.toMatch(/\bfieldVars\s*:/);
    expect(src).not.toMatch(/\bgetCSSVariables\s*:\s*(?!\w+\.theme)/);
    expect(src).not.toMatch(/interface\s+\w*CSSVariables\b/);
    expect(src).toMatch(new RegExp(`export const ${s.themeExport}\\b`));
    // the docs generator reads the id statically: an object literal with a literal id
    expect(src).toMatch(new RegExp(`id:\\s*'${s.id}'`));
  });

  it('keeps the exported helpers a component and a test call: the default state and the variable getter', () => {
    const mod = MODS[s.id];
    const name = s.themeExport.replace(/ThemeSlice$/, '');
    expect(mod[`default${name}State`], `default${name}State`).toEqual(groupedState(s, s.def));
    const getter = mod[`get${name}Variables`] as (state?: unknown) => Record<string, string>;
    expect(noFallback(getter(groupedState(s, s.def))[s.variable])).toBe(frozen(s, s.def));
    expect(noFallback(getter()[s.variable])).toBe(frozen(s, s.def));
  });
});

// ------------------------------------------------------------------------------------------------ overrides: set
describe.each(BATCH)('$id: a constant override (set) writes the one right variable', (s) => {
  it.each(s.values)('set %s: only the group variable, equal to the frozen value', (value) => {
    const slice = sliceOf(s.id);
    const vars = slice.sparseVariables!({ [s.group]: setTo(groupValue(s, value)) } as never, ctxWith(s, groupedState(s, s.def)));
    expect(Object.keys(vars)).toEqual([s.variable]);
    expect(noFallback(vars[s.variable] as string)).toBe(frozen(s, value));
  });

  it('a constant ignores the theme: the same value over any theme state', () => {
    const slice = sliceOf(s.id);
    const target = s.values[s.values.length - 1];
    const patch = { [s.group]: setTo(groupValue(s, target)) } as never;
    for (const themed of s.values) {
      const vars = slice.sparseVariables!(patch, ctxWith(s, groupedState(s, themed)));
      expect(noFallback(vars[s.variable] as string), `over ${themed}`).toBe(frozen(s, target));
    }
  });

  it('the empty override writes nothing, and the moves `set` and `reset` agree with the patches', () => {
    const slice = sliceOf(s.id);
    expect(slice.sparseVariables!({} as never, ctxWith(s, groupedState(s, s.def)))).toEqual({});
    const g = groupedOf(s)!;
    const last = s.values[s.values.length - 1];
    expect(g.compile([g.moves.set(s.group, groupValue(s, last) as never)])).toEqual({ [s.group]: setTo(groupValue(s, last)) });
    expect(g.compile([g.moves.set(s.group, groupValue(s, last) as never), g.moves.reset(s.group)])).toEqual({});
  });
});

// ------------------------------------------------------------------------------------------------ overrides: shift
describe.each(BATCH.filter((s) => s.kind === 'size'))('$id: a relative override (shift) moves the theme one ladder step, clamped', (s) => {
  const slice = () => sliceOf(s.id);
  const land = (from: string, by: number): string => {
    const state = groupedState(s, from);
    const out = slice().applyPatch!(state as never, { [s.group]: shift(by) } as never) as Record<string, Record<string, string>>;
    return out[s.group][s.leaf];
  };

  it('shift(by) from each interior step lands on the step by places along, as the frozen value of that step says', () => {
    const ladder = ladderOf(s);
    for (let i = 0; i < ladder.length; i++) {
      for (const by of [-2, -1, 1, 2]) {
        const j = i + by;
        if (j < 0 || j > ladder.length - 1) continue; // the clamps are their own tests
        const landed = land(ladder[i], by);
        expect(landed, `${s.id} ${ladder[i]} ${by >= 0 ? '+' : ''}${by}`).toBe(ladder[j]);
        const vars = slice().sparseVariables!({ [s.group]: shift(by) } as never, ctxWith(s, groupedState(s, ladder[i])));
        expect(noFallback(vars[s.variable] as string)).toBe(frozen(s, ladder[j]));
      }
    }
  });

  it('a shift clamps at the top of the ladder (M9), whatever the size of the shift', () => {
    const ladder = ladderOf(s);
    const top = ladder[ladder.length - 1];
    for (const from of ladder) expect(land(from, 99), `${s.id} ${from}`).toBe(top);
  });

  // Whether a thickness slice's `none` is a fixed point or the step below `xs` is not in the contract (the audit lists
  // Separator and UIGroup as plain step groups); only the spacing slices (D1) and a slice with no `none` are asserted.
  const clampsAtBottom = s.spacing || !s.values.includes('none');
  it.skipIf(!clampsAtBottom)('clamps at its smallest step (xs, or sm on a Size3 ladder), whatever the size of the shift', () => {
    const ladder = ladderOf(s);
    for (const from of ladder) expect(land(from, -99), `${s.id} ${from}`).toBe(ladder[0]);
  });

  it.skipIf(!(s.spacing && s.values.includes('none')))('`none` is a fixed point of a relative move on the spacing scale (a deliberate zero)', () => {
    for (const by of [-3, -1, 1, 3]) expect(land('none', by), `none ${by}`).toBe('none');
  });

  it('a relative override follows the theme: resolved against the state the context carries', () => {
    const ladder = ladderOf(s);
    if (ladder.length < 3) return;
    const patch = { [s.group]: shift(1) } as never;
    const a = slice().sparseVariables!(patch, ctxWith(s, groupedState(s, ladder[0])));
    const b = slice().sparseVariables!(patch, ctxWith(s, groupedState(s, ladder[1])));
    expect(noFallback(a[s.variable] as string)).toBe(frozen(s, ladder[1]));
    expect(noFallback(b[s.variable] as string)).toBe(frozen(s, ladder[2]));
  });
});

describe.each(BATCH.filter((s) => s.kind === 'choice'))('$id: a choice group has no order, so no shift', (s) => {
  it('a shift move is not offered, and a shift patch is not a valid patch', () => {
    const g = groupedOf(s)!;
    expect(g.groups[s.group].chain).toBeUndefined();
    expect(sliceOf(s.id).patchSchema!(z).safeParse({ [s.group]: shift(1) }).success).toBe(false);
    expect(sliceOf(s.id).spacingGroups ?? []).toEqual([]);
  });
});

// ------------------------------------------------------------------------------------------------ flat keys rejected
describe.each(BATCH)('$id: flat keys are rejected', (s) => {
  it('the strict patch schema accepts a constant patch of the group and rejects the old flat key and a bare state', () => {
    const schema = sliceOf(s.id).patchSchema!(z);
    expect(schema.safeParse({ [s.group]: setTo(groupValue(s, s.def)) }).success).toBe(true);
    expect(schema.safeParse({ [s.flatField]: s.def }).success, `flat { ${s.flatField}: '${s.def}' }`).toBe(false);
    // a group's state is not a group's patch
    expect(schema.safeParse({ [s.group]: groupValue(s, s.def) }).success, 'a bare state in place of a patch').toBe(false);
    // and a key that names no group at all
    expect(schema.safeParse({ nonsense: setTo(groupValue(s, s.def)) }).success).toBe(false);
  });

  it('a saved theme with the flat key is rejected, one with the group patch is accepted', () => {
    const snap = (slice: unknown) => ({ schemaVersion: 1, sliceStates: { [s.id]: slice } });
    expect(isThemeSnapshotLike(snap({ [s.flatField]: s.def }))).toBe(false);
    expect(isThemeSnapshotLike(snap({ [s.group]: setTo(groupValue(s, s.def)) }))).toBe(true);
    expect(isThemeSnapshotLike(snap({ [s.group]: groupValue(s, s.def) }))).toBe(false);
  });

  it('the flat key writes nothing: normalizePatch drops it, the sparse variables are empty', () => {
    const slice = sliceOf(s.id);
    const last = s.values[s.values.length - 1];
    expect(slice.normalizePatch!({ [s.flatField]: last } as never)).toEqual({});
    expect(slice.sparseVariables!({ [s.flatField]: last } as never, ctxWith(s, groupedState(s, s.def)))).toEqual({});
  });
});

// ------------------------------------------------------------------------------------------------ components read the group
/** A rendering of each component with an `overrides` prop; UIGroup is global-only (its sheet is a singleton). */
const INSTANCE: Partial<Record<string, (overrides: unknown) => ReactElement>> = {
  separator: (o) => <Separator overrides={o as never} />,
  breadcrumb: (o) => (
    <Breadcrumb overrides={o as never}>
      <Breadcrumb.Item href="/">Home</Breadcrumb.Item>
      <Breadcrumb.Item>Widget</Breadcrumb.Item>
    </Breadcrumb>
  ),
  toolbar: (o) => (
    <Toolbar overrides={o as never}>
      <Toolbar.Left>x</Toolbar.Left>
    </Toolbar>
  ),
  gallery: (o) => <Gallery overrides={o as never} items={[{ id: 'a', thumbnailSrc: '/a.jpg', fullSrc: '/a-full.jpg', alt: 'A' }]} />,
  kbd: (o) => <Kbd overrides={o as never}>K</Kbd>,
};

/** The elements whose own inline style names `var(<variable>`, and the nearest holder of the variable at or above each. */
function readersOf(container: HTMLElement, variable: string): Array<{ reader: HTMLElement; holder: HTMLElement | null }> {
  const readers = [...container.querySelectorAll<HTMLElement>('*')].filter((el) => (el.getAttribute('style') ?? '').includes(`var(${variable}`));
  return readers.map((reader) => {
    let holder: HTMLElement | null = reader;
    while (holder && holder.style.getPropertyValue(variable) === '') holder = holder.parentElement;
    return { reader, holder };
  });
}

describe.each(BATCH.filter((s) => INSTANCE[s.id]))('$id: the component reads the group variable (instance scope)', (s) => {
  const target = (): string => s.values[s.values.length - 1] === s.def ? s.values[0] : s.values[s.values.length - 1];

  it('an instance override of the group lands on the element the component styles from, as the frozen value of that step', () => {
    const value = target();
    const { container } = render(INSTANCE[s.id]!({ [s.group]: setTo(groupValue(s, value)) }));
    const carriers = [...container.querySelectorAll<HTMLElement>('*')].filter((el) => el.style.getPropertyValue(s.variable) !== '');
    expect(carriers.length, `an element carrying ${s.variable}`).toBeGreaterThan(0);
    for (const el of carriers) expect(noFallback(el.style.getPropertyValue(s.variable)), s.id).toBe(frozen(s, value));
    expect(Object.keys(sliceOf(s.id).defaultState as object)).toEqual([s.group]);
  });

  it('the component\'s own style reads that variable, and the override reaches it through the cascade', () => {
    const value = target();
    const { container } = render(INSTANCE[s.id]!({ [s.group]: setTo(groupValue(s, value)) }));
    const readers = readersOf(container, s.variable);
    // a jsdom that drops a property it does not know (aspect-ratio) leaves no reader to find: fall back to the source
    if (readers.length === 0) {
      const comp = fs.readFileSync(path.join(SRC, 'components', s.dir, `${s.dir}.tsx`), 'utf8');
      expect(comp, `${s.dir}.tsx reads ${s.variable}`).toContain(`var(${s.variable}`);
      return;
    }
    for (const { holder } of readers) {
      expect(holder, `a holder of ${s.variable} at or above the reader`).not.toBeNull();
      expect(noFallback(holder!.style.getPropertyValue(s.variable))).toBe(frozen(s, value));
    }
  });

  // from the step below the top (never a default, so a fallback to the default cannot pass), one step roomier is the top
  it.skipIf(s.kind !== 'size')('a shift override of a size group is relative to the theme provider\'s state', () => {
    const ladder = ladderOf(s);
    const from = ladder[ladder.length - 2];
    const { container } = render(
      <ThemeProvider initialSliceStates={{ [s.id]: { [s.group]: setTo(groupValue(s, from)) } } as never}>{INSTANCE[s.id]!({ [s.group]: shift(1) })}</ThemeProvider>,
    );
    const carrier = [...container.querySelectorAll<HTMLElement>('*')].find((el) => el.style.getPropertyValue(s.variable) !== '');
    expect(carrier, `an element carrying ${s.variable}`).toBeDefined();
    expect(noFallback(carrier!.style.getPropertyValue(s.variable))).toBe(frozen(s, ladder[ladder.length - 1]));
    expect(frozen(s, ladder[ladder.length - 1])).not.toBe(frozen(s, s.def));
  });

  it('the old flat override writes nothing', () => {
    const { container } = render(INSTANCE[s.id]!({ [s.flatField]: s.values[s.values.length - 1] }));
    const carriers = [...container.querySelectorAll<HTMLElement>('*')].filter((el) => el.style.getPropertyValue(s.variable) !== '');
    expect(carriers).toHaveLength(0);
  });
});

describe.each(BATCH)('$id: the theme provider writes the group variable at the root', (s) => {
  it('an initial state of the group reaches :root as the frozen value, and the default as the frozen default', () => {
    const value = s.values[s.values.length - 1] === s.def ? s.values[0] : s.values[s.values.length - 1];
    render(<ThemeProvider initialSliceStates={{ [s.id]: { [s.group]: setTo(groupValue(s, value)) } } as never}><div>x</div></ThemeProvider>);
    expect(noFallback(rootVar(s.variable))).toBe(frozen(s, value));
    cleanup();
    document.documentElement.removeAttribute('style');
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    expect(noFallback(rootVar(s.variable))).toBe(frozen(s, s.def));
  });

  it('setSliceState with a group patch lands on :root; a flat state is not honoured', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    const value = s.values[s.values.length - 1] === s.def ? s.values[0] : s.values[s.values.length - 1];
    act(() => result.current.setSliceState(s.id as never, { [s.group]: setTo(groupValue(s, value)) } as never));
    expect(noFallback(rootVar(s.variable))).toBe(frozen(s, value));
    act(() => result.current.setSliceState(s.id as never, { [s.flatField]: s.def } as never));
    expect(noFallback(rootVar(s.variable)), 'a flat patch changes nothing').toBe(frozen(s, value));
  });
});

// ------------------------------------------------------------------------------------------------ D1: densityShift
describe('D1: densityShift moves Breadcrumb and Toolbar (the spacing sites), and only them of the six', () => {
  it('names breadcrumb by its one group and toolbar by its one group, both as shift patches', () => {
    const d = densityShift(1) as Record<string, Record<string, { kind: string }>>;
    expect(Object.keys(d.breadcrumb ?? {})).toEqual(['gap']);
    expect(Object.keys(d.toolbar ?? {})).toEqual(['slotGap']);
    expect(d.breadcrumb.gap.kind).toBe('shift');
    expect(d.toolbar.slotGap.kind).toBe('shift');
    for (const id of ['separator', 'uigroup', 'gallery', 'kbd']) expect(d[id], `${id} does not move`).toBeUndefined();
  });

  it.each(BATCH.filter((s) => s.spacing))('$id: densityShift(by) lands the default one step by along, as the frozen value of that step says', (s) => {
    const ladder = ladderOf(s);
    const i = ladder.indexOf(s.def);
    const slice = sliceOf(s.id);
    for (const by of [-99, -2, -1, 1, 2, 99]) {
      const patch = (densityShift(by) as Record<string, unknown>)[s.id];
      const landed = slice.applyPatch!(slice.defaultState as never, patch as never);
      const j = Math.max(0, Math.min(ladder.length - 1, i + by));
      const vars = slice.getCSSVariables(landed as never) as Record<string, string>;
      expect(noFallback(vars[s.variable]), `${s.id} by ${by}`).toBe(frozen(s, ladder[j]));
    }
  });

  it('applyDensityShift lands on a live theme through setSliceState, relative to the live state, on both slices', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => applyDensityShift(result.current.setSliceState as never, 1));
    expect(result.current.sliceStates.breadcrumb).toEqual({ gap: { step: 'md' } });
    expect(result.current.sliceStates.toolbar).toEqual({ slotGap: { step: 'lg' } });
    for (const id of ['separator', 'uigroup', 'gallery', 'kbd'] as const) {
      expect(result.current.sliceStates[id], `${id} untouched`).toEqual(groupedState(BATCH.find((x) => x.id === id)!, BATCH.find((x) => x.id === id)!.def));
    }
    act(() => applyDensityShift(result.current.setSliceState as never, -2));
    expect(result.current.sliceStates.breadcrumb).toEqual({ gap: { step: 'xs' } });
    expect(result.current.sliceStates.toolbar).toEqual({ slotGap: { step: 'sm' } });
  });

  it('a Toolbar whose gap is `none` stays at zero under any density shift (a deliberate zero)', () => {
    const slice = sliceOf('toolbar');
    for (const by of [-2, 1, 3]) {
      const landed = slice.applyPatch!({ slotGap: { step: 'none' } } as never, (densityShift(by) as Record<string, unknown>).toolbar as never) as { slotGap: { step: string } };
      expect(landed.slotGap.step).toBe('none');
    }
  });

  it('the shifted theme reaches :root: one step roomier is the frozen value of the next step', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => applyDensityShift(result.current.setSliceState as never, 1));
    const toolbar = BATCH.find((x) => x.id === 'toolbar')!;
    const breadcrumb = BATCH.find((x) => x.id === 'breadcrumb')!;
    expect(noFallback(rootVar(toolbar.variable))).toBe(frozen(toolbar, 'lg'));
    expect(noFallback(rootVar(breadcrumb.variable))).toBe(frozen(breadcrumb, 'md'));
    expect(SPACING_IDS).toEqual(['breadcrumb', 'toolbar']);
  });
});
