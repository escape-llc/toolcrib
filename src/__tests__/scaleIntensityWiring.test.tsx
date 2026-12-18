/**
 * Issue #1212 (phase 2C) wiring: Theme Editor controls, ThemeProvider, SSR, CSP and
 * a component reading an override.
 * Oracle: the issue's rulings 3, 4, 5 (LAWS.md T33) and the field table
 * (testUtils/intensityFields.ts). API choices made here, because the ruling names no
 * element: each field keeps the control it has today (a labelled Select, found by
 * role `combobox`, identified by which state key its selection changes); an option's
 * label is its step name ("labels are step names", ruling 4), `none` included; the
 * state key names are the ones the slices have today (`shadowDepth`, `tooltipShadow`,
 * `backdropBlur`, `nestedRecede`, `edgeFade`, `hoverEmphasis`, `overlayDarkness`).
 */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, renderHook, screen, fireEvent, within, act } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { ThemeProvider, useTheme, TOOLCRIB_SCALE_STYLE_ID } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { rootVar } from './testUtils/documentStyles';
import { rootSheetDeclarationLines } from './testUtils/rootSheet';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { SLICE_EDITOR_CONTROLS } from '../components/ThemeEditor/sliceEditorControls';
import { landEditorChange } from './testUtils/landEditorChange';
import { ScrollArea } from '../components/ScrollArea/ScrollArea';
import { settleOverlay } from './testUtils/overlay';
import { FIELDS, SLICE_IDS, validValues, sliceOf, varsFor, parseVar, REM_LITERAL, patchWith, fieldPath } from './testUtils/intensityFields';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

/** Words only the removed vocabularies used; none of them may label a ladder option. */
const LEGACY_WORDS = /subtle|elevated|heavy|strong|bold|\blight\b|\bnormal\b|\bdark\b|compact|spacious|\bthin\b|\bthick\b|\blarge\b|\bsmall\b|\bmedium\b|rem\b/i;

function parseRootVars(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) out[m[1]] = m[2].trim();
  return out;
}

afterEach(() => {
  document.documentElement.removeAttribute('style');
});

type Rec = Record<string, unknown>;
interface Call { prev: Rec; next: Rec }

function Host({ id, log }: { id: string; log: Call[] }): ReactNode {
  const [s, setS] = useState<Rec>(sliceOf(id).defaultState as Rec);
  return <>{SLICE_EDITOR_CONTROLS[id](s, (change: Rec) => { const n = landEditorChange(id, s, change); log.push({ prev: s, next: n }); setS(n); })}</>;
}

const isRec = (x: unknown): x is Rec => typeof x === 'object' && x !== null && !Array.isArray(x);
const leafAt = (o: unknown, path: string): unknown => path.split('.').reduce<unknown>((v, k) => (isRec(v) ? v[k] : undefined), o);
/** Dotted paths of every leaf that differs between two states, descending into records (a grouped slice nests its fields, #1307). */
function changedLeaves(a: unknown, b: unknown, prefix = ''): string[] {
  if (isRec(a) && isRec(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => changedLeaves(a[k], b[k], prefix ? `${prefix}.${k}` : k));
  }
  return a === b ? [] : [prefix];
}

/** Opens every Select of a slice's editor control and records what each one offers and writes. */
function probe(id: string) {
  const log: Call[] = [];
  render(<Host id={id} log={log} />);
  const count = screen.getAllByRole('combobox').length;
  const result: Array<{ key: string | null; labels: string[]; values: Set<unknown> }> = [];
  for (let i = 0; i < count; i++) {
    const start = log.length;
    let labels: string[] = [];
    for (let j = 0; ; j++) {
      const combo = screen.getAllByRole('combobox')[i];
      if (!screen.queryByRole('listbox')) fireEvent.click(combo);
      const opts = within(screen.getByRole('listbox')).getAllByRole('option');
      if (j === 0) labels = opts.map((o) => (o.textContent ?? '').replace(/✓\s*$/, '').trim()); // the selected-item glyph is not part of the label
      if (j >= opts.length) {
        fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
        break;
      }
      fireEvent.click(opts[j]);
    }
    const calls = log.slice(start);
    const keys = new Set<string>();
    for (const c of calls) for (const k of changedLeaves(c.prev, c.next)) keys.add(k);
    const key = keys.size === 1 ? [...keys][0] : null;
    const values = new Set<unknown>();
    if (key) for (const c of calls) { values.add(leafAt(c.next, key)); values.add(leafAt(c.prev, key)); }
    result.push({ key, labels, values });
  }
  return { result, log };
}

