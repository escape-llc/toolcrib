/**
 * #1308 step 8, batch 8b: the generic control emitter and the simple slices.
 *
 * Contract: the step 8 rulings (D2: labels, ordering and overrides live in an editor-only spec table beside
 * `ThemeEditor`, widget type and options derive from the group; D3: groups with no control today stay hidden) and the
 * batch 8b brief. Laws applied: none of `LAWS.md` changes; the new law is "a derived control emits the slice's own move".
 * Oracles: `compile([moves.set(..)])` and the strict `patchSchema` of the same slice (emitter laws);
 * `fixtures/editorPre1308s8a.json`, the editor at e79e680 (labels, order, help text). `slicesBatch8a.baseline.test.tsx`
 * stays unchanged, is not regenerated, and pins option labels and emitted patches of the real slices.
 *
 * SPECIFIED SHAPE (the test author's API choices; types in `testUtils/slicesBatch8b.ts`):
 *  - `ThemeEditor/deriveControls.tsx` exports `deriveControls(grouped, spec?)`, returning `(state, onChange) => node`,
 *    the `sliceControls` signature. It is a plain function (no hooks in its body: the editor calls it in a loop).
 *  - `ThemeEditor/sliceSpecs.ts` exports `SLICE_SPECS: Record<sliceId, Record<group, {label, tooltip?, options?}>>`,
 *    plain data. Key order is display order; a group with no key is hidden. `options` maps value to label.
 *  - `choice`, `step`, `tier`: one select; `edge`: a `None`/`Solid` select and, while solid, `<label> Width`
 *    (`hairline (thin)`; `Solid` starts at hairline); `number`: a slider named by the label; `sum`: a tag select
 *    (option text `String(tag)`) followed by the current case's field controls in field order (their labels are free);
 *    `unit`, `custom`: nothing.
 *  - `SLICE_EDITOR_CONTROLS` keeps every id (many existing tests index it); a simple id's entry is derived, not written.
 *
 * CONSUMER SLICE with no `sliceControls` and no spec: `<ThemeEditor>` omits it, as today (`appThemeSlice.test.tsx` pins
 * that, and the registry's `ThemeSlice` carries no groups to derive from). The function itself, called with no spec,
 * gives every derivable group in key order, labelled by group name, options by value.
 *
 * SIMPLE SLICES (emitted; the list is `SIMPLE` in the helpers): alertdialog, appshell, breadcrumb, button, card,
 * carousel, chart, collapsible, combobox, commandpalette, contextmenu, datepicker, dropdownmenu, fileUpload, gallery,
 * hoverCard, input, kbd, label, modal, popup, radiogroup, rating, scrollArea, select, separator, sidebar, stepper,
 * table (stripes hidden), text, toast, toggle, togglecontrol, toolbar, tooltip, tree, uigroup, viewer.
 * Still hand-written (audit section 3): accordion, animation, avatar, drawer, livingColor, progress, slider, tab,
 * typography, viewport, vumeter.
 *
 * DOUBTS (the arbiter confirms or amends):
 *  B1 the audit says an app slice without a spec "gets derived controls" in the editor. Not specified here: it needs
 *     the registry to carry groups and would contradict `appThemeSlice.test.tsx`. Nor is a barrel export specified.
 *  B2 `number` has no step in the descriptor; only its bounds (Home, End) are pinned. No simple slice has one.
 *  B3 `sum` and `tier` have no simple built-in user; 8c may need more spec vocabulary (switch, checkbox).
 *  B4 a hand-written control moved into another file under `ThemeEditor/` with its label spelled there is caught by the
 *     label scan; one whose label is read from the spec is not.
 *
 * MUTATION PROOFS (plausible misreadings, and the law that catches each):
 *  M1  emitting the option label instead of the value -> "choice and step".
 *  M2  wrapping a bare (`field: null`) value in an object -> "choice and step" (leaf groups).
 *  M3  emitting `String(tag)` for a boolean tag -> "sum".
 *  M4  `Solid` starting at `xs` -> "edge".
 *  M5  groups shown in `grouped.groups` order, not spec order -> "order and hiding", "labels and order" (carousel).
 *  M6  a group outside the spec shown -> "order and hiding", "labels and order" (table stripes).
 *  M7  tooltip dropped -> "labels and option labels", "labels and order".
 *  M8  slider bounds off -> "number".
 *  M9  a simple slice left hand-written -> "no hand-written entry", "no label spelled outside the table".
 *  M10 the spec imported by a component or the barrel -> "imported only by the editor".
 *  M11 a module-scope call in the table -> "plain data".
 *
 * MUTATION RUN AT 720ba79: M9 holds today (the three slice laws are red for every simple slice). M1 to M8, M10 and M11
 * NOT RUN: they need the emitter and the table; the arbiter plants them once these exist.
 */
