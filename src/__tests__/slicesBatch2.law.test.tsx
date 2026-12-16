/**
 * #1308 step 7, batch 2 (AlertDialog, Popup, HoverCard, DropdownMenu, ContextMenu, Toast): the six slices become grouped.
 *
 * Contract (#1308 step 7 comment, "Contract for every batch", items 1-3; owner ruling D1). Oracle for every expected
 * value: `fixtures/slicesPre1308s7b.json`, the emission of the flat slices at 277b03f, and the owner ruling D1:
 *
 *   D1 (the rule these tests state): DropdownMenu and ContextMenu use the spacing scale for the item padding
 *   (`--ai-*-item-padding`), so their `item` group moves one ladder step per `densityShift` step and nothing else about
 *   them does (the shadow is an intensity, not a spacing). AlertDialog, Popup, HoverCard and Toast use no spacing and
 *   are never named by `densityShift`. At density `normal` (no shift) every emitted value is the frozen one.
 *
 * Nothing here is read from the grouped code. The group names and the `<id>Grouped` exports are the test author's API
 * choices; see `testUtils/slicesBatch2.ts`. The group kinds are the audit's: AlertDialog is a copy of Modal's `backdrop`
 * (blur) and `overlay` (black at an alpha); `shadow` is a Size3 + `none` depth; Popup and HoverCard borders are a
 * `stepGroup` of kind `border` (not `edgeGroup`); the menus' `item` is a Size3 spacing group; Toast's `accent` is a
 * two-option choice (a choice has no order, so no shift).
 *
 * Laws: T-step (a step group moves one position along its chain per `shift`, clamped at both ends, `none` the lowest
 * position of a group that opts in), the patch algebra of a grouped slice (set / shift / strict schema), and the group
 * emission contract. These tests fail until the slices are grouped (they build grouped overrides and read the grouped
 * exports); the baseline test passes before and after.
 *
 * MUTATION PROOFS (plausible misreadings, and the test that catches each; the planted ones are run against the
 * implementation once it exists):
 *  M1 a field mapped to the wrong variable (Popup's border written to `--ai-popup-shadow`; Toast's accent to a new name;
 *     AlertDialog's blur and overlay swapped) -> `sparseVariables` of a constant patch has exactly the baseline variable
 *     name ("a constant writes only its own variable"), and "every value of the field emits the frozen value of it".
 *  M2 a site left off the scale (a menu's item padding written with a literal rem, not `--ai-unit-space`)
 *     -> the baseline test's evaluated values at scale 1.5; "densityShift moves the item padding" (a literal does not).
 *  M3 a density shift missing or wrong (a menu `item` built from `stepGroup`, which has no spacing axis, so `densityShift`
 *     skips it; or a Popup shadow built from `spacingGroup`, so it moves) -> "densityShift names exactly the menus,
 *     by `item` only" and "a shift of by lands on the baseline step".
 *  M4 an override that writes the wrong site (a constant patch of one group writing the other group's variable too, or
 *     the default's) -> "a constant writes only its own variable, equal to the baseline value of the chosen step", and
 *     the instance test "no other variable of the slice is written".
 *  M5 `none` treated as no step (a `shift(-1)` from `sm` stays on `sm` instead of reaching `none`, or `none` shifts up
 *     to a sixth value) on a group that opts in -> "shift moves one position along the chain".
 *  M6 a hand-written `getCSSVariables` / `fieldVars` / `XCSSVariables` left in the slice file -> the construction scan.
 *  M7 a flat key still accepted by the patch schema or by a saved theme -> "flat keys are rejected".
 *  M8 the component keeps reading a renamed variable, or ignores the instance override (Popup / HoverCard still reading
 *     `overrides.borderStyle`) -> "the component reads the group's variable" here, and the explicit-border pin in
 *     `overlayBoundary.law.test.tsx` (an explicit non-default `border` override drops the overlay's surface step).
 *  M9 a clamp off by one at the top of a chain (`lg` + 1 lands past the end) or at the bottom -> "a shift clamps".
 *  M10 AlertDialog's overlay drifts from Modal's (a rgba spelling, a wrong factor, the default step) -> "AlertDialog is
 *      Modal's backdrop and overlay under its own variable names".
 *  M11 the shadow layers of one slice copied wrong (Toast's two layers collapsed to one; a menu's `y` changed) -> the
 *      baseline raw comparison, and "the four single-layer shadows are one definition".
 *  M12 Popup / HoverCard border built by `edgeGroup` (a `border` shorthand with no `none`, a hairline option) -> the
 *      construction scan (`stepGroup`, kind `border`, no `edgeGroup`) and "set none" (the bare word `none`).
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, renderHook, act, cleanup, screen, fireEvent, waitFor } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { z } from 'zod';
import baseline from './fixtures/slicesPre1308s7b.json';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { densityShift, applyDensityShift } from '../theme/densityShift';
import { setTo, shift } from '../theme/patchAlgebra';
import { isThemeSnapshotLike } from '../theme/themePersistence';
import type { GroupedSlice, GroupDefs } from '../theme/groupedSlice';
import type { ThemeSliceContext } from '../theme/slice';
import { sliceOf } from './testUtils/spacingFields';
import { rootVar } from './testUtils/documentStyles';
import { actAndSettle, settleOverlay } from './testUtils/overlay';
import { ROWS, SLICES2, SPACING_IDS, groupValue, groupedState, type FieldRow, type SliceSpec } from './testUtils/slicesBatch2';
import * as AlertDialogMod from '../components/AlertDialog/AlertDialogSlice';
import * as PopupMod from '../components/Overlay/PopupSlice';
import * as HoverCardMod from '../components/HoverCard/HoverCardSlice';
import * as DropdownMenuMod from '../components/DropdownMenu/DropdownMenuSlice';
import * as ContextMenuMod from '../components/ContextMenu/ContextMenuSlice';
import * as ToastMod from '../components/Toast/ToastSlice';
import { getModalVariables, defaultModalState } from '../components/Overlay/ModalSlice';
import { AlertDialog } from '../components/AlertDialog/AlertDialog';
import { Popup } from '../components/Overlay/Popup';
import { HoverCard } from '../components/HoverCard/HoverCard';
import { DropdownMenu } from '../components/DropdownMenu/DropdownMenu';
import { ContextMenu } from '../components/ContextMenu/ContextMenu';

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

interface Frozen { slices: Record<string, { fields: Record<string, { states: Record<string, { vars: Record<string, string> }> }> }> }
const FROZEN = baseline as unknown as Frozen;
const noFallback = (v: string): string => v.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');
/** AlertDialog's overlay was `rgba(0, 0, 0, A)` and is Modal's `color-mix(in srgb, black calc(A * 100%), transparent)`: black at A. */
const canon = (v: string): string => {
  const rgba = /^rgba\(0, 0, 0, (.*)\)$/.exec(v);
  if (rgba) return `black@${rgba[1]}`;
  const mix = /^color-mix\(in srgb, black calc\((.*) \* 100%\), transparent\)$/.exec(v);
  return mix ? `black@${mix[1]}` : v;
};
const norm = (v: string): string => canon(noFallback(v));
/** The frozen value of a field's variable for one field value. */
const frozen = (row: FieldRow, value: string): string => norm(FROZEN.slices[row.slice.id].fields[row.group].states[value].vars[row.variable]);

