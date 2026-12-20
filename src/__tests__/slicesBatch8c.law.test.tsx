/**
 * #1308 step 8, batch 8c: the compound slices, and `sliceEditorControls.tsx` is deleted.
 *
 * Contract: the step 8 rulings (D2: labels, ordering and overrides live in an editor-only spec table beside
 * `ThemeEditor`, widget type and options derive from the group; D3: groups with no control today stay hidden) and the
 * batch 8c brief. Laws applied: none of `LAWS.md` changes; 8b's law "a derived control emits the slice's own move" now
 * covers every built-in slice.
 * Oracles: `fixtures/editorPre1308s8a.json`, the editor at e79e680 (text, controls, emitted patches, conditional
 * states); audit section 3 for which control depends on which value; `compile([moves.set(..)])` for emitted values;
 * `git grep` for the deletion.
 *
 * WHAT THE SPEC TABLE MUST EXPRESS beyond `group.control`. The laws observe only what `deriveControls(grouped,
 * SLICE_SPECS[id])` draws and emits, so the key names are the implementer's. It stays plain JSON data with no call
 * (8b-3 law), so each of these is data, and the emitter names no slice id:
 *  - rows: an entry is not always one whole group. Tab draws Variant (group `active`), Density (group `size`), then
 *    Border and Width (group `active` again). So an entry can name a group and a part of it, and key order is row order.
 *    A group or a sum field with no entry is hidden (tab `subtheme`, accordion frame `variant`), its value kept.
 *  - conditional visibility: a sum's case fields show with their case (that hides the accordion edge under `ghost`, the
 *    tab edge outside `cards`, the viewport sliders under `none`). Two cases differ: the avatar and progress radius
 *    stays visible while round (showing `md`), and the LivingColor duration stays, disabled, while off (showing the
 *    default). The Drawer extent is hidden while `fill` is true.
 *  - composite widgets: a two-tag sum or a boolean field as a switch or a checkbox (Round, Floating card header, Fill
 *    the screen); two selects over one record (slider thumb size, then shape); a value that changes option set
 *    (drawer header margin, where detaching from `none` gives `md`).
 *  - custom groups (`animation.motion`, `drawer.size`) have no descriptor: the table gives their fields, widget kinds
 *    and option values.
 *  - slider overrides: range and step in value units (master font size 12..24 although the group allows 6..72), a
 *    position scale (speed x100, inset x4) and the readout or `aria-valuetext` unit.
 * Option labels stay `options` (value to label) and help text stays `tooltip`.
 *
 * API CHOICES of the test author: `testUtils/slicesBatch8c.ts` replaces the record `SLICE_EDITOR_CONTROLS` with
 * `deriveControls(<id>Grouped, SLICE_SPECS[id])`; a new component's `export-patches` `theme_slice` check asks for hunks
 * in `theme/registerThemeSlices.ts` and `components/ThemeEditor/sliceSpecs.ts`, and `SHARED_FILES` lists the latter
 * (`cli/test/exportPatches.test.js`).
 *
 * EXISTING TESTS UPDATED (they imported or read `sliceEditorControls`): appThemeSlice, avatarRound.law,
 * avatarRound.wiring, containerEditor.law, extentDrawer, scaleControlWiring, scaleHairlineEditor,
 * scaleIntensityWiring, scaleRadiusBorderWiring, scaleSpacingWiring, slicesBatch7/8/9a/9c laws, ThemeEditor; the 8b
 * law "no hand-written entry" is removed (the deletion law replaces it); `cli/test` fixtures; one e2e comment.
 * `testUtils/slicesBatch8a.ts` only gains two exports; the 8a baseline and fixture are unchanged.
 *
 * DOUBTS (the arbiter confirms or amends):
 *  C1 the editor needs a slice id to grouped object map. If it lives in its own file and a contribution must edit it,
 *     that file belongs in `SHARED_FILES` too.
 *  C2 `Slider` puts `aria-describedby` on the thumb wrapper, not on the range input, so a screen reader may not read a
 *     slider's help. The tooltip law accepts either; fixing `Slider` is out of this batch unless ruled.
 *  C3 the deletion law covers `.claude/skills`, `contributing/`, `design/` and the generated docs (tracked, not tests).
 *  C4 the patches are pinned at the baseline's states only; no law drives the compound controls over random states.
 *  C5 the test author read `deriveControls.tsx` (the 8b emitter) before writing this file.
 *
 * MUTATION PROOFS (plausible misreadings, and the law that catches each):
 *  M1  emitting the option label, not the value -> "labels that differ from values".
 *  M2  a number control dropping the spec tooltip -> "the spec tooltip describes the slider".
 *  M3  a help text on every slider, tooltip or not -> "no tooltip, no description".
 *  M4  the avatar or progress radius hidden while round -> "what shows depends on the value", "the same controls".
 *  M5  the accordion edge shown under `ghost`, or tab edge outside `cards` -> "what shows depends on the value".
 *  M6  a slider range taken from the group instead of the override -> "the same controls" (typography).
 *  M7  a hidden group or field given a control (D3) -> "what shows depends on the value".
 *  M8  a compound control left hand-written, or moved to another editor file -> "no file", "no label outside".
 *  M9  the emitter branching on a slice id -> "the emitter names no slice".
 *
 * MUTATION RUN AT 6b736e6 (src reverted after): M1 caught (`option` returning the label as value: the choice, step,
 * tier and sum cases fail). M2 holds today (the emitter passes no tooltip to a slider: law red). M8 holds today (the
 * file exists). M3 to M7 and M9 NOT RUN: they need the compound slices derived; the arbiter plants them then.
 *
 * HARNESS CHECK AT 6b736e6 (reverted after): with the helper handing compound ids back to the hand-written record, the
 * 34 baseline cases, the 12 visibility laws and every updated existing test pass, so they are satisfiable and agree with
 * today's editor. With `sliceSpecs.ts` planted in `exportPatches.js`, all 621 cli tests pass.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createElement, Fragment } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import fc from 'fast-check';
import baseline from './fixtures/editorPre1308s8a.json';
import { defineGroupedSlice } from '../theme/groupedSlice';
import { css } from '../theme/cssKinds';
import { choiceGroup } from '../theme/groups/choiceGroup';
import { numberGroup } from '../theme/groups/numberGroup';
import { spacingGroup } from '../theme/groups/spacingGroup';
import { leafGroup, sumGroup } from '../theme/groups/sumGroup';
import { tierGroup } from '../theme/groups/tierGroup';
import { casesOf, labelOf, shoot, type Harness } from './testUtils/slicesBatch8a';
import { choose, COMPOUND, deriveControls, mountControl, optionsOf, selects, SIMPLE, sliceSpecs } from './testUtils/slicesBatch8b';
import { editorControl, groupedOf } from './testUtils/slicesBatch8c';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

afterEach(cleanup);

const LONG = 120_000;
const sections = baseline.sections as unknown as Record<string, Record<string, { controls: { label: string }[] }>>;
const cases = COMPOUND.flatMap((id) => Object.keys(sections[id]!).map((name) => ({ id, name })));

describe('8c-1: the compound slices come from deriveControls and the table', () => {
  it('every editor section has a spec entry', () => {
    expect([...SIMPLE, ...COMPOUND].filter((id) => !sliceSpecs()[id])).toEqual([]);
  });

  it.each(cases)('$id, $name: the same controls, text and patches as the baseline', { timeout: LONG }, async ({ id, name }) => {
    const slice = groupedOf(id);
    const state = { ...slice.defaultState, ...casesOf(id).find(([n]) => n === name)![1] };
    const harness: Harness = { state: {}, log: [] };
    const control = editorControl(id);
    // the state is held fixed, as in the baseline: each patch is relative to it
    const Host = () => createElement(Fragment, null, control(state, (patch) => void harness.log.push({ id, patch })));
    const view = render(createElement(Host));
    expect(await shoot(view.container, harness)).toEqual(sections[id]![name]);
  });

  /** `<label>`, then `=on/off` for a toggle or `(disabled)` for a disabled slider. */
  const shown = () =>
    Array.from(document.querySelectorAll<HTMLElement>('[role="combobox"], [role="switch"], [role="checkbox"], input[type="range"]')).map((el) => {
      const role = el.getAttribute('role');
      const label = labelOf(el).replace(/^✓\s*/, '');
      if (role === 'switch' || role === 'checkbox') return `${label}=${el.getAttribute('aria-checked') === 'true' ? 'on' : 'off'}`;
      return (el as HTMLInputElement).disabled && el.tagName === 'INPUT' ? `${label} (disabled)` : label;
    });

  type Value = Record<string, any>;
  const WIDTHS = ['hairline', 'xs', 'sm', 'md', 'lg', 'xl'];
  const EDGES = [{ line: 'none' }, ...WIDTHS.map((width) => ({ line: 'solid', width }))];
  const RADII = ['none', 'xs', 'sm', 'md', 'lg', 'xl'];
  const CORNERS: Value[] = [{ kind: 'round' }, ...RADII.map((radius) => ({ kind: 'rounded', radius }))];
  const corner = (label: string) => (v: Value) => [`Round=${v.kind === 'round' ? 'on' : 'off'}`, label];
  const edgeRows = (label: string, edge: Value) => [label, ...(edge.line === 'solid' ? [`${label} Width`] : [])];
  const INSETS = ['top', 'right', 'bottom', 'left'].map((edge) => `Viewport ${edge} inset`);

  /** Per compound slice, per group: the group's values, and the whole section's controls at each. */
  const VISIBILITY: { id: string; group: string; values: Value[]; expected: (v: Value) => string[] }[] = [
    {
      id: 'accordion',
      group: 'frame',
      values: [{ variant: 'ghost' }, ...['bordered', 'cards'].flatMap((variant) => EDGES.map((edge) => ({ variant, edge })))],
      expected: (v) => [
        'Accordion Header Padding',
        'Inter-Header Item Gap Margin',
        ...(v.variant === 'ghost' ? [] : edgeRows('Accordion Item Border', v.edge)),
        'Panel Transition & Animation Preset',
      ],
    },
    {
      id: 'animation',
      group: 'motion',
      values: ['smooth', 'spring', 'snappy', 'subtle', 'none'].flatMap((preset) =>
        [false, true].map((crossFade) => ({ preset, speed: 1, enableHoverEffects: true, reducedMotion: 'auto', crossFade })),
      ),
      expected: () => ['Transition Physics Preset', 'Motion Duration Factor', 'Theme Change Cross-Fade'],
    },
    { id: 'avatar', group: 'corner', values: CORNERS, expected: corner('Avatar Radius') },
    { id: 'progress', group: 'corner', values: CORNERS, expected: corner('Progress Bar Track Radius') },
    {
      id: 'drawer',
      group: 'size',
      values: [{ fill: true }, ...['xs', 'sm', 'md', 'lg', 'xl'].map((extent) => ({ fill: false, extent }))],
      expected: (v) => [
        ...(v.fill ? ['Fill the screen=on'] : ['Drawer Panel Extent', 'Fill the screen=off']),
        'Drawer Header Margin',
        'Floating card header=off',
        'Backdrop Glassmorphism Blur',
      ],
    },
    {
      id: 'drawer',
      group: 'header',
      values: [...['none', 'xs', 'sm', 'md', 'lg', 'xl'].map((margin) => ({ detached: false, margin })), ...['xs', 'sm', 'md', 'lg', 'xl'].map((margin) => ({ detached: true, margin }))],
      expected: (v) => ['Drawer Panel Extent', 'Fill the screen=off', 'Drawer Header Margin', `Floating card header=${v.detached ? 'on' : 'off'}`, 'Backdrop Glassmorphism Blur'],
    },
    {
      id: 'livingColor',
      group: 'loop',
      values: [{ enabled: 'off' }, ...[2, 6, 20].map((duration) => ({ enabled: 'on', duration }))],
      expected: (v) => ['Living Color', v.enabled === 'on' ? 'Breathe Duration' : 'Breathe Duration (disabled)'],
    },
    {
      id: 'slider',
      group: 'thumb',
      values: ['round', 'cap'].flatMap((shape) => ['sm', 'md', 'lg'].map((size) => ({ shape, size }))),
      expected: () => ['Slider Track Height', 'Slider Thumb Size', 'Slider Thumb Shape', 'Slider Detents'],
    },
    {
      id: 'tab',
      group: 'active',
      values: ['primary', 'secondary', 'success', 'info'].flatMap((subtheme) => [
        ...['pills', 'underline', 'segment'].map((variant) => ({ variant, subtheme })),
        ...EDGES.map((edge) => ({ variant: 'cards', subtheme, edge })),
      ]),
      expected: (v) => [
        'Tab Group Variant',
        'Tab Density & Size',
        ...(v.variant === 'cards' ? edgeRows('Cards Tab Active Border', v.edge) : []),
        'Tab Panel Switch Animation',
      ],
    },
    {
      id: 'typography',
      group: 'fontFamily',
      values: ['system', 'serif', 'monospace'].map((family) => ({ family })),
      expected: () => ['Font Family', 'Monospace Font', 'Master Font Size', 'Line Height'],
    },
    {
      id: 'viewport',
      group: 'inset',
      values: [{ mode: 'none' }, ...['auto', 'manual'].map((mode) => ({ mode, top: 1, right: 0, bottom: 0.5, left: 6 }))],
      expected: (v) => ['Viewport Insets', ...(v.mode === 'none' ? [] : INSETS)],
    },
    {
      id: 'vumeter',
      group: 'thickness',
      values: [1, 1.75, 3].map((value) => ({ value })),
      expected: () => ['Meter Thickness'],
    },
  ];

  it('the visibility table covers every compound slice', () => {
    expect([...new Set(VISIBILITY.map((v) => v.id))].sort()).toEqual([...COMPOUND].sort());
  });

  it.each(VISIBILITY)('$id, $group:what shows depends on the value, and nothing else is drawn', { timeout: LONG }, ({ id, group, values, expected }) => {
    const slice = groupedOf(id);
    const control = editorControl(id);
    for (const value of values) {
      expect(slice.groups[group].normalize(value), 'the value is normal').toEqual(value);
      const Host = () => createElement(Fragment, null, control({ ...slice.defaultState, [group]: value }, () => {}));
      render(createElement(Host));
      expect(shown(), JSON.stringify(value)).toEqual(expected(value));
      cleanup();
    }
  });
});

