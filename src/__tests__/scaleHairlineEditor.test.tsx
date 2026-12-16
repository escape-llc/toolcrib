/**
 * Issue #1228: the Theme Editor controls for the four new border-width fields can select the
 * hairline sentinel.
 *
 * Oracle: the issue's scope item 4 ("Theme Editor controls show the sentinel; docs say a
 * hairline is not a step"): each new field's control offers 'hairline' alongside 'none' and
 * the five steps, selecting it writes exactly the state value 'hairline', and its label does
 * not call it a step. API choice made here (the contract names no element): the control is
 * a labelled Select (role `combobox`), identified by which state key its selection changes,
 * the same probe the wiring tests of #1214 use (scaleRadiusBorderWiring.test.tsx). The
 * field names are U (the contract's proposal). A hairline-only opt-in is the field's own
 * business: this test only requires the options below to be present.
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { SLICE_EDITOR_CONTROLS } from '../components/ThemeEditor/sliceEditorControls';
import { landEditorChange } from './testUtils/landEditorChange';
import { AccordionThemeSlice } from '../components/Accordion/AccordionSlice';
import { CardThemeSlice } from '../components/Card/CardSlice';
import { DataTableThemeSlice } from '../components/DataTable/DataTableSlice';
import { TabThemeSlice } from '../components/TabStrip/TabSlice';
import { InputThemeSlice } from '../components/Form/InputSlice';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

type Rec = Record<string, unknown>;
interface Call { prev: Rec; next: Rec }

function Host({ id, defaults, log }: { id: string; defaults: Rec; log: Call[] }): ReactNode {
  const [s, setS] = useState<Rec>({ ...defaults });
  return <>{SLICE_EDITOR_CONTROLS[id](s, (change: Rec) => { const n = landEditorChange(id, s, change); log.push({ prev: s, next: n }); setS(n); })}</>;
}

const isRec = (x: unknown): x is Rec => typeof x === 'object' && x !== null && !Array.isArray(x);
const leafAt = (o: unknown, path: string): unknown => path.split('.').reduce<unknown>((v, k) => (isRec(v) ? v[k] : undefined), o);
/** Dotted paths of every leaf that differs between two states, descending into records. */
function changedLeaves(a: unknown, b: unknown, prefix = ''): string[] {
  if (isRec(a) && isRec(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => changedLeaves(a[k], b[k], prefix ? `${prefix}.${k}` : k));
  }
  return a === b ? [] : [prefix];
}

/** Opens every Select of a slice's editor control, picks each option, and records what each offers and writes. */
function probe(id: string, defaults: Rec) {
  const log: Call[] = [];
  const first = render(<Host id={id} defaults={defaults} log={log} />);
  const count = screen.getAllByRole('combobox').length;
  first.unmount();
  const result: Array<{ key: string | null; labels: string[]; values: Set<unknown> }> = [];
  for (let i = 0; i < count; i++) {
    // A fresh editor per Select: picking a sum's other variant (e.g. lines: none) removes the sibling controls that follow it.
    const fresh = render(<Host id={id} defaults={defaults} log={log} />);
    const start = log.length;
    let labels: string[] = [];
    for (let j = 0; ; j++) {
      const combo = screen.getAllByRole('combobox')[i];
      if (!screen.queryByRole('listbox')) fireEvent.click(combo);
      const opts = within(screen.getByRole('listbox')).getAllByRole('option');
      if (j === 0) labels = opts.map((o) => (o.textContent ?? '').replace(/✓\s*$/, '').trim());
      if (j >= opts.length) {
        fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
        break;
      }
      fireEvent.click(opts[j]);
    }
    const calls = log.slice(start);
    // A grouped slice nests its fields in groups, so a field is identified by its leaf path (`header.width`).
    const keys = new Set<string>();
    for (const c of calls) for (const k of changedLeaves(c.prev, c.next)) keys.add(k);
    const key = keys.size === 1 ? [...keys][0] : null;
    const values = new Set<unknown>();
    if (key) for (const c of calls) { values.add(leafAt(c.next, key)); values.add(leafAt(c.prev, key)); }
    result.push({ key, labels, values });
    fresh.unmount();
  }
  return { result, log };
}

const FIELDS = [
  { slice: AccordionThemeSlice, field: 'frame.edge.width', base: {} },
  { slice: CardThemeSlice, field: 'headerEdge.width', base: {} },
  { slice: DataTableThemeSlice, field: 'rowLines.width', base: {} },
  // The default Tab variant (pills) has no edge, so the probe starts from the cards variant.
  { slice: TabThemeSlice, field: 'active.edge.width', base: { active: { variant: 'cards', subtheme: 'primary', edge: { line: 'solid', width: 'hairline' } } } },
] as const;

// An `Edge` group (#1307, and #1308 step 5) writes a zero width as the no-line variant, so its width control offers
// the hairline and the five steps only.
describe.each(FIELDS)('Theme Editor, $slice.id: the $field control', ({ slice, field, base }) => {
  const defaults = { ...(slice.defaultState as unknown as Rec), ...base } as Rec;
  const hits = () => probe(slice.id, defaults).result.filter((r) => r.key === field);

  it('is one Select for the field', () => {
    expect(hits()).toHaveLength(1);
  });

  it("can select the sentinel: it offers 'hairline' and all five steps, and each writes exactly that state value", () => {
    const [h] = hits();
    expect([...h.values].sort()).toEqual(['hairline', 'lg', 'md', 'sm', 'xl', 'xs']);
  });

  it('labels every step by its name and the sentinel as a hairline, never as a step', () => {
    const [h] = hits();
    expect(h.labels).toHaveLength(6);
    const hairlineLabels = h.labels.filter((l) => /hairline|thin/i.test(l));
    expect(hairlineLabels).toHaveLength(1);
    expect(hairlineLabels[0]).not.toMatch(/step|smallest|\bxs\b|scale/i);
    for (const step of ['xs', 'sm', 'md', 'lg', 'xl']) expect(h.labels.map((l) => l.toLowerCase())).toContain(step);
  });

  it('the hairline option is the one written as the string `hairline`, so the default state is shown selected', () => {
    expect(leafAt(defaults, field)).toBe('hairline');
    const log: Call[] = [];
    render(<Host id={slice.id} defaults={defaults} log={log} />);
    expect(log).toEqual([]);
  });

  it('the field has exactly one control: no other Select writes it', () => {
    const all = probe(slice.id, defaults).result;
    expect(all.filter((r) => r.key === field)).toHaveLength(1);
  });
});

describe("opt-in is not wider than the four sites: Input's border width control offers no hairline", () => {
  it('Input & Textarea border width: none and the five steps only', () => {
    const { result } = probe(InputThemeSlice.id, InputThemeSlice.defaultState as unknown as Rec);
    // #1308 step 7 batch 3: Input is grouped, so the field is identified by its leaf path `borderWidth.step`
    const bw = result.filter((r) => r.key === 'borderWidth.step');
    expect(bw).toHaveLength(1);
    expect([...bw[0].values].sort()).toEqual(['lg', 'md', 'none', 'sm', 'xl', 'xs']);
    expect(bw[0].labels.some((l) => /hairline|thin/i.test(l))).toBe(false);
  });
});
