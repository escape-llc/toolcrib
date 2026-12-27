/**
 * LAWS.md T113 (derived editor controls emit the slice's own move) for the container slices.
 * #1308 step 5, law B6: the Theme Editor sections of the six container slices.
 *
 * Sources outside the code:
 *  - the step 5 contract comment on #1308, B6: the sections emit moves (a patch), with the same field labels and
 *    options, except that the two border-width fields use the shared edge control of Card and Table (line none or
 *    solid, width while solid), hidden under a variant with no edge; a Tab variant change keeps the chosen colour;
 *  - the labels and options below were read off the rendered editor before step 5 changed it (the Card section for
 *    the edge control's options).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { SLICE_EDITOR_CONTROLS } from './testUtils/slicesBatch8c';
import { globalThemeSliceRegistry } from '../theme/slice';
import { ensureThemeSlicesRegistered } from '../theme/registerThemeSlices';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

ensureThemeSlicesRegistered();
afterEach(cleanup);

type Rec = Record<string, unknown>;
const S3 = ['sm', 'md', 'lg'];
const S5 = ['xs', 'sm', 'md', 'lg', 'xl'];
const LINE = ['None', 'Solid'];
const WIDTH = ['hairline (thin)', ...S5];

const FIELDS: Record<string, [string, string[]][]> = {
  accordion: [
    ['Accordion Header Padding', S5],
    ['Inter-Header Item Gap Margin', ['none', ...S3]],
    ['Panel Transition & Animation Preset', ['Slide & Fade Down (Smooth 0.25s)', 'Quick Expand (Snappy 0.2s)', 'Scale & Fade (Pop In)', 'None (Instant Toggle)']],
  ],
  collapsible: [['Collapsible Header & Content Padding', S5]],
  tab: [
    ['Tab Group Variant', ['Pills (Rounded Pill Triggers)', 'Underline (Bottom Active Indicator)', 'Cards (Folder Tab Header Style)', 'Segment (Segmented Control)']],
    ['Tab Density & Size', S3],
    ['Tab Panel Switch Animation', ['Fade In (Smooth Dissolve Transition)', 'Scale & Fade (Pop & Scale Transition)', 'None (Instant Panel Switching)']],
  ],
  stepper: [
    ['Stepper Indicator Size', S3],
    ['Step Transition', ['Slide (direction of travel)', 'Fade', 'None']],
  ],
  appshell: [['App Shell Header & Main Density', ['none', ...S5]]],
  sidebar: [['Sidebar Nav Item Spacing', ['none', ...S3]]],
};

const sliceOf = (id: string) => globalThemeSliceRegistry.get(id)!;

function Host({ id, initial, log }: { id: string; initial: Rec; log: { change: Rec; next: Rec }[] }): ReactNode {
  const [state, setState] = useState<Rec>(initial);
  const slice = sliceOf(id);
  return (
    <>
      {SLICE_EDITOR_CONTROLS[id](state as never, (change: Rec) => {
        const next = (slice.applyPatch ? slice.applyPatch(state as never, change as never) : change) as Rec;
        log.push({ change, next });
        setState(next);
      })}
    </>
  );
}

const textOf = (el: Element) => (el.textContent ?? '').replace(/✓\s*$/, '').trim();
const labelOf = (combo: HTMLElement) => {
  const by = combo.getAttribute('aria-labelledby');
  return (
    combo.getAttribute('aria-label') ??
    (by ? by.split(' ').map((x) => document.getElementById(x)?.textContent ?? '').join(' ') : null) ??
    document.querySelector(`label[for="${combo.id}"]`)?.textContent ??
    ''
  );
};
/** Opens the `i`th select and returns its options (closing it again is the caller's next step: a pick or Escape). */
function open(i: number): HTMLElement[] {
  if (!screen.queryByRole('listbox')) fireEvent.click(screen.getAllByRole('combobox')[i]);
  return within(screen.getByRole('listbox')).getAllByRole('option');
}
/** Every select of the section at `state`: its label and options. */
function controls(id: string, state: Rec) {
  const first = render(<Host id={id} initial={state} log={[]} />);
  const n = screen.queryAllByRole('combobox').length;
  first.unmount();
  return Array.from({ length: n }, (_, i) => {
    const r = render(<Host id={id} initial={state} log={[]} />);
    const label = labelOf(screen.getAllByRole('combobox')[i]);
    const options = open(i).map(textOf);
    r.unmount();
    return { label, options };
  });
}
const same = (a: string[], b: string[]) => JSON.stringify(a) === JSON.stringify(b);
const indexOfOptions = (list: { options: string[] }[], options: string[]) => list.findIndex((c) => same(c.options, options));

/** Picks `option` in the select whose options are `options`, at `state`; returns every change the section emitted. */
function choose(id: string, state: Rec, options: string[], option: string) {
  const i = indexOfOptions(controls(id, state), options);
  expect(i, `a select offering ${options.join(', ')}`).toBeGreaterThanOrEqual(0);
  const log: { change: Rec; next: Rec }[] = [];
  const r = render(<Host id={id} initial={state} log={log} />);
  fireEvent.click(open(i).find((o) => textOf(o) === option)!);
  r.unmount();
  return log;
}