describe("ruling 4: each field's Theme Editor control offers exactly its ladder", () => {
  for (const id of SLICE_IDS) {
    it(`${id}: one Select per ladder field, with exactly the ladder (plus none where opted in), labelled by step name`, () => {
      const { result } = probe(id);
      for (const f of FIELDS.filter((x) => x.slice === id)) {
        const hits = result.filter((r) => r.key === fieldPath(f));
        expect(hits, `${id}.${f.key} has exactly one control`).toHaveLength(1);
        const h = hits[0];
        const want = validValues(f);
        expect(h.labels, `${id}.${f.key} option count`).toHaveLength(want.length);
        expect([...h.values].sort(), `${id}.${f.key} values`).toEqual([...want].sort());
        for (const l of h.labels) {
          expect(l, `${id}.${f.key} label`).not.toMatch(LEGACY_WORDS);
          expect(want, `${id}.${f.key} label '${l}' is a step name`).toContain(l.toLowerCase());
        }
        expect(h.labels.map((l) => l.toLowerCase()), `${id}.${f.key} label order`).toEqual(want);
      }
    });
  }
});

describe('ruling 3 + 4: ThemeProvider paints the slice output and falls back for unknown values', () => {
  it('each field at each valid value paints exactly the slice variables on :root', () => {
    for (const f of FIELDS) {
      for (const v of validValues(f)) {
        const { unmount } = render(
          <ThemeProvider initialSliceStates={{ [f.slice]: patchWith(f, v) } as never}><div>x</div></ThemeProvider>,
        );
        const want = varsFor(f, v);
        for (const name of Object.keys(f.old)) {
          expect(rootVar(name), `${f.slice}.${f.key}=${v} ${name}`).toBe(want[name]);
          expect(rootVar(name), `${f.slice}.${f.key}=${v} ${name} is not a rem literal`).not.toMatch(REM_LITERAL);
        }
        unmount();
        document.documentElement.removeAttribute('style');
      }
    }
  });

  it('legacy stored values paint the default-step variables, without throwing', () => {
    const legacy = Object.fromEntries(SLICE_IDS.map((id) => [id, Object.assign({}, ...FIELDS.filter((f) => f.slice === id).map((f) => patchWith(f, 'subtle')))]));
    expect(() => render(<ThemeProvider initialSliceStates={legacy as never}><div>x</div></ThemeProvider>)).not.toThrow();
    for (const f of FIELDS) {
      const want = varsFor(f, 'md');
      for (const name of Object.keys(f.old)) {
        expect(rootVar(name), `${f.slice}.${f.key} ${name}`).toBe(want[name]);
        expect(rootVar(name), `${f.slice}.${f.key} ${name} is not a rem literal`).not.toMatch(REM_LITERAL);
      }
    }
  });

  it('setSliceState changes the variables at runtime, and a legacy patch falls back to the default', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    const f = FIELDS.find((x) => x.name === 'PopupShadowDepth')!;
    // #1308 step 7 batch 2: Popup is grouped, so a state change is a group patch (`shadow`, a `{ step }`)
    act(() => { result.current.setSliceState('popup', { shadow: setTo({ step: 'lg' }) } as never); });
    expect(rootVar('--ai-popup-shadow')).toBe(varsFor(f, 'lg')['--ai-popup-shadow']);
    act(() => { result.current.setSliceState('popup', { shadow: setTo({ step: 'elevated' }) } as never); });
    expect(rootVar('--ai-popup-shadow')).toBe(varsFor(f, 'md')['--ai-popup-shadow']);
    act(() => { result.current.setSliceState('popup', { shadow: setTo({ step: 'none' }) } as never); });
    expect(rootVar('--ai-popup-shadow')).toBe('none');
  });

  it('the overlay darkness paints an alpha that does not move with --ai-scale', () => {
    const f = FIELDS.find((x) => x.name === 'ModalOverlayDarkness')!;
    render(<ThemeProvider initialSliceStates={{ modal: { overlay: setTo({ step: 'lg' }) } } as never}><div>x</div></ThemeProvider>);
    const v = rootVar('--ai-modal-overlay-bg');
    expect(v).toBe(varsFor(f, 'lg')['--ai-modal-overlay-bg']);
    expect(parseVar(v, 1).alphas).toEqual(parseVar(v, 3).alphas);
    // lg is 1.5x the old default (0.5)
    expect(parseVar(v, 1).alphas[0]).toBeCloseTo(0.75, 9);
  });
});

