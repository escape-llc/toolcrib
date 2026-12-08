/**
 * Issue #1210 (phase 2B) wiring: Theme Editor controls, ThemeProvider, SSR, CSP and
 * components reading an override.
 * Oracle: the issue's rulings 2, 5, 6 (LAWS.md T33) and the field table
 * (testUtils/controlFields.ts). API choices made here, because the ruling names no
 * element: each field keeps the control it has today (a labelled Select, found by
 * role `combobox`, identified by which state key its selection changes); an option's
 * label is its step name ("labels are step names", ruling 5), `none` included; the
 * state key names are the ones the slices have today (`arrowSize`, `dotSize`,
 * `slideGap`, `cellSize`, `thumbSize`, `trackHeight`, `size`, `iconSize`,
 * `navButtonSize`, `scale`, `borderWidth`, `thickness`, `thumbWidth`, `overlap`).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, renderHook, screen, fireEvent, within, act } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { ThemeProvider, useTheme, TOOLCRIB_RESPONSIVE_STYLE_ID, TOOLCRIB_SCALE_STYLE_ID } from '../theme/themeContext';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { SLICE_EDITOR_CONTROLS } from '../components/ThemeEditor/sliceEditorControls';
import { Separator } from '../components/Separator/Separator';
import { Rating } from '../components/Rating/Rating';
import { FIELDS, SLICE_IDS, validValues, sliceOf, varsFor, evalVar, REM_LITERAL } from './testUtils/controlFields';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

const rootVar = (n: string) => document.documentElement.style.getPropertyValue(n);
/** Words only the removed vocabularies used; none of them may label a ladder option. */
const LEGACY_WORDS = /compact|spacious|detached|\bnormal\b|\bthin\b|\bthick\b|\blarge\b|\bsmall\b|\bmedium\b|rem\b/i;
const PLAIN = FIELDS.filter((f) => !f.base);

function parseRootVars(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) out[m[1]] = m[2].trim();
  return out;
}

afterEach(() => {
  document.documentElement.removeAttribute('style');
  document.getElementById(TOOLCRIB_SCALE_STYLE_ID)?.remove();
  document.getElementById(TOOLCRIB_RESPONSIVE_STYLE_ID)?.remove();
});

type Rec = Record<string, unknown>;
interface Call { prev: Rec; next: Rec }

function Host({ id, log }: { id: string; log: Call[] }): ReactNode {
  const [s, setS] = useState<Rec>(sliceOf(id).defaultState as Rec);
  return <>{SLICE_EDITOR_CONTROLS[id](s, (n: Rec) => { log.push({ prev: s, next: n }); setS(n); })}</>;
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
    for (const c of calls) for (const k of Object.keys(c.next)) if (c.next[k] !== c.prev[k]) keys.add(k);
    const key = keys.size === 1 ? [...keys][0] : null;
    const values = new Set<unknown>();
    if (key) for (const c of calls) { values.add(c.next[key]); values.add(c.prev[key]); }
    result.push({ key, labels, values });
  }
  return { result, log };
}