import { describe, it, expect } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import fc from 'fast-check';
import { z } from 'zod';
import baseline from './fixtures/editorPre1308s8a.json';
import { defineGroup, defineGroupedSlice } from '../theme/groupedSlice';
import { css } from '../theme/cssKinds';
import { choiceGroup } from '../theme/groups/choiceGroup';
import { constGroup } from '../theme/groups/constGroup';
import { edgeGroup } from '../theme/groups/edgeGroup';
import { numberGroup } from '../theme/groups/numberGroup';
import { spacingGroup } from '../theme/groups/spacingGroup';
import { leafGroup, sumGroup } from '../theme/groups/sumGroup';
import { tierGroup } from '../theme/groups/tierGroup';
import { builtInGroups, casesOf, controlOf } from './testUtils/slicesBatch8a';
import {
  choose,
  COMPOUND,
  deriveControls,
  helpOf,
  labelOf,
  mountControl,
  optionsOf,
  press,
  selects,
  SIMPLE,
  sliceSpecs,
  type SliceSpec,
} from './testUtils/slicesBatch8b';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

const sliceOf = (groups: Record<string, unknown>): any => defineGroupedSlice({ id: 'synthetic-8b', name: 'Synthetic', category: 'Containers', groups: groups as never });

/** The one patch the control emitted is the slice's move to `value`, and the strict schema takes it. */
function emitted(slice: any, log: unknown[], group: string, value: unknown) {
  expect(log).toEqual([slice.compile([slice.moves.set(group, value)])]);
  const parsed = slice.theme.patchSchema(z).safeParse(log[0]);
  expect(parsed.success, JSON.stringify(log[0])).toBe(true);
}

const words = fc.uniqueArray(fc.stringMatching(/^[a-z]{2,6}$/), { minLength: 2, maxLength: 4 }) as fc.Arbitrary<[string, ...string[]]>;
const LONG = 120_000;

/** Every option of a group's single select, each from a state holding another value. */
async function everyOption(slice: any, group: string, values: readonly string[], value: (v: string) => unknown, text: (v: string) => string, spec?: SliceSpec) {
  for (const v of values) {
    const other = values.find((o) => o !== v)!;
    const { log } = mountControl(slice, deriveControls(slice, spec), { [group]: value(other) });
    expect(selects()).toHaveLength(1);
    await choose(selects()[0]!, text(v));
    emitted(slice, log, group, value(v));
    cleanup();
  }
}