const ROOT = path.resolve(__dirname, '../..');
const sources = import.meta.glob(['../**/*.{ts,tsx}', '!../__tests__/**'], { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const editorDir = '../components/ThemeEditor/';
const uncomment = (text: string) => text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const quoted = (text: string, word: string) => ['"', "'", '`'].some((q) => uncomment(text).includes(`${q}${word}${q}`));

describe('8c-2: sliceEditorControls is deleted', () => {
  /** Tracked files outside the tests that hold `word`. */
  const naming = (word: string): string[] => {
    try {
      const out = execFileSync('git', ['grep', '-l', word, '--', '.', ':(exclude)src/__tests__', ':(exclude)cli/test', ':(exclude)mcp/test', ':(exclude)e2e'], {
        cwd: ROOT,
        encoding: 'utf8',
      });
      return out.split('\n').filter(Boolean);
    } catch (error) {
      if ((error as { status?: number }).status === 1) return [];
      throw error;
    }
  };

  it('no file', () => {
    expect(existsSync(path.join(ROOT, 'src/components/ThemeEditor/sliceEditorControls.tsx'))).toBe(false);
  });

  it('nothing tracked outside the tests names it', () => {
    expect(naming('deriveControls').length, 'the scan finds what is there').toBeGreaterThan(0);
    expect(naming('sliceEditorControls')).toEqual([]);
  });

  it('no label of a compound slice is spelled outside the table', () => {
    const labels = [...new Set(COMPOUND.flatMap((id) => Object.values(sections[id]!).flatMap((s) => s.controls.map((c) => c.label.replace(/^✓\s*/, '')))))];
    expect(labels.length).toBeGreaterThan(20);
    const found = Object.entries(sources)
      .filter(([file]) => file.startsWith(editorDir) && !/\/sliceSpecs\.tsx?$/.test(file))
      .flatMap(([file, text]) => labels.filter((label) => quoted(text, label)).map((label) => `${file}: ${label}`));
    expect(found).toEqual([]);
  });

  it('the emitter names no slice', () => {
    const emitter = sources[`${editorDir}deriveControls.tsx`];
    expect(emitter, 'deriveControls.tsx').toBeDefined();
    expect([...SIMPLE, ...COMPOUND].filter((id) => quoted(emitter!, id))).toEqual([]);
  });
});

const sliceOf = (groups: Record<string, unknown>): any => defineGroupedSlice({ id: 'synthetic-8c', name: 'Synthetic', category: 'Containers', groups: groups as never });

describe('8c-3: an option emits its value, whatever its label', () => {
  const words = fc.uniqueArray(fc.stringMatching(/^[a-z]{2,6}$/), { minLength: 2, maxLength: 4 }) as fc.Arbitrary<[string, ...string[]]>;
  /** Each value labelled with the next one's name, so a label is always some other option's value. */
  const rotated = (values: readonly string[]) => Object.fromEntries(values.map((v, i) => [v, values[(i + 1) % values.length]!]));
  const starred = (values: readonly string[]) => Object.fromEntries(values.map((v) => [v, `The ${v}!`]));

  async function each(slice: any, values: readonly string[], options: Record<string, string>, value: (v: string) => unknown) {
    for (const v of values) {
      const other = values.find((o) => o !== v)!;
      const run = mountControl(slice, deriveControls(slice, { g: { label: 'Pick', options } }), { g: value(other) });
      expect(await optionsOf(selects()[0]!)).toEqual(values.map((o) => options[o]));
      await choose(selects()[0]!, options[v]!);
      expect(run.log).toEqual([slice.compile([slice.moves.set('g', value(v))])]);
      cleanup();
    }
  }

  it('labels that differ from values: choice', { timeout: LONG }, async () => {
    await fc.assert(
      fc.asyncProperty(words, fc.boolean(), fc.boolean(), async (values, leaf, swap) => {
        const inner = choiceGroup({ field: 'tone', vars: { '--ai-x': 'other' }, options: values, defaultOption: values[0], emit: (o) => ({ '--ai-x': css.other(o) }) });
        const slice = sliceOf({ g: leaf ? leafGroup(inner, 'tone') : inner });
        await each(slice, values, swap ? rotated(values) : starred(values), (v) => (leaf ? v : { tone: v }));
      }),
      { numRuns: 6, seed: 8 },
    );
  });

  it('labels that differ from values: step and tier', { timeout: LONG }, async () => {
    const step = sliceOf({ g: spacingGroup({ sites: { '--ai-x': [1] }, none: true, ladder: 'size3', defaultStep: 'md' }) });
    const steps = ['none', 'sm', 'md', 'lg'];
    await each(step, steps, rotated(steps), (v) => ({ step: v }));
    const tier = sliceOf({ g: tierGroup({ vars: { '--ai-x': 'length' }, emit: (m) => ({ '--ai-x': css.length(m) }) }) });
    const modes = ['none', 'xs', 'sm', 'md', 'lg', 'xl'];
    await each(tier, modes, starred(modes), (v) => ({ base: v }));
  });

  it('labels that differ from values: a sum keeps its boolean tag', { timeout: LONG }, async () => {
    const step = spacingGroup({ sites: { '--ai-x': [1] }, none: false, ladder: 'size3', defaultStep: 'md' });
    const slice = sliceOf({
      g: sumGroup({
        tag: 'on',
        defaultTag: true,
        cases: [
          { tag: true, fields: { size: leafGroup(step, 'step') } },
          { tag: false, fields: { other: leafGroup(step, 'step') } },
        ],
      }),
    });
    const run = mountControl(slice, deriveControls(slice, { g: { label: 'Pick', options: { true: 'false', false: 'true' } } }));
    await choose(selects()[0]!, 'true');
    expect(run.log).toEqual([slice.compile([slice.moves.set('g', { on: false, other: 'md' })])]);
  });
});

describe('8c-4: a derived slider honours the spec tooltip', () => {
  /** The description of the slider: `aria-describedby` on the input or on a wrapper around it. */
  const described = (root: HTMLElement) => {
    const ids: string[] = [];
    for (let el: Element | null = screen.getByRole('slider', { name: 'Amount' }); el && el !== root; el = el.parentElement) {
      ids.push(...(el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean));
    }
    return ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
  };
  const number = (leaf: boolean) => {
    const inner = numberGroup({ var: '--ai-x', kind: 'length', min: 0, max: 10, default: 5, render: (n) => css.length(`${n}px`) });
    return sliceOf({ g: leaf ? leafGroup(inner, 'value') : inner });
  };

  it('the spec tooltip describes the slider', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[A-Z][a-z]{3,12}( [a-z]{2,8}){0,3}$/), fc.boolean(), (tooltip, leaf) => {
        cleanup(); // a failed run does not reach a trailing cleanup, and shrinking mounts again
        const slice = number(leaf);
        const { container } = mountControl(slice, deriveControls(slice, { g: { label: 'Amount', tooltip } }));
        expect(described(container)).toBe(tooltip);
      }),
      { numRuns: 10, seed: 8 },
    );
  });

  it('no tooltip, no description', () => {
    const slice = number(false);
    const { container } = mountControl(slice, deriveControls(slice, { g: { label: 'Amount' } }));
    expect(described(container)).toBe('');
    expect(screen.queryByRole('img', { name: 'About Amount' })).toBeNull();
  });
});