const MODS: Record<string, Record<string, unknown>> = {
  alertdialog: AlertDialogMod, popup: PopupMod, hoverCard: HoverCardMod, dropdownmenu: DropdownMenuMod, contextmenu: ContextMenuMod, toast: ToastMod,
};
const groupedOf = (s: SliceSpec): GroupedSlice<GroupDefs> | undefined => MODS[s.id][s.groupedExport] as GroupedSlice<GroupDefs> | undefined;

const SRC = path.join(__dirname, '..');
/** The slice file with comments stripped (a scan sees only executable text). */
const sliceSource = (s: SliceSpec): string =>
  fs.readFileSync(path.join(SRC, 'components', s.sliceFile), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');

const ctxWith = (s: SliceSpec, state: unknown): ThemeSliceContext => ({ sliceStates: { [s.id]: state } }) as unknown as ThemeSliceContext;
const defaultState = (s: SliceSpec): Record<string, unknown> => sliceOf(s.id).defaultState as Record<string, unknown>;
/** A value of the field other than its default (the last one, or the first when the last is the default). */
const other = (row: FieldRow): string => (row.values[row.values.length - 1] === row.def ? row.values[0] : row.values[row.values.length - 1]);
const sizeRows = ROWS.filter((r) => r.kind === 'size');
const choiceRows = ROWS.filter((r) => r.kind === 'choice');

// ------------------------------------------------------------------------------------------------ construction
describe.each(SLICES2)('$id: the slice is built by defineGroupedSlice', (s) => {
  const defaults = Object.fromEntries(s.fields.map((f) => [f.group, groupValue(f as never, f.def)]));

  it('exports its grouped slice, one group per old field', () => {
    const g = groupedOf(s);
    expect(g, `${s.groupedExport} must be exported from ${s.sliceFile}`).toBeDefined();
    expect(g!.id).toBe(s.id);
    expect(Object.keys(g!.groups)).toEqual(s.fields.map((f) => f.group));
    expect(g!.defaultState).toEqual(defaults);
  });

  it('each group owns exactly its one variable, and every value of the field emits the frozen value of it', () => {
    const g = groupedOf(s)!;
    for (const f of s.fields) expect(g.groups[f.group].vars, `${s.id}.${f.group}`).toEqual([f.variable]);
    for (const row of ROWS.filter((r) => r.slice.id === s.id)) {
      for (const value of row.values) {
        const emitted = g.emit(groupedState(row, value) as never) as Record<string, string>;
        expect(Object.keys(emitted).sort(), `${row.title}=${value}`).toEqual(s.fields.map((f) => f.variable).sort());
        expect(norm(emitted[row.variable]), `${row.title}=${value}`).toBe(frozen(row, value));
      }
    }
  });

  it('the registered ThemeSlice is the grouped one: sparse variables, moves, a strict patch schema, a derived field map', () => {
    const slice = sliceOf(s.id);
    expect(slice.defaultState).toEqual(defaults);
    expect(typeof slice.sparseVariables).toBe('function');
    expect(typeof slice.compileMoves).toBe('function');
    expect(typeof slice.normalizePatch).toBe('function');
    expect(typeof slice.patchSchema).toBe('function');
    expect(slice.fieldVars).toEqual(Object.fromEntries(s.fields.map((f) => [f.group, [f.variable]])));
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
    expect(mod[`default${s.name}State`], `default${s.name}State`).toEqual(defaults);
    const getter = mod[`get${s.name}Variables`] as (state?: unknown) => Record<string, string>;
    for (const row of ROWS.filter((r) => r.slice.id === s.id)) {
      expect(norm(getter(groupedState(row, row.def))[row.variable])).toBe(frozen(row, row.def));
      expect(norm(getter()[row.variable])).toBe(frozen(row, row.def));
    }
  });
});

describe('the group kinds the audit assigns', () => {
  it.each(['popup', 'hoverCard'])('%s: the border is a step group of kind border, not an edge group, and `none` is the bare word', (id) => {
    const spec = SLICES2.find((x) => x.id === id)!;
    const src = sliceSource(spec);
    expect(src).toMatch(/kind:\s*'border'/);
    expect(src).not.toMatch(/\bedgeGroup\b/);
    const row = ROWS.find((r) => r.slice.id === id && r.group === 'border')!;
    expect(sliceOf(id).getCSSVariables(groupedState(row, 'none') as never)[row.variable]).toBe('none');
  });

  it('the four single-layer shadows (Popup, HoverCard, DropdownMenu, ContextMenu) are one definition at every step', () => {
    const shadows = ROWS.filter((r) => r.group === 'shadow' && r.slice.id !== 'toast');
    expect(shadows).toHaveLength(4);
    // not vacuous: the steps differ from one another, so agreeing at each step is agreeing on a real value
    const at = (value: string) => sliceOf(shadows[0].slice.id).getCSSVariables(groupedState(shadows[0], value) as never)[shadows[0].variable];
    expect(new Set(shadows[0].values.map(at)).size).toBe(shadows[0].values.length);
    for (const value of shadows[0].values) {
      const written = new Set(shadows.map((r) => sliceOf(r.slice.id).getCSSVariables(groupedState(r, value) as never)[r.variable]));
      expect(written.size, `shadow ${value}`).toBe(1);
    }
  });

  it('Toast has two shadow layers, and its accent is `stripe` (the thickness md at 2.5) or `border-only` (a bare zero)', () => {
    const shadow = ROWS.find((r) => r.slice.id === 'toast' && r.group === 'shadow')!;
    const accent = ROWS.find((r) => r.slice.id === 'toast' && r.group === 'accent')!;
    const vars = (r: FieldRow, v: string) => sliceOf('toast').getCSSVariables(groupedState(r, v) as never);
    expect(vars(shadow, 'md')[shadow.variable].match(/rgba\(/g)).toHaveLength(2);
    expect(vars(accent, 'stripe')[accent.variable]).toBe('calc(var(--ai-unit-thickness) * var(--ai-scale) * var(--ai-scale-md) * 2.5)');
    expect(vars(accent, 'border-only')[accent.variable]).toBe('0');
  });

  it('AlertDialog is Modal\'s backdrop and overlay under its own variable names, at every step (M10)', () => {
    const backdrop = ROWS.find((r) => r.slice.id === 'alertdialog' && r.group === 'backdrop')!;
    const overlay = ROWS.find((r) => r.slice.id === 'alertdialog' && r.group === 'overlay')!;
    for (const value of backdrop.values) {
      const modal = getModalVariables({ ...defaultModalState, backdrop: { step: value } } as never)['--ai-modal-backdrop-blur'];
      expect(sliceOf('alertdialog').getCSSVariables(groupedState(backdrop, value) as never)[backdrop.variable], `blur ${value}`).toBe(modal);
    }
    for (const value of overlay.values) {
      const modal = getModalVariables({ ...defaultModalState, overlay: { step: value } } as never)['--ai-modal-overlay-bg'];
      expect(sliceOf('alertdialog').getCSSVariables(groupedState(overlay, value) as never)[overlay.variable], `overlay ${value}`).toBe(modal);
    }
  });
});

// ------------------------------------------------------------------------------------------------ overrides: set
describe.each(ROWS)('$title: a constant override (set) writes the one right variable', (row) => {
  it.each(row.values)('set %s: only the group variable, equal to the frozen value', (value) => {
    const slice = sliceOf(row.slice.id);
    const vars = slice.sparseVariables!({ [row.group]: setTo(groupValue(row as never, value)) } as never, ctxWith(row.slice, defaultState(row.slice)));
    expect(Object.keys(vars)).toEqual([row.variable]);
    expect(norm(vars[row.variable] as string)).toBe(frozen(row, value));
  });

  it('a constant ignores the theme: the same value over any theme state of the field', () => {
    const slice = sliceOf(row.slice.id);
    const target = row.values[row.values.length - 1];
    const patch = { [row.group]: setTo(groupValue(row as never, target)) } as never;
    for (const themed of row.values) {
      const vars = slice.sparseVariables!(patch, ctxWith(row.slice, groupedState(row, themed)));
      expect(norm(vars[row.variable] as string), `over ${themed}`).toBe(frozen(row, target));
    }
  });

  it('the empty override writes nothing, and the moves `set` and `reset` agree with the patches', () => {
    const slice = sliceOf(row.slice.id);
    expect(slice.sparseVariables!({} as never, ctxWith(row.slice, defaultState(row.slice)))).toEqual({});
    const g = groupedOf(row.slice)!;
    const last = row.values[row.values.length - 1];
    expect(g.compile([g.moves.set(row.group, groupValue(row as never, last) as never)])).toEqual({ [row.group]: setTo(groupValue(row as never, last)) });
    expect(g.compile([g.moves.set(row.group, groupValue(row as never, last) as never), g.moves.reset(row.group)])).toEqual({});
  });
});

describe.each(SLICES2.filter((s) => s.fields.length > 1))('$id: the groups are independent', (s) => {
  it('a patch of one group writes only that group\'s variable; both together write both, each frozen', () => {
    const slice = sliceOf(s.id);
    const [a, b] = s.fields;
    const ra = ROWS.find((r) => r.slice.id === s.id && r.group === a.group)!;
    const rb = ROWS.find((r) => r.slice.id === s.id && r.group === b.group)!;
    const va = other(ra);
    const vb = other(rb);
    const both = slice.sparseVariables!(
      { [a.group]: setTo(groupValue(a as never, va)), [b.group]: setTo(groupValue(b as never, vb)) } as never,
      ctxWith(s, defaultState(s)),
    );
    expect(Object.keys(both).sort()).toEqual([a.variable, b.variable].sort());
    expect(norm(both[a.variable] as string)).toBe(frozen(ra, va));
    expect(norm(both[b.variable] as string)).toBe(frozen(rb, vb));
  });
});

// ------------------------------------------------------------------------------------------------ overrides: shift
describe.each(sizeRows)('$title: a relative override (shift) moves the theme one position along the chain, clamped', (row) => {
  // The chain of a step group is its values in order: `none` (when the group opts in) below the smallest step.
  const chain = row.values;
  const slice = () => sliceOf(row.slice.id);
  const land = (from: string, by: number): string => {
    const out = slice().applyPatch!(groupedState(row, from) as never, { [row.group]: shift(by) } as never) as Record<string, Record<string, string>>;
    return out[row.group][row.leaf];
  };

  it('shift(by) from each position lands on the position by places along, as the frozen value of that step says', () => {
    for (let i = 0; i < chain.length; i++) {
      for (const by of [-2, -1, 1, 2]) {
        const j = i + by;
        if (j < 0 || j > chain.length - 1) continue; // the clamps are their own tests
        expect(land(chain[i], by), `${row.title} ${chain[i]} ${by >= 0 ? '+' : ''}${by}`).toBe(chain[j]);
        const vars = slice().sparseVariables!({ [row.group]: shift(by) } as never, ctxWith(row.slice, groupedState(row, chain[i])));
        expect(Object.keys(vars)).toEqual([row.variable]);
        expect(norm(vars[row.variable] as string)).toBe(frozen(row, chain[j]));
      }
    }
  });

  it('a shift clamps at the top of the chain (M9), whatever the size of the shift', () => {
    for (const from of chain) expect(land(from, 99), `${row.title} ${from}`).toBe(chain[chain.length - 1]);
  });

  it('a shift clamps at the bottom of the chain (`none` where the group opts in, else the smallest step)', () => {
    for (const from of chain) expect(land(from, -99), `${row.title} ${from}`).toBe(chain[0]);
  });

  it('a relative override follows the theme: resolved against the state the context carries', () => {
    const patch = { [row.group]: shift(1) } as never;
    const a = slice().sparseVariables!(patch, ctxWith(row.slice, groupedState(row, chain[0])));
    const b = slice().sparseVariables!(patch, ctxWith(row.slice, groupedState(row, chain[1])));
    expect(norm(a[row.variable] as string)).toBe(frozen(row, chain[1]));
    expect(norm(b[row.variable] as string)).toBe(frozen(row, chain[2]));
  });
});

describe.each(choiceRows)('$title: a choice group has no order, so no shift', (row) => {
  it('a shift move is not offered, and a shift patch is not a valid patch', () => {
    const g = groupedOf(row.slice)!;
    expect(g.groups[row.group].chain).toBeUndefined();
    expect(sliceOf(row.slice.id).patchSchema!(z).safeParse({ [row.group]: shift(1) }).success).toBe(false);
  });
});

// ------------------------------------------------------------------------------------------------ flat keys rejected
describe.each(ROWS)('$title: flat keys are rejected', (row) => {
  it('the strict patch schema accepts a constant patch of the group and rejects the old flat key and a bare state', () => {
    const schema = sliceOf(row.slice.id).patchSchema!(z);
    expect(schema.safeParse({ [row.group]: setTo(groupValue(row as never, row.def)) }).success).toBe(true);
    expect(schema.safeParse({ [row.flatField]: row.def }).success, `flat { ${row.flatField}: '${row.def}' }`).toBe(false);
    // a group's state is not a group's patch
    expect(schema.safeParse({ [row.group]: groupValue(row as never, row.def) }).success, 'a bare state in place of a patch').toBe(false);
    // and a key that names no group at all
    expect(schema.safeParse({ nonsense: setTo(groupValue(row as never, row.def)) }).success).toBe(false);
  });

  it('a saved theme with the flat key is rejected, one with the group patch is accepted', () => {
    const snap = (slice: unknown) => ({ schemaVersion: 1, sliceStates: { [row.slice.id]: slice } });
    expect(isThemeSnapshotLike(snap({ [row.flatField]: row.def }))).toBe(false);
    expect(isThemeSnapshotLike(snap({ [row.group]: setTo(groupValue(row as never, row.def)) }))).toBe(true);
    expect(isThemeSnapshotLike(snap({ [row.group]: groupValue(row as never, row.def) }))).toBe(false);
  });

  it('the flat key writes nothing: normalizePatch drops it, the sparse variables are empty', () => {
    const slice = sliceOf(row.slice.id);
    const last = row.values[row.values.length - 1];
    expect(slice.normalizePatch!({ [row.flatField]: last } as never)).toEqual({});
    expect(slice.sparseVariables!({ [row.flatField]: last } as never, ctxWith(row.slice, defaultState(row.slice)))).toEqual({});
  });
});

// ------------------------------------------------------------------------------------------------ components read the group
interface Instance {
  ui: (overrides: unknown) => ReactElement;
  /** Opens the overlay (nothing for an AlertDialog, which is open by its prop). */
  open: () => Promise<void>;
}
/** A rendering of each component with an `overrides` prop. Toast has no `overrides` (its variables come from the provider). */
const INSTANCE: Partial<Record<string, Instance>> = {
  alertdialog: {
    ui: (o) => (
      <AlertDialog isOpen overrides={o as never}>
        <AlertDialog.Body>body</AlertDialog.Body>
      </AlertDialog>
    ),
    open: async () => {},
  },
  popup: {
    ui: (o) => <Popup trigger={<button>Open</button>} overrides={o as never}>content</Popup>,
    open: async () => {
      fireEvent.click(screen.getByText('Open'));
      await settleOverlay();
    },
  },
  hoverCard: {
    ui: (o) => (
      <HoverCard content={<span>Preview</span>} openDelay={0} closeDelay={0} overrides={o as never}>
        <a href="#profile">@jane</a>
      </HoverCard>
    ),
    open: async () => {
      fireEvent.mouseEnter(screen.getByText('@jane'));
      fireEvent.mouseMove(screen.getByText('@jane'));
      await waitFor(() => expect(screen.getByText('Preview')).toBeInTheDocument());
    },
  },
  dropdownmenu: {
    ui: (o) => <DropdownMenu trigger={<button>Options</button>} items={[{ value: 'a', label: 'A' }]} overrides={o as never} />,
    open: () => actAndSettle(() => fireEvent.mouseDown(screen.getByText('Options'))),
  },
  contextmenu: {
    ui: (o) => (
      <ContextMenu items={[{ value: 'c', label: 'Copy' }]} overrides={o as never}>
        <div>Target</div>
      </ContextMenu>
    ),
    open: () => actAndSettle(() => fireEvent.contextMenu(screen.getByText('Target'))),
  },
};

const all = (): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>('*')];
/** The elements (anywhere in the document: overlays are portaled) whose own inline style carries the variable. */
const carriersOf = (variable: string): HTMLElement[] => all().filter((el) => el.style.getPropertyValue(variable) !== '');
/** The elements whose own inline style names `var(<variable>`, and the nearest holder of the variable at or above each. */
function readersOf(variable: string): Array<{ reader: HTMLElement; holder: HTMLElement | null }> {
  // `var(--x` followed by `,` or `)`: a longer name (`--x-y`) is another variable, not a reader of this one
  const reads = new RegExp(`var\\(${variable}[,)]`);
  const readers = all().filter((el) => reads.test(el.getAttribute('style') ?? ''));
  return readers.map((reader) => {
    let holder: HTMLElement | null = reader;
    while (holder && holder.style.getPropertyValue(variable) === '') holder = holder.parentElement;
    return { reader, holder };
  });
}

describe.each(ROWS.filter((r) => INSTANCE[r.slice.id]))('$title: the component reads the group variable (instance scope)', (row) => {
  const inst = INSTANCE[row.slice.id]!;
  const otherVars = row.slice.fields.filter((f) => f.group !== row.group).map((f) => f.variable);

  it('an instance override of the group lands on the element the component styles from, as the frozen value, and writes no other variable of the slice (M4)', async () => {
    const value = other(row);
    render(inst.ui({ [row.group]: setTo(groupValue(row as never, value)) }));
    await inst.open();
    const carriers = carriersOf(row.variable);
    expect(carriers.length, `an element carrying ${row.variable}`).toBeGreaterThan(0);
    for (const el of carriers) expect(norm(el.style.getPropertyValue(row.variable)), row.title).toBe(frozen(row, value));
    for (const v of otherVars) expect(carriersOf(v), `${v} is not written by an override of ${row.group}`).toHaveLength(0);
  });

  it('the component\'s own style reads that variable, and the override reaches it through the cascade', async () => {
    const value = other(row);
    render(inst.ui({ [row.group]: setTo(groupValue(row as never, value)) }));
    await inst.open();
    const readers = readersOf(row.variable);
    // a jsdom that drops a property it does not know leaves no reader to find: fall back to the source
    if (readers.length === 0) {
      const comp = fs.readFileSync(path.join(SRC, 'components', row.slice.compFile), 'utf8');
      expect(comp, `${row.slice.compFile} reads ${row.variable}`).toMatch(new RegExp(`${row.variable}(?![\\w-])`));
      return;
    }
    for (const { holder } of readers) {
      expect(holder, `a holder of ${row.variable} at or above the reader`).not.toBeNull();
      expect(norm(holder!.style.getPropertyValue(row.variable))).toBe(frozen(row, value));
    }
  });

  // from the position below the top (never the default `md` of a Size3 chain's top), one position up is the top
  it.skipIf(row.kind !== 'size')('a shift override of a size group is relative to the theme provider\'s state', async () => {
    const chain = row.values;
    const from = chain[chain.length - 2];
    render(
      <ThemeProvider initialSliceStates={{ [row.slice.id]: { [row.group]: setTo(groupValue(row as never, from)) } } as never}>
        {inst.ui({ [row.group]: shift(1) })}
      </ThemeProvider>,
    );
    await inst.open();
    const carrier = carriersOf(row.variable)[0];
    expect(carrier, `an element carrying ${row.variable}`).toBeDefined();
    expect(norm(carrier!.style.getPropertyValue(row.variable))).toBe(frozen(row, chain[chain.length - 1]));
    expect(frozen(row, chain[chain.length - 1])).not.toBe(frozen(row, row.def));
  });

  it('the old flat override writes nothing', async () => {
    render(inst.ui({ [row.flatField]: row.values[row.values.length - 1] }));
    await inst.open();
    expect(carriersOf(row.variable)).toHaveLength(0);
  });
});

// ------------------------------------------------------------------------------------------------ the provider writes the root
describe.each(ROWS)('$title: the theme provider writes the group variable at the root', (row) => {
  it('an initial state of the group reaches :root as the frozen value, and the default as the frozen default', () => {
    const value = other(row);
    render(<ThemeProvider initialSliceStates={{ [row.slice.id]: { [row.group]: setTo(groupValue(row as never, value)) } } as never}><div>x</div></ThemeProvider>);
    expect(norm(rootVar(row.variable))).toBe(frozen(row, value));
    cleanup();
    document.documentElement.removeAttribute('style');
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    expect(norm(rootVar(row.variable))).toBe(frozen(row, row.def));
  });

  it('setSliceState with a group patch lands on :root; a flat state is not honoured', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    const value = other(row);
    act(() => result.current.setSliceState(row.slice.id as never, { [row.group]: setTo(groupValue(row as never, value)) } as never));
    expect(norm(rootVar(row.variable))).toBe(frozen(row, value));
    act(() => result.current.setSliceState(row.slice.id as never, { [row.flatField]: row.def } as never));
    expect(norm(rootVar(row.variable)), 'a flat patch changes nothing').toBe(frozen(row, value));
  });
});