describe('8b-1: the emitter, over synthetic slices', () => {
  it('choice and step: each option emits the slice move, for keyed and bare values', { timeout: LONG }, async () => {
    await fc.assert(
      fc.asyncProperty(words, fc.boolean(), async (options, leaf) => {
        const inner = choiceGroup({ field: 'tone', vars: { '--ai-x': 'other' }, options, defaultOption: options[0], emit: (o) => ({ '--ai-x': css.other(o) }) });
        const slice = sliceOf({ g: leaf ? leafGroup(inner, 'tone') : inner });
        await everyOption(slice, 'g', options, (v) => (leaf ? v : { tone: v }), (v) => v);
      }),
      { numRuns: 6, seed: 8 },
    );
    for (const none of [true, false]) {
      for (const leaf of [true, false]) {
        const inner = spacingGroup({ sites: { '--ai-x': [1] }, none, ladder: 'size3', defaultStep: 'md' });
        const slice = sliceOf({ g: leaf ? leafGroup(inner, 'step') : inner });
        await everyOption(slice, 'g', [...(none ? ['none'] : []), 'sm', 'md', 'lg'], (v) => (leaf ? v : { step: v }), (v) => v);
      }
    }
  });

  it('tier: each base mode emits the slice move', { timeout: LONG }, async () => {
    const slice = sliceOf({ g: tierGroup({ vars: { '--ai-x': 'length' }, emit: (m) => ({ '--ai-x': css.length(m) }) }) });
    await everyOption(slice, 'g', ['none', 'xs', 'sm', 'md', 'lg', 'xl'], (v) => ({ base: v }), (v) => v);
  });

  it('edge: the line, then the width while solid', { timeout: LONG }, async () => {
    const slice = sliceOf({ g: edgeGroup({ var: '--ai-x', defaultValue: { line: 'none' } }) });
    const control = () => deriveControls(slice, { g: { label: 'Rim' } });

    let run = mountControl(slice, control());
    expect(selects().map(labelOf)).toEqual(['Rim']);
    expect(await optionsOf(selects()[0]!)).toEqual(['None', 'Solid']);
    await choose(selects()[0]!, 'Solid');
    emitted(slice, run.log, 'g', { line: 'solid', width: 'hairline' });
    expect(selects().map(labelOf)).toEqual(['Rim', 'Rim Width']);
    cleanup();

    run = mountControl(slice, control(), { g: { line: 'solid', width: 'md' } });
    await choose(selects()[0]!, 'None');
    emitted(slice, run.log, 'g', { line: 'none' });
    cleanup();

    for (const width of ['hairline', 'xs', 'sm', 'md', 'lg', 'xl']) {
      run = mountControl(slice, control(), { g: { line: 'solid', width: width === 'md' ? 'lg' : 'md' } });
      await choose(selects()[1]!, width === 'hairline' ? 'hairline (thin)' : width);
      emitted(slice, run.log, 'g', { line: 'solid', width });
      cleanup();
    }
  });

  it('number: a slider named by the label, between the group bounds, keyed and bare', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: -20, max: 20 }), fc.integer({ min: 2, max: 20 }), fc.boolean(), async (min, width, leaf) => {
        const max = min + width;
        const inner = numberGroup({ var: '--ai-x', kind: 'length', min, max, default: min + 1, render: (n) => css.length(`${n}px`) });
        const slice = sliceOf({ g: leaf ? leafGroup(inner, 'value') : inner });
        for (const [key, n] of [['End', max], ['Home', min]] as const) {
          const run = mountControl(slice, deriveControls(slice, { g: { label: 'Amount' } }));
          await press(screen.getByRole('slider', { name: 'Amount' }), key);
          emitted(slice, run.log, 'g', leaf ? n : { value: n });
          cleanup();
        }
      }),
      { numRuns: 6, seed: 8 },
    );
  });

  it.each([
    ['string tags', 'on', 'off'],
    ['boolean tags', true, false],
  ])('sum, %s: the tag select, then the fields of the case', { timeout: LONG }, async (_n, first, second) => {
    const step = spacingGroup({ sites: { '--ai-x': [1] }, none: false, ladder: 'size3', defaultStep: 'md' });
    const slice = sliceOf({
      g: sumGroup({
        tag: 'kind',
        defaultTag: first,
        cases: [
          { tag: first, fields: { size: leafGroup(step, 'step') } },
          { tag: second, fields: { fixed: constGroup({ '--ai-x': css.length('0') }) } },
        ],
      }),
    });
    const control = () => deriveControls(slice, { g: { label: 'Shape' } });
    const initial = slice.defaultState.g as Record<string, unknown>;
    expect(initial).toEqual({ kind: first, size: 'md' });

    let run = mountControl(slice, control());
    expect(selects()).toHaveLength(2);
    expect(labelOf(selects()[0]!)).toBe('Shape');
    expect(await optionsOf(selects()[0]!)).toEqual([String(first), String(second)]);
    await choose(selects()[1]!, 'lg');
    emitted(slice, run.log, 'g', { kind: first, size: 'lg' });
    cleanup();

    run = mountControl(slice, control());
    await choose(selects()[0]!, String(second));
    emitted(slice, run.log, 'g', { kind: second });
    expect(selects(), 'a case of unit fields has no further control').toHaveLength(1);
    await choose(selects()[0]!, String(first));
    const back = slice.apply({ g: { kind: second } }, run.log[1]).g as Record<string, unknown>;
    expect(back.kind).toBe(first);
    emitted(slice, run.log.slice(1), 'g', back);
  });

  const mixed = () => {
    const bare = { defaultValue: null, normalize: () => null, schema: (x: typeof z) => x.null() };
    const choice = (v: string) => choiceGroup({ field: 'tone', vars: { [v]: 'other' }, options: ['a', 'b'], defaultOption: 'a', emit: (o) => ({ [v]: css.other(o) }) });
    return sliceOf({
      alpha: choice('--ai-a'),
      fixed: constGroup({ '--ai-b': css.length('0') }),
      beta: choice('--ai-c'),
      own: defineGroup({ ...bare, vars: ['--ai-d'], emit: () => ({ '--ai-d': 'x' }) }),
      gamma: choice('--ai-e'),
    });
  };
  const WIDGETS = () => document.querySelectorAll('[role="combobox"], [role="switch"], [role="checkbox"], input[type="range"]');

  it('order and hiding: the spec names the shown groups, in display order', () => {
    fc.assert(
      fc.property(fc.shuffledSubarray(['alpha', 'beta', 'gamma']), (names) => {
        const slice = mixed();
        mountControl(slice, deriveControls(slice, Object.fromEntries(names.map((n) => [n, { label: `The ${n}` }]))));
        expect(selects().map(labelOf)).toEqual(names.map((n) => `The ${n}`));
        expect(WIDGETS()).toHaveLength(names.length);
        cleanup();
      }),
      { numRuns: 20, seed: 8 },
    );
  });

  it('with no spec: every derivable group in key order, labelled by name; unit and custom groups are absent', async () => {
    const slice = mixed();
    mountControl(slice, deriveControls(slice));
    expect(selects().map(labelOf)).toEqual(['alpha', 'beta', 'gamma']);
    expect(WIDGETS()).toHaveLength(3);
    expect(await optionsOf(selects()[0]!)).toEqual(['a', 'b']);
  });

  it('labels and option labels come from the spec, the value where it names none; the tooltip describes', async () => {
    const slice = mixed();
    mountControl(slice, deriveControls(slice, { beta: { label: 'Second', tooltip: 'Why beta', options: { b: 'Bee' } } }));
    expect(selects().map(labelOf)).toEqual(['Second']);
    expect(helpOf(selects()[0]!)).toBe('Why beta');
    expect(await optionsOf(selects()[0]!)).toEqual(['a', 'Bee']);
  });

  it('the control is a plain function: it may be called outside a render', () => {
    const slice = mixed();
    expect(() => deriveControls(slice)(slice.defaultState, () => {})).not.toThrow();
  });
});

