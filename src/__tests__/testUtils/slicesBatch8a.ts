/// <reference types="vite/client" />
/**
 * Helpers of #1308 step 8, batch 8a (group descriptors and the Theme Editor baseline). See `slicesBatch8a.law.test.tsx`.
 *
 * The descriptor types below are the test author's API choice, declared here (not imported) so the law file compiles
 * before the source has them.
 */
import { createElement } from 'react';
import { render, screen, fireEvent, within, cleanup, act } from '@testing-library/react';
import { ThemeProvider } from '../../theme/themeContext';
import { ThemeEditor } from '../../components/ThemeEditor/ThemeEditor';
import { globalThemeSliceRegistry } from '../../theme/slice';
import { ensureThemeSlicesRegistered } from '../../theme/registerThemeSlices';
import type { Group } from '../../theme/groupedSlice';
import { settleOverlay } from './overlay';
import {
  BATCH1_DOMAINS,
  BATCH2_DOMAINS,
  BATCH3_DOMAINS,
  BATCH4_DOMAINS,
  BATCH5_DOMAINS,
  BATCH6_DOMAINS,
  BATCH7_DOMAINS,
  BATCH8_DOMAINS,
  BATCH9A_DOMAINS,
  CONTAINER_DOMAINS,
} from './groupedSliceArbs';

// ---- descriptors ----------------------------------------------------------------------------------------------------

export const VAR_KINDS = ['length', 'color', 'border', 'shadow', 'alpha', 'ratio', 'time', 'easing', 'other'] as const;

export type Control =
  | { readonly type: 'choice'; readonly field: string | null; readonly options: readonly string[] }
  | { readonly type: 'step'; readonly field: string | null; readonly values: readonly string[] }
  | { readonly type: 'number'; readonly field: string | null; readonly min: number; readonly max: number }
  | { readonly type: 'edge'; readonly widths: readonly string[] }
  | { readonly type: 'sum'; readonly tag: string; readonly cases: readonly { readonly tag: string | boolean; readonly fields: Readonly<Record<string, Control>> }[] }
  | { readonly type: 'tier'; readonly values: readonly string[] }
  | { readonly type: 'unit' }
  | { readonly type: 'custom' };

export type DescribedGroup = Group<any, string, boolean, any> & {
  readonly kinds?: Readonly<Record<string, string>>;
  readonly control?: Control;
  readonly cases?: readonly { readonly tag: string | boolean; readonly fields: Record<string, DescribedGroup> }[];
};

export function controlOf(group: DescribedGroup, where: string): Control {
  if (!group.control) throw new Error(`${where}: the group has no \`control\` descriptor`);
  return group.control;
}
export function kindsOf(group: DescribedGroup, where: string): Readonly<Record<string, string>> {
  if (!group.kinds) throw new Error(`${where}: the group has no \`kinds\` descriptor`);
  return group.kinds;
}

// ---- every group of every built-in slice ----------------------------------------------------------------------------

const MODULES = import.meta.glob(['../../theme/*.{ts,tsx}', '../../components/**/*Slice.tsx'], { eager: true }) as Record<string, Record<string, unknown>>;

export interface BuiltIn {
  id: string;
  group: string;
  def: DescribedGroup;
}

/** Every group of every registered built-in slice, found by the `<name>Grouped` exports and checked against the registry. */
export function builtInGroups(): BuiltIn[] {
  ensureThemeSlicesRegistered();
  const found = new Map<string, Record<string, DescribedGroup>>();
  for (const mod of Object.values(MODULES)) {
    for (const [name, value] of Object.entries(mod)) {
      if (!name.endsWith('Grouped')) continue;
      const slice = value as { id?: string; groups?: Record<string, DescribedGroup> };
      if (slice?.id && slice.groups) found.set(slice.id, slice.groups);
    }
  }
  const registered = globalThemeSliceRegistry.getAll().map((s) => s.id).sort();
  if (registered.length === 0 || JSON.stringify([...found.keys()].sort()) !== JSON.stringify(registered)) {
    throw new Error(`grouped exports (${[...found.keys()].sort().join()}) do not match the registry (${registered.join()})`);
  }
  return registered.flatMap((id) => Object.entries(found.get(id)!).map(([group, def]) => ({ id, group, def })));
}

// ---- valid values, written down by earlier batches ------------------------------------------------------------------