describe('ruling 3: a component override reaches the element as the slice variables', () => {
  // jsdom has no Element.getAnimations, which Base UI's ScrollAreaViewport
  // calls from a timer once settleOverlay() has let it run. Scoped stub,
  // restored after each test (as Presence.test.tsx does); no errors are swallowed.
  const proto = HTMLElement.prototype as { getAnimations?: () => Animation[] };
  const original = proto.getAnimations;
  beforeEach(() => { proto.getAnimations = () => []; });
  afterEach(() => {
    if (original) proto.getAnimations = original;
    else delete proto.getAnimations;
  });
  const carrier = (container: HTMLElement, name: string) => [...container.querySelectorAll<HTMLElement>('*')].find((e) => e.style.getPropertyValue(name));

  it('<ScrollArea overrides={{ fade }}> carries only the fade variable, evaluated by the scale', async () => {
    const f = FIELDS.find((x) => x.name === 'ScrollAreaEdgeFade')!;
    const { container } = render(<ThemeProvider><ScrollArea overrides={{ fade: setTo({ step: 'lg' }) } as never}><p>x</p></ScrollArea></ThemeProvider>);
    await settleOverlay();
    const el = carrier(container, '--ai-scrollarea-fade-size');
    expect(el, 'an element carrying --ai-scrollarea-fade-size').toBeDefined();
    const v = el!.style.getPropertyValue('--ai-scrollarea-fade-size');
    expect(v).toBe(varsFor(f, 'lg')['--ai-scrollarea-fade-size']);
    expect(el!.style.getPropertyValue('--ai-scrollarea-thumb-size')).toBe('');
    // lg is 1.5x the old default fade (1.5rem)
    expect(parseVar(v, 1).lengths[0]).toBeCloseTo(1.5 * 1.5, 9);
  });

  it("<ScrollArea overrides={{ fade: setTo({ step: 'none' }) }}> is a bare zero", async () => {
    const { container } = render(<ThemeProvider><ScrollArea overrides={{ fade: setTo({ step: 'none' }) } as never}><p>x</p></ScrollArea></ThemeProvider>);
    await settleOverlay();
    expect(carrier(container, '--ai-scrollarea-fade-size')!.style.getPropertyValue('--ai-scrollarea-fade-size')).toBe('0');
  });

  it('a legacy override value falls back to the default step instead of an invalid length', async () => {
    const f = FIELDS.find((x) => x.name === 'ScrollAreaEdgeFade')!;
    const { container } = render(<ThemeProvider><ScrollArea overrides={{ fade: setTo({ step: 'strong' }) } as never}><p>x</p></ScrollArea></ThemeProvider>);
    await settleOverlay();
    expect(carrier(container, '--ai-scrollarea-fade-size')!.style.getPropertyValue('--ai-scrollarea-fade-size')).toBe(varsFor(f, 'md')['--ai-scrollarea-fade-size']);
  });
});