describe('Toast: the component reads the group variables from the theme root (it has no `overrides`)', () => {
  it('Toast.tsx reads both variables, and the slice owns no other', () => {
    const src = fs.readFileSync(path.join(SRC, 'components', 'Toast/Toast.tsx'), 'utf8');
    for (const f of SLICES2.find((x) => x.id === 'toast')!.fields) expect(src, f.variable).toContain(`var(${f.variable}`);
  });
});

// ------------------------------------------------------------------------------------------------ D1: densityShift
describe('D1: densityShift moves DropdownMenu and ContextMenu by their item padding, and none of the six other things', () => {
  const menus = ['dropdownmenu', 'contextmenu'] as const;
  const itemRow = (id: string) => ROWS.find((r) => r.slice.id === id && r.group === 'item')!;

  it('names each menu by its one group `item`, as a shift patch; the other four slices are not named', () => {
    const d = densityShift(1) as Record<string, Record<string, { kind: string }>>;
    expect(SPACING_IDS).toEqual(['dropdownmenu', 'contextmenu']);
    for (const id of menus) {
      expect(Object.keys(d[id] ?? {}), id).toEqual(['item']);
      expect(d[id].item.kind).toBe('shift');
    }
    for (const id of ['alertdialog', 'popup', 'hoverCard', 'toast']) expect(d[id], `${id} does not move`).toBeUndefined();
  });

  it.each(menus)('%s: densityShift(by) lands the default item padding one step by along the Size3 ladder, clamped, as the frozen value of that step', (id) => {
    const row = itemRow(id);
    const ladder = row.values; // sm, md, lg: no `none`
    const i = ladder.indexOf(row.def);
    const slice = sliceOf(id);
    for (const by of [-99, -2, -1, 1, 2, 99]) {
      const patch = (densityShift(by) as Record<string, unknown>)[id];
      const landed = slice.applyPatch!(slice.defaultState as never, patch as never);
      const j = Math.max(0, Math.min(ladder.length - 1, i + by));
      const vars = slice.getCSSVariables(landed as never) as Record<string, string>;
      expect(norm(vars[row.variable]), `${id} by ${by}`).toBe(frozen(row, ladder[j]));
    }
  });

  it.each(menus)('%s: the shadow is untouched by a density shift (an intensity, not a spacing)', (id) => {
    const slice = sliceOf(id);
    const landed = slice.applyPatch!(slice.defaultState as never, (densityShift(2) as Record<string, unknown>)[id] as never) as Record<string, unknown>;
    expect(landed.shadow).toEqual((slice.defaultState as Record<string, unknown>).shadow);
  });

  it('applyDensityShift lands on a live theme through setSliceState, relative to the live state, on both menus only', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => applyDensityShift(result.current.setSliceState as never, 1));
    for (const id of menus) expect((result.current.sliceStates as Record<string, Record<string, unknown>>)[id].item, id).toEqual({ step: 'lg' });
    for (const s of SLICES2.filter((x) => !menus.includes(x.id as never))) {
      expect(result.current.sliceStates[s.id as never], `${s.id} untouched`).toEqual(defaultState(s));
    }
    act(() => applyDensityShift(result.current.setSliceState as never, -1));
    for (const id of menus) expect((result.current.sliceStates as Record<string, Record<string, unknown>>)[id].item, id).toEqual({ step: 'md' });
    act(() => applyDensityShift(result.current.setSliceState as never, -9));
    for (const id of menus) expect((result.current.sliceStates as Record<string, Record<string, unknown>>)[id].item, id).toEqual({ step: 'sm' });
  });

  it('the shifted theme reaches :root: one step roomier is the frozen value of the next step', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
    const { result } = renderHook(() => useTheme(), { wrapper });
    act(() => applyDensityShift(result.current.setSliceState as never, 1));
    for (const id of menus) {
      const row = itemRow(id);
      expect(norm(rootVar(row.variable)), id).toBe(frozen(row, 'lg'));
    }
  });
});