const SIZE5 = ['xs', 'sm', 'md', 'lg', 'xl'];
const EDGES = [{ line: 'none' }, ...[...SIZE5, 'hairline'].map((width) => ({ line: 'solid', width }))];
const steps = (ladder: readonly string[]) => ladder.map((step) => ({ step }));

/**
 * Every valid value of the finite groups. The batch tables are the earlier laws' own; card, table, modal and drawer
 * restate the arbitraries of `groupedSliceArbs.ts` (finite there) as lists. The custom groups and the four tier groups
 * are not here.
 */
export const DOMAINS: Record<string, Record<string, readonly unknown[]>> = {
  ...CONTAINER_DOMAINS,
  ...BATCH1_DOMAINS,
  ...BATCH2_DOMAINS,
  ...BATCH3_DOMAINS,
  ...BATCH4_DOMAINS,
  ...BATCH5_DOMAINS,
  ...BATCH6_DOMAINS,
  ...BATCH7_DOMAINS,
  ...BATCH8_DOMAINS,
  ...BATCH9A_DOMAINS,
  card: { spacing: steps(['none', ...SIZE5]), headerPaint: [{ paint: 'none' }, { paint: 'tone' }], headerEdge: EDGES },
  table: { density: steps(SIZE5), rowLines: EDGES, columnLines: EDGES },
  modal: { backdrop: steps(['none', 'sm', 'md', 'lg']), overlay: steps(['sm', 'md', 'lg']), recede: steps(['none', 'sm', 'md', 'lg']) },
  drawer: {
    backdrop: steps(['none', 'sm', 'md', 'lg']),
    header: [...['none', ...SIZE5].map((margin) => ({ detached: false, margin })), ...SIZE5.map((margin) => ({ detached: true, margin }))],
  },
};

/** Order-independent text of a value. */
export const canon = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));

const wrap = (field: string | null, v: unknown) => (field === null ? v : { [field]: v });

/** The values a control can produce, from the descriptor alone. A number is sampled at its bounds and middle. */
export function valuesOf(control: Control): unknown[] {
  switch (control.type) {
    case 'choice':
      return control.options.map((o) => wrap(control.field, o));
    case 'step':
      return control.values.map((o) => wrap(control.field, o));
    case 'number':
      return [control.min, (control.min + control.max) / 2, control.max].map((n) => wrap(control.field, n));
    case 'edge':
      return [{ line: 'none' }, ...control.widths.map((width) => ({ line: 'solid', width }))];
    case 'tier':
      return control.values.map((base) => ({ base }));
    case 'unit':
      return [{}];
    case 'sum':
      return control.cases.flatMap((c) =>
        Object.entries(c.fields)
          .filter(([, f]) => f.type !== 'unit')
          .reduce<Record<string, unknown>[]>((acc, [name, f]) => acc.flatMap((v) => valuesOf(f).map((x) => ({ ...v, [name]: x }))), [{ [control.tag]: c.tag }]),
      );
    case 'custom':
      throw new Error('a custom control has no derivable values');
  }
}

export const hasNumber = (c: Control): boolean => c.type === 'number' || (c.type === 'sum' && c.cases.some((k) => Object.values(k.fields).some(hasNumber)));

// ---- the Theme Editor baseline --------------------------------------------------------------------------------------

export interface Harness {
  /** Slice states the editor reads instead of the live ones. */
  state: Record<string, unknown>;
  /** Every `setSliceState` call the editor made. */
  log: { id: string; patch: unknown }[];
}

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

const CATEGORIES = ['📐 Layout Primitives', '📦 Containers', '🪟 Overlays', '📊 Data Display', '🎛️ Form Controls'];
const GLOBAL = '🌐 Global Theme & Color System';
/** The two slices whose controls sit in the Global group, under their hand-written titles. */
const GLOBAL_SECTIONS: Record<string, string> = {
  typography: '🔤 Typography (Font Family, Size & Line Height)',
  animation: '✨ Motion, Transitions & Physics',
};

const edgeNone = { line: 'none' };
const solid = { line: 'solid', width: 'md' };
/**
 * The states rendered beside each slice's default: the conditional branches of the editor (audit section 3). Keys are
 * group values merged over the default state.
 */