describe('ruling 5: SSR output (LAWS.md T33)', () => {
  it('the default server output carries every field variable at the default step, as an inert declaration', () => {
    const css = computeServerThemeCSS().rootVariablesCSS;
    const vars = parseRootVars(css);
    for (const line of rootSheetDeclarationLines(css)) expect(line).toMatch(/^ {2}--[\w-]+: [^;{}<>]*;$/);
    for (const f of FIELDS) {
      const want = varsFor(f, 'md');
      for (const name of Object.keys(f.old)) {
        expect(vars[name], `${f.slice}.${f.key} ${name}`).toBe(want[name]);
        expect(vars[name], name).not.toMatch(REM_LITERAL);
      }
    }
  });

  it('server and client agree on every field variable at every valid value', () => {
    for (const f of FIELDS) {
      for (const v of validValues(f)) {
        const server = parseRootVars(computeServerThemeCSS({}, { [f.slice]: patchWith(f, v) } as never).rootVariablesCSS);
        const { unmount } = render(<ThemeProvider initialSliceStates={{ [f.slice]: patchWith(f, v) } as never}><div>x</div></ThemeProvider>);
        for (const name of Object.keys(f.old)) {
          expect(rootVar(name), `${f.slice}.${f.key}=${v} ${name}`).toBe(server[name]);
          expect(server[name], `${f.slice}.${f.key}=${v} ${name} server is not a rem literal`).not.toMatch(REM_LITERAL);
        }
        unmount();
        document.documentElement.removeAttribute('style');
      }
    }
  });

  it('legacy stored values produce the same server output as the defaults', () => {
    const legacy = Object.fromEntries(SLICE_IDS.map((id) => [id, Object.assign({}, ...FIELDS.filter((f) => f.slice === id).map((f) => patchWith(f, 'elevated')))]));
    const a = parseRootVars(computeServerThemeCSS({}, legacy as never).rootVariablesCSS);
    const b = parseRootVars(computeServerThemeCSS().rootVariablesCSS);
    for (const f of FIELDS) for (const name of Object.keys(f.old)) expect(a[name], name).toBe(b[name]);
  });

  it('a shadow value never smuggles a declaration or a tag out of the root block', () => {
    const css = computeServerThemeCSS({}, { popup: { shadow: setTo({ step: '0 0 1px red; --zz: 1' }) }, toast: { shadow: setTo({ step: '</style><b>' }) } } as never).rootVariablesCSS;
    expect(css.toLowerCase()).not.toContain('</style');
    expect(css).not.toContain('--zz');
  });
});

describe('ruling 5: CSP, the migration adds no un-nonced style', () => {
  it('rendering with the new values adds no style attribute, and the nonce stays on the scale tag', () => {
    const { container } = render(
      <ThemeProvider
        nonce="n-1212"
        initialSliceStates={{ modal: { backdrop: setTo({ step: 'none' }), overlay: setTo({ step: 'lg' }) }, popup: { shadow: setTo({ step: 'lg' }) }, toast: { shadow: setTo({ step: 'none' }) }, chart: { hover: setTo({ step: 'sm' }) } } as never}
      >
        <div>x</div>
      </ThemeProvider>,
    );
    expect(document.getElementById(TOOLCRIB_SCALE_STYLE_ID)!.nonce).toBe('n-1212');
    expect(container.querySelectorAll('[style]')).toHaveLength(0);
    expect(document.querySelectorAll('style[style]')).toHaveLength(0);
  });

  it('changing slice states at runtime creates no style element and leaves every nonce as it was', () => {
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }) => <ThemeProvider nonce="n-1212">{children}</ThemeProvider>,
    });
    const snap = () => [...document.querySelectorAll<HTMLStyleElement>('style')].map((s) => `${s.id}|${s.nonce}`).sort();
    const before = snap();
    act(() => {
      result.current.setSliceState('popup', { shadow: setTo({ step: 'sm' }) } as never);
      result.current.setSliceState('modal', { backdrop: { step: 'none' } } as never);
      result.current.setSliceState('scrollArea', { fade: setTo({ step: 'lg' }) } as never);
    });
    expect(snap()).toEqual(before);
  });
});