const sources = import.meta.glob(['../**/*.{ts,tsx}', '!../__tests__/**'], { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const editorDir = '../components/ThemeEditor/';
const uncomment = (text: string) => text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const HAND = sources[`${editorDir}sliceEditorControls.tsx`] ?? '';

interface Shot {
  label: string;
  help?: string;
}
const sections = baseline.sections as unknown as Record<string, Record<string, { controls: Shot[] }>>;
const labelsAt = (id: string, name: string) => sections[id]![name]!.controls.map((c) => [c.label, c.help ?? '']);

describe('8b-2: the simple slices are emitted', () => {
  const builtIn = builtInGroups();
  const groupsOf = (id: string) => builtIn.filter((g) => g.id === id);
  const grouped = import.meta.glob(['../theme/*.{ts,tsx}', '../components/**/*Slice.tsx'], { eager: true }) as Record<string, Record<string, unknown>>;
  const sliceFor = (id: string): any =>
    Object.values(grouped)
      .flatMap((m) => Object.entries(m))
      .find(([n, v]) => n.endsWith('Grouped') && (v as { id?: string }).id === id)![1];

  it('the two lists are the editor sections, with no overlap', () => {
    expect([...SIMPLE, ...COMPOUND].sort()).toEqual(Object.keys(sections).sort());
    expect(new Set([...SIMPLE, ...COMPOUND]).size).toBe(SIMPLE.length + COMPOUND.length);
  });

  it('no simple slice needs more than one control per group', () => {
    for (const id of SIMPLE) {
      for (const g of groupsOf(id)) expect(['choice', 'step', 'edge', 'unit', 'custom'], `${id}.${g.group}`).toContain(controlOf(g.def, id).type);
    }
  });

  it.each(SIMPLE)('%s: the table names exactly the derivable groups', (id) => {
    const derivable = groupsOf(id).filter((g) => !['unit', 'custom'].includes(controlOf(g.def, id).type)).map((g) => g.group);
    const spec = sliceSpecs()[id];
    expect(spec, `${id} has no spec`).toBeDefined();
    expect(Object.keys(spec!).sort()).toEqual(derivable.sort());
  });

  it.each(SIMPLE)('%s: labels and order, help text included, in every state', (id) => {
    const slice = sliceFor(id);
    for (const [name, overrides] of casesOf(id)) {
      mountControl(slice, deriveControls(slice, sliceSpecs()[id]), overrides);
      expect(selects().map((el) => [labelOf(el), helpOf(el)]), name).toEqual(labelsAt(id, name));
      cleanup();
    }
  });

  it.each(SIMPLE)('%s: no hand-written entry', (id) => {
    expect(uncomment(HAND)).not.toMatch(new RegExp(`^\\s*['"]?${id}['"]?\\s*(:\\s*(async\\s+)?(function\\b|\\()|\\()`, 'm'));
  });

  it.each(SIMPLE)('%s: no label spelled outside the table', (id) => {
    // an edge's width row is derived from its label, so the labels here are the baseline's
    const labels = labelsAt(id, 'default').map(([label]) => label!);
    const elsewhere = Object.entries(sources).filter(([file]) => file.startsWith(editorDir) && !/\/(sliceSpecs\.tsx?|ThemeEditor\.tsx)$/.test(file));
    for (const [file, text] of elsewhere) {
      for (const label of labels) {
        expect(['"', "'", '`'].some((q) => uncomment(text).includes(`${q}${label}${q}`)), `${file} spells ${label}`).toBe(false);
      }
    }
  });
});

describe('8b-3: tree-shaking', () => {
  const table = () => {
    const found = Object.entries(sources).find(([file]) => /ThemeEditor\/sliceSpecs\.tsx?$/.test(file));
    expect(found, 'ThemeEditor/sliceSpecs').toBeDefined();
    return uncomment(found![1]);
  };

  it('the table and the emitter are imported only by the editor', () => {
    table();
    const importers = Object.entries(sources)
      .filter(([, text]) => /(from\s+|import\s*\(?\s*)['"][^'"]*\/(sliceSpecs|deriveControls)['"]/.test(uncomment(text)))
      .map(([file]) => file);
    expect(importers.length).toBeGreaterThan(0);
    expect(importers.filter((file) => !file.startsWith(editorDir))).toEqual([]);
  });

  it('the table is plain data: no call anywhere in it', () => {
    const code = table().replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, "''");
    expect(code).not.toContain('(');
    const specs = sliceSpecs();
    expect(JSON.parse(JSON.stringify(specs))).toEqual(specs);
  });

  it('the emitter makes no module-scope call', () => {
    const found = Object.entries(sources).find(([file]) => /ThemeEditor\/deriveControls\.tsx?$/.test(file));
    expect(found, 'ThemeEditor/deriveControls').toBeDefined();
    expect(uncomment(found![1])).not.toMatch(/^((export\s+)?(const|let)\s+\w+(\s*:[^=]+)?\s*=\s*(new\s+)?)?[A-Za-z_$][\w$.]*(<[^>\n]*>)?\(/m);
  });
});