export const STATE_CASES: Record<string, Record<string, Record<string, unknown>>> = {
  accordion: {
    ghost: { frame: { variant: 'ghost' } },
    borderedSolid: { frame: { variant: 'bordered', edge: solid } },
    cardsNoLine: { frame: { variant: 'cards', edge: edgeNone } },
  },
  avatar: { radiusLg: { corner: { kind: 'rounded', radius: 'lg' } }, radiusNone: { corner: { kind: 'rounded', radius: 'none' } } },
  progress: { radiusLg: { corner: { kind: 'rounded', radius: 'lg' } } },
  card: { noLine: { headerEdge: edgeNone }, solidMd: { headerEdge: solid, headerPaint: { paint: 'tone' } } },
  table: { rowsNone: { rowLines: edgeNone, columnLines: solid } },
  drawer: {
    fill: { size: { fill: true } },
    extentXl: { size: { fill: false, extent: 'xl' } },
    detached: { header: { detached: true, margin: 'lg' } },
    flushSm: { header: { detached: false, margin: 'sm' } },
  },
  tab: {
    cards: { active: { variant: 'cards', subtheme: 'success', edge: solid } },
    cardsNoLine: { active: { variant: 'cards', subtheme: 'info', edge: edgeNone } },
    underline: { active: { variant: 'underline', subtheme: 'secondary' } },
  },
  slider: { cap: { thumb: { shape: 'cap', size: 'lg' } } },
  animation: { tuned: { motion: { preset: 'spring', speed: 1.5, enableHoverEffects: false, reducedMotion: 'always', crossFade: true } } },
  livingColor: { off: { loop: { enabled: 'off' } }, long: { loop: { enabled: 'on', duration: 12 } } },
  viewport: {
    none: { inset: { mode: 'none' } },
    manual: { inset: { mode: 'manual', top: 2.5, right: 0.25, bottom: 1, left: 0 } },
    auto: { inset: { mode: 'auto', top: 1, right: 0, bottom: 0.5, left: 6 } },
  },
  typography: { tuned: { masterFontSize: { value: 18 }, baseLineHeight: { value: 1.8 } } },
  vumeter: { thick: { thickness: { value: 2 } } },
};

export interface ControlShot {
  type: 'select' | 'switch' | 'checkbox' | 'slider';
  label: string;
  /** The help text of a select. */
  help?: string;
  checked?: string;
  disabled?: boolean;
  options?: string[];
  slider?: Record<string, string | null>;
  /** Per interaction, the `setSliceState` calls it made. */
  emits: Record<string, unknown[]>;
}
export interface SectionShot {
  /** All visible and screen-reader text of the section, in document order. */
  text: string;
  controls: ControlShot[];
}

const clean = (s: string | null | undefined) => (s ?? '').replace(/✓\s*$/, '').replace(/\s+/g, ' ').trim();
const byIds = (ids: string | null) => (ids ? clean(ids.split(' ').map((i) => document.getElementById(i)?.textContent ?? '').join(' ')) : '');
export const labelOf = (el: Element): string =>
  el.getAttribute('aria-label') ||
  byIds(el.getAttribute('aria-labelledby')) ||
  (el.id ? clean(document.querySelector(`label[for="${el.id}"]`)?.textContent) : '') ||
  clean(el.closest('label')?.textContent);

/** A trigger's title without the accordion's own chevron. */
const titleOf = (button: Element) => clean(button.textContent).replace(/[▼▲]$/, '').trim();

function trigger(title: string, scope: HTMLElement = document.body): HTMLElement {
  const button = within(scope).getByText(title).closest('button');
  if (!button) throw new Error(`no accordion trigger titled ${title}`);
  return button;
}
function openSection(title: string, scope?: HTMLElement): HTMLElement {
  const button = trigger(title, scope);
  if (button.getAttribute('aria-expanded') !== 'true') act(() => void fireEvent.click(button));
  const panel = document.getElementById(button.getAttribute('aria-controls') ?? '');
  if (!panel) throw new Error(`the section ${title} did not open`);
  return panel;
}