describe("ruling 5: each field's Theme Editor control offers exactly its ladder", () => {
  for (const id of SLICE_IDS) {
    it(`${id}: one Select per ladder field, with exactly the ladder (plus none where opted in), labelled by step name`, () => {
      const { result } = probe(id);
      for (const f of PLAIN.filter((x) => x.slice === id)) {
        const hits = result.filter((r) => r.key === f.key);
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

describe('ruling 2 + 5: ThemeProvider paints the slice output and falls back for unknown values', () => {
  it('each field at each valid value paints exactly the slice variables on :root', () => {
    for (const f of PLAIN) {
      for (const v of validValues(f)) {
        const { unmount } = render(
          <ThemeProvider initialSliceStates={{ [f.slice]: { [f.key]: v } } as never}><div>x</div></ThemeProvider>,
        );
        const want = varsFor(f, v);
        for (const name of Object.keys(f.old)) {
          expect(rootVar(name), `${f.slice}.${f.key}=${v} ${name}`).toBe(want[name]);
          if (f.domain !== null) expect(rootVar(name), `${f.slice}.${f.key}=${v} ${name} is not a rem literal`).not.toMatch(REM_LITERAL);
        }
        unmount();
        document.documentElement.removeAttribute('style');
      }
    }
  });

  it('legacy stored values paint the default-step variables, without throwing', () => {
    const legacy = Object.fromEntries(SLICE_IDS.map((id) => [id, Object.fromEntries(PLAIN.filter((f) => f.slice === id).map((f) => [f.key, 'thin']))]));
    expect(() => render(<ThemeProvider initialSliceStates={legacy as never}><div>x</div></ThemeProvider>)).not.toThrow();
    for (const f of PLAIN) {
      const want = varsFor(f, f.def);
      for (const name of Object.keys(f.old)) expect(rootVar(name), `${f.slice}.${f.key} ${name}`).toBe(want[name]);
    }
  });

  it('setSliceState changes the variables at runtime, and a legacy patch falls back to the default', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    const f = PLAIN.find((x) => x.slice === 'separator')!;
    act(() => { result.current.setSliceState('separator', { thickness: 'xl' } as never); });
    expect(rootVar('--ai-separator-thickness')).toBe(varsFor(f, 'xl')['--ai-separator-thickness']);
    act(() => { result.current.setSliceState('separator', { thickness: 'thick' } as never); });
    expect(rootVar('--ai-separator-thickness')).toBe(varsFor(f, f.def)['--ai-separator-thickness']);
    act(() => { result.current.setSliceState('separator', { thickness: 'none' } as never); });
    expect(rootVar('--ai-separator-thickness')).toBe('0');
  });
});

describe('ruling 2: a component override reaches the element as the slice variables', () => {
  const carrier = (container: HTMLElement, name: string) => [...container.querySelectorAll<HTMLElement>('*')].find((e) => e.style.getPropertyValue(name));

  it('<Separator overrides={{ thickness }}> carries only the thickness variable, evaluated by the scale', () => {
    const f = PLAIN.find((x) => x.slice === 'separator')!;
    const { container } = render(<ThemeProvider><Separator overrides={{ thickness: 'xl' } as never} /></ThemeProvider>);
    const el = carrier(container, '--ai-separator-thickness');
    expect(el, 'an element carrying --ai-separator-thickness').toBeDefined();
    expect(el!.style.getPropertyValue('--ai-separator-thickness')).toBe(varsFor(f, 'xl')['--ai-separator-thickness']);
    // xl is twice the old normal thickness (0.125rem)
    expect(evalVar(f, { v: el!.style.getPropertyValue('--ai-separator-thickness') }, 'v', 1)[0]).toBeCloseTo(0.25, 9);
  });

  it("<Separator overrides={{ thickness: 'none' }}> is a bare zero", () => {
    const { container } = render(<ThemeProvider><Separator overrides={{ thickness: 'none' } as never} /></ThemeProvider>);
    expect(carrier(container, '--ai-separator-thickness')!.style.getPropertyValue('--ai-separator-thickness')).toBe('0');
  });

  it('<Rating overrides={{ iconSize }}> carries the icon-size variable and not the gap', () => {
    const f = PLAIN.find((x) => x.slice === 'rating' && x.key === 'iconSize')!;
    const { container } = render(<ThemeProvider><Rating defaultValue={2} overrides={{ iconSize: 'lg' } as never} /></ThemeProvider>);
    const el = carrier(container, '--ai-rating-icon-size');
    expect(el, 'an element carrying --ai-rating-icon-size').toBeDefined();
    expect(el!.style.getPropertyValue('--ai-rating-icon-size')).toBe(varsFor(f, 'lg')['--ai-rating-icon-size']);
    expect(el!.style.getPropertyValue('--ai-rating-gap')).toBe('');
    // lg is 1.5x the old md icon (1.375rem)
    expect(evalVar(f, { v: el!.style.getPropertyValue('--ai-rating-icon-size') }, 'v', 1)[0]).toBeCloseTo(1.375 * 1.5, 9);
  });

  it('a legacy override value falls back to the default step instead of an invalid length', () => {
    const f = PLAIN.find((x) => x.slice === 'rating' && x.key === 'iconSize')!;
    const { container } = render(<ThemeProvider><Rating defaultValue={2} overrides={{ iconSize: 'large' } as never} /></ThemeProvider>);
    expect(carrier(container, '--ai-rating-icon-size')!.style.getPropertyValue('--ai-rating-icon-size')).toBe(varsFor(f, f.def)['--ai-rating-icon-size']);
  });
});

describe('ruling 6: SSR output (LAWS.md T33)', () => {
  it('the default server output carries every field variable at the default step, as an inert declaration', () => {
    const css = computeServerThemeCSS().rootVariablesCSS;
    const vars = parseRootVars(css);
    for (const line of css.split('\n').slice(1, -1)) expect(line).toMatch(/^ {2}--[\w-]+: [^;{}<>]*;$/);
    for (const f of PLAIN) {
      const want = varsFor(f, f.def);
      for (const name of Object.keys(f.old)) {
        expect(vars[name], `${f.slice}.${f.key} ${name}`).toBe(want[name]);
        if (f.domain !== null) expect(vars[name], name).not.toMatch(REM_LITERAL);
      }
    }
  });

  it('server and client agree on every field variable at every valid value', () => {
    for (const f of PLAIN) {
      for (const v of validValues(f)) {
        const server = parseRootVars(computeServerThemeCSS({}, { [f.slice]: { [f.key]: v } } as never).rootVariablesCSS);
        const { unmount } = render(<ThemeProvider initialSliceStates={{ [f.slice]: { [f.key]: v } } as never}><div>x</div></ThemeProvider>);
        for (const name of Object.keys(f.old)) expect(rootVar(name), `${f.slice}.${f.key}=${v} ${name}`).toBe(server[name]);
        unmount();
        document.documentElement.removeAttribute('style');
      }
    }
  });

  it('legacy stored values produce the same server output as the defaults', () => {
    const legacy = Object.fromEntries(SLICE_IDS.map((id) => [id, Object.fromEntries(PLAIN.filter((f) => f.slice === id).map((f) => [f.key, 'normal']))]));
    const a = parseRootVars(computeServerThemeCSS({}, legacy as never).rootVariablesCSS);
    const b = parseRootVars(computeServerThemeCSS().rootVariablesCSS);
    for (const f of PLAIN) for (const name of Object.keys(f.old)) expect(a[name], name).toBe(b[name]);
  });
});

describe('ruling 6: CSP, the migration adds no un-nonced style', () => {
  it('rendering with the new values adds no style attribute, and the nonce stays on the scale tag', () => {
    const { container } = render(
      <ThemeProvider
        nonce="n-1210"
        initialSliceStates={{ carousel: { arrowSize: 'lg' }, input: { borderWidth: 'none' }, uigroup: { overlap: 'none' }, slider: { thumbSize: 'lg', trackHeight: 'sm' } } as never}
      >
        <div>x</div>
      </ThemeProvider>,
    );
    expect(document.getElementById(TOOLCRIB_SCALE_STYLE_ID)!.nonce).toBe('n-1210');
    expect(container.querySelectorAll('[style]')).toHaveLength(0);
    expect(document.querySelectorAll('style[style]')).toHaveLength(0);
  });

  it('changing slice states at runtime creates no style element and leaves every nonce as it was', () => {
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }) => <ThemeProvider nonce="n-1210">{children}</ThemeProvider>,
    });
    const snap = () => [...document.querySelectorAll<HTMLStyleElement>('style')].map((s) => `${s.id}|${s.nonce}`).sort();
    const before = snap();
    act(() => {
      result.current.setSliceState('carousel', { arrowSize: 'sm' } as never);
      result.current.setSliceState('separator', { thickness: 'none' } as never);
      result.current.setSliceState('text', { scale: 'lg' } as never);
    });
    expect(snap()).toEqual(before);
  });
});