describe.each(Object.keys(FIELDS))('B6, %s: the Theme Editor section', (id) => {
  it('keeps its field labels and options', () => {
    const list = controls(id, sliceOf(id).defaultState as Rec);
    for (const [label, options] of FIELDS[id]) expect(list, label).toContainEqual({ label, options });
    // nothing but the listed fields and, for the accordion (default variant: cards), the edge control
    const extra = list.filter((c) => !FIELDS[id].some(([label]) => label === c.label)).map((c) => c.options);
    expect(extra).toEqual(id === 'accordion' ? [LINE, WIDTH] : []);
  });

  it('emits moves: every change is a canonical patch of the slice`s groups', () => {
    const slice = sliceOf(id);
    const state = slice.defaultState as Rec;
    let changes = 0;
    for (const { options } of controls(id, state)) {
      for (const option of options) {
        for (const { change } of choose(id, state, options, option)) {
          changes++;
          expect(slice.normalizePatch, `${id} is not a grouped slice (B1)`).toBeTypeOf('function');
          expect(Object.keys(change).length).toBeGreaterThan(0);
          for (const [group, patch] of Object.entries(change)) {
            expect(Object.keys(slice.defaultState as Rec)).toContain(group);
            expect(['const', 'shift', 'fiber']).toContain((patch as { kind?: string }).kind);
          }
          expect(slice.normalizePatch!(change)).toEqual(change);
        }
      }
    }
    expect(changes).toBeGreaterThan(0);
  });
  // The accordion section renders about 100 times: 2.1 s locally under coverage, about 2.3x that on CI (#1332).
}, 15_000);

/** The two sums with an edge: where the section keeps it, and which variants have one. */
const EDGED: ReadonlyArray<{ id: string; group: string; withEdge: object[]; without: object[] }> = [
  {
    id: 'accordion',
    group: 'frame',
    withEdge: [
      { variant: 'cards', edge: { line: 'solid', width: 'md' } },
      { variant: 'bordered', edge: { line: 'solid', width: 'md' } },
    ],
    without: [{ variant: 'ghost' }],
  },
  {
    id: 'tab',
    group: 'active',
    withEdge: [{ variant: 'cards', subtheme: 'success', edge: { line: 'solid', width: 'md' } }],
    without: ['pills', 'underline', 'segment'].map((variant) => ({ variant, subtheme: 'success' })),
  },
] as const;

describe.each(EDGED)('B6, $id: the shared edge control', ({ id, group, withEdge, without }) => {
  const at = (value: object): Rec => ({ ...(sliceOf(id).defaultState as Rec), [group]: value });
  const edgeControls = (state: Rec) => controls(id, state).filter((c) => same(c.options, LINE) || same(c.options, WIDTH)).map((c) => c.options);

  it.each(withEdge)('under $variant: a line select and a width select', (value) => {
    expect(edgeControls(at(value))).toEqual([LINE, WIDTH]);
  });

  it.each(without)('under $variant, which has no edge: neither', (value) => {
    expect(edgeControls(at(value))).toEqual([]);
  });

  it('with no line: the width select is hidden', () => {
    expect(edgeControls(at({ ...withEdge[0], edge: { line: 'none' } }))).toEqual([LINE]);
  });

  it.each(withEdge)('under $variant: the two selects write the edge and keep the rest', (value) => {
    const none = choose(id, at(value), LINE, 'None');
    expect(none).toHaveLength(1);
    expect(none[0].next[group]).toEqual({ ...value, edge: { line: 'none' } });
    const wide = choose(id, at(value), WIDTH, 'xl');
    expect(wide).toHaveLength(1);
    expect(wide[0].next[group]).toEqual({ ...value, edge: { line: 'solid', width: 'xl' } });
  });
});

describe('B6: a Tab variant change keeps the chosen colour', () => {
  const VARIANTS = FIELDS.tab[0][1];
  const tab = (active: object): Rec => ({ ...(sliceOf('tab').defaultState as Rec), active });
  const after = (active: object, option: string) => choose('tab', tab(active), VARIANTS, option).slice(-1)[0].next.active;

  it('pills to cards: the colour stays, the edge is the default solid hairline', () => {
    expect(after({ variant: 'pills', subtheme: 'success' }, VARIANTS[2])).toEqual({ variant: 'cards', subtheme: 'success', edge: { line: 'solid', width: 'hairline' } });
  });

  it.each([
    ['underline', 1],
    ['segment', 3],
  ] as const)('cards to %s: the colour stays, the edge goes', (variant, index) => {
    expect(after({ variant: 'cards', subtheme: 'info', edge: { line: 'solid', width: 'md' } }, VARIANTS[index])).toEqual({ variant, subtheme: 'info' });
  });
});