/** Every control under `panel`: what it shows and, per interaction, what the harness logged. */
export async function shoot(panel: HTMLElement, harness: Harness): Promise<SectionShot> {
  const text = clean(panel.textContent);
  const found = Array.from(panel.querySelectorAll<HTMLElement>('[role="combobox"], [role="switch"], [role="checkbox"], input[type="range"]'));
  const controls: ControlShot[] = [];
  const taken = async (interaction: () => void) => {
    harness.log.length = 0;
    act(interaction);
    await settleOverlay();
    return harness.log.map((e) => JSON.parse(JSON.stringify(e)) as unknown);
  };
  for (const el of found) {
    const role = el.getAttribute('role');
    if (role === 'combobox') {
      const help = byIds(el.getAttribute('aria-describedby'));
      const shot: ControlShot = { type: 'select', label: labelOf(el), ...(help ? { help } : {}), options: [], emits: {} };
      const disabled = el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('data-disabled');
      if (disabled) shot.disabled = true;
      else {
        const open = async () => {
          act(() => void fireEvent.click(el));
          await settleOverlay();
          return within(screen.getByRole('listbox')).getAllByRole('option');
        };
        shot.options = (await open()).map((o) => clean(o.textContent));
        for (let i = 0; i < shot.options.length; i++) {
          const options = screen.queryByRole('listbox') ? within(screen.getByRole('listbox')).getAllByRole('option') : await open();
          shot.emits[shot.options[i]] = await taken(() => void fireEvent.click(options[i]));
        }
      }
      controls.push(shot);
    } else if (role === 'switch' || role === 'checkbox') {
      const shot: ControlShot = { type: role, label: labelOf(el), checked: el.getAttribute('aria-checked') ?? '', emits: {} };
      shot.emits.click = await taken(() => void fireEvent.click(el));
      controls.push(shot);
    } else {
      const input = el as HTMLInputElement;
      const disabled = input.disabled;
      const shot: ControlShot = {
        type: 'slider',
        label: labelOf(input) || byIds(input.closest('[role="group"]')?.getAttribute('aria-labelledby') ?? null),
        ...(disabled ? { disabled } : {}),
        slider: { min: input.getAttribute('min'), max: input.getAttribute('max'), step: input.getAttribute('step'), value: input.value, valueText: input.getAttribute('aria-valuetext') },
        emits: {},
      };
      if (!disabled) {
        for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) {
          shot.emits[key] = await taken(() => {
            input.focus();
            fireEvent.keyDown(input, { key });
            fireEvent.keyUp(input, { key });
          });
        }
      }
      controls.push(shot);
    }
  }
  return { text, controls };
}

function mount() {
  return render(createElement(ThemeProvider, null, createElement(ThemeEditor, { themeManagement: false })));
}

/** The section titles of the editor, in order, per category. */
export function captureOutline(): Record<string, string[]> {
  mount();
  const out: Record<string, string[]> = {};
  for (const category of CATEGORIES) {
    const panel = openSection(category);
    out[category] = Array.from(panel.querySelectorAll('button[aria-expanded]')).map(titleOf);
  }
  const global = openSection(GLOBAL);
  out[GLOBAL] = Array.from(global.querySelectorAll('button[aria-expanded]')).map(titleOf);
  cleanup();
  return out;
}

/** The ids of the slices with a section: the outline's titles matched to the registry, plus typography and animation. */
export function sectionIds(outline: Record<string, string[]>): string[] {
  ensureThemeSlicesRegistered();
  const titles = CATEGORIES.flatMap((c) => outline[c]);
  const ids = titles.map((t) => {
    const slice = globalThemeSliceRegistry.getAll().find((s) => clean(s.name) === t);
    if (!slice) throw new Error(`no slice is named ${t}`);
    return slice.id;
  });
  if (ids.length === 0) throw new Error('the editor shows no slice section');
  return [...ids, ...Object.keys(GLOBAL_SECTIONS)];
}

export const casesOf = (id: string): [string, Record<string, unknown>][] => [['default', {}], ...Object.entries(STATE_CASES[id] ?? {})];

export async function captureCase(harness: Harness, id: string, overrides: Record<string, unknown>): Promise<SectionShot> {
  ensureThemeSlicesRegistered();
  const slice = globalThemeSliceRegistry.get(id)!;
  harness.state = { [id]: { ...(slice.defaultState as Record<string, unknown>), ...overrides } };
  harness.log.length = 0;
  mount();
  let panel: HTMLElement;
  if (GLOBAL_SECTIONS[id]) panel = openSection(GLOBAL_SECTIONS[id]);
  else {
    const category = CATEGORIES.find((c) => c.endsWith(slice.category))!;
    panel = openSection(clean(slice.name), openSection(category));
  }
  await settleOverlay();
  const shot = await shoot(panel, harness);
  cleanup();
  harness.state = {};
  return shot;
}
