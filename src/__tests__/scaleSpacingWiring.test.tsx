/**
 * Issue #1208 (phase 2A) wiring: Theme Editor controls, ThemeProvider, SSR, CSP and
 * a component reading an override.
 * Oracle: the issue's rulings 3, 4, 6, 7 (LAWS.md T33) and the field table
 * (testUtils/spacingFields.ts). API choices made here, because the ruling names no
 * element: each field keeps the control it has today (a labelled Select, found by
 * role `combobox`, identified by which state key its selection changes); the Drawer
 * `detached` boolean is a role `switch` or `checkbox` whose click sets
 * `detached: true`; the state key names are the ones the slices have today
 * (`padding`, `density`, `gap`, `itemDensity`, `itemGap`, `indent`, `slotGap`,
 * `iconGap`, `headerPadding`, `headerMargin`) plus the new `detached`.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, renderHook, screen, fireEvent, within, act } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { ThemeProvider, useTheme, TOOLCRIB_SCALE_STYLE_ID } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { rootVar } from './testUtils/documentStyles';
import { rootSheetDeclarationLines } from './testUtils/rootSheet';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { SLICE_EDITOR_CONTROLS } from '../components/ThemeEditor/sliceEditorControls';
import { landEditorChange } from './testUtils/landEditorChange';
import { Card } from '../components/Card/Card';
import { FIELDS, validValues, sliceOf, varsFor, evalTokens, REM_LITERAL, patchWith, patchAll, fieldPath } from './testUtils/spacingFields';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

// words only the removed vocabularies used; none of them may label a ladder option
const LEGACY_WORDS = /compact|spacious|detached|\bnormal\b/i;
const SLICE_IDS = [...new Set(FIELDS.map((f) => f.slice))];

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
/** Dotted paths of every leaf that differs between two states, descending into records. */
function changedLeaves(a: unknown, b: unknown, prefix = ''): string[] {
  if (isRec(a) && isRec(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => changedLeaves(a[k], b[k], prefix ? `${prefix}.${k}` : k));
  }
  return a === b ? [] : [prefix];
}

/** Opens every Select of a slice's editor control and records what each one offers and writes. */
function probe(id: string) {
  const log: Call[] = [];
  const first = render(<Host id={id} log={log} />);
  const count = screen.getAllByRole('combobox').length;
  first.unmount();
  const result: Array<{ key: string | null; labels: string[]; values: Set<unknown> }> = [];
  for (let i = 0; i < count; i++) {
    // A fresh editor per Select: picking a sum's other variant can remove the sibling controls that follow it (#1307).
    const fresh = render(<Host id={id} log={log} />);
    const start = log.length;
    let labels: string[] = [];
    for (let j = 0; ; j++) {
      const combo = screen.getAllByRole('combobox')[i];
      if (!screen.queryByRole('listbox')) fireEvent.click(combo);
      const opts = within(screen.getByRole('listbox')).getAllByRole('option');
      if (j === 0) labels = opts.map((o) => o.textContent ?? '');
      if (j >= opts.length) {
        fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
        break;
      }
      fireEvent.click(opts[j]);
    }
    const calls = log.slice(start);
    // A grouped slice nests its fields, so a field is identified by its leaf path (`spacing.padding`).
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

describe('ruling 6: each field\'s Theme Editor control offers exactly its ladder', () => {
  for (const id of SLICE_IDS) {
    it(`${id}: one Select per ladder field, with exactly the ladder (plus none where opted in), no legacy words`, () => {
      const { result } = probe(id);
      for (const f of FIELDS.filter((x) => x.slice === id)) {
        const hits = result.filter((r) => r.key === fieldPath(f));
        expect(hits, `${id}.${f.key} has exactly one control`).toHaveLength(1);
        const h = hits[0];
        const want = validValues(f);
        expect(h.labels, `${id}.${f.key} option count`).toHaveLength(want.length);
        expect([...h.values].sort(), `${id}.${f.key} values`).toEqual([...want].sort());
        for (const l of h.labels) expect(l, `${id}.${f.key} label`).not.toMatch(LEGACY_WORDS);
      }
    });
  }

  it('drawer: `detached` is its own boolean control, and header margin no longer offers it', () => {
    const log: Call[] = [];
    render(<Host id="drawer" log={log} />);
    const toggle = screen.queryByRole('switch') ?? screen.queryByRole('checkbox');
    expect(toggle, 'a switch or checkbox for detached').not.toBeNull();
    fireEvent.click(toggle!);
    const last = log[log.length - 1];
    // The header is one sum (#1307): detaching floats it inset, and an unset margin becomes `md`.
    expect(last?.next.header).toEqual({ detached: true, margin: 'md' });
    expect(last?.next.size).toBe(last?.prev.size);
  });
});

describe('ruling 3 + 4: ThemeProvider paints the slice output and falls back for unknown values', () => {
  it.each(FIELDS.map((f) => [`${f.slice}.${f.key}`, f] as const))('%s at each valid value paints exactly the slice variables on :root', (_label, f) => {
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
  });

  it('legacy stored values paint the default-step variables, without throwing', () => {
    const legacy = Object.fromEntries(SLICE_IDS.map((id) => [id, patchAll(FIELDS.filter((f) => f.slice === id), 'compact')]));
    expect(() => render(<ThemeProvider initialSliceStates={legacy as never}><div>x</div></ThemeProvider>)).not.toThrow();
    for (const f of FIELDS) {
      const want = varsFor(f, f.def);
      for (const name of Object.keys(f.old)) expect(rootVar(name), `${f.slice}.${f.key} ${name}`).toBe(want[name]);
    }
  });

  it('setSliceState changes the variables at runtime, and a legacy patch falls back to the default', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    const f = FIELDS.find((x) => x.slice === 'card')!;
    act(() => { result.current.setSliceState('card', patchWith(f, 'xl') as never); });
    expect(rootVar('--ai-card-padding')).toBe(varsFor(f, 'xl')['--ai-card-padding']);
    act(() => { result.current.setSliceState('card', patchWith(f, 'spacious') as never); });
    expect(rootVar('--ai-card-padding')).toBe(varsFor(f, f.def)['--ai-card-padding']);
    act(() => { result.current.setSliceState('card', patchWith(f, 'none') as never); });
    expect(rootVar('--ai-card-padding')).toBe(varsFor(f, 'none')['--ai-card-padding']);
  });
});

describe('ruling 4: a component override reaches the element as the slice variables', () => {
  it('<Card overrides={{ padding }}> carries only the card padding variables, evaluated by the scale', () => {
    const f = FIELDS.find((x) => x.slice === 'card')!;
    const { container } = render(<ThemeProvider><Card overrides={patchWith(f, 'xl') as never}><Card.Content>x</Card.Content></Card></ThemeProvider>);
    const el = [...container.querySelectorAll<HTMLElement>('*')].find((e) => e.style.getPropertyValue('--ai-card-padding'));
    expect(el, 'an element carrying --ai-card-padding').toBeDefined();
    const want = varsFor(f, 'xl');
    expect(el!.style.getPropertyValue('--ai-card-padding')).toBe(want['--ai-card-padding']);
    expect(el!.style.getPropertyValue('--ai-card-header-padding')).toBe(want['--ai-card-header-padding']);
    expect(el!.style.getPropertyValue('--ai-card-header-bg')).toBe('');
    // #1308 step 6: the added inset site rides the same override, one token (xl is 2x the 1.5rem of today).
    expect(el!.style.getPropertyValue('--ai-card-inset')).toBe(want['--ai-card-inset']);
    expect(evalTokens(el!.style.getPropertyValue('--ai-card-inset'), 1)).toEqual([expect.closeTo(3, 9)]);
    // the value is the scale expression: xl is twice the old normal value (1.25rem 1.5rem)
    const toks = evalTokens(el!.style.getPropertyValue('--ai-card-padding'), 1);
    expect(toks).toHaveLength(2);
    expect(toks[0]).toBeCloseTo(2.5, 9);
    expect(toks[1]).toBeCloseTo(3, 9);
  });
});

describe('ruling 7: SSR output (LAWS.md T33)', () => {
  it('the default server output carries every field variable at the default step, as an inert declaration', () => {
    const css = computeServerThemeCSS().rootVariablesCSS;
    const vars = parseRootVars(css);
    for (const line of rootSheetDeclarationLines(css)) expect(line).toMatch(/^ {2}--[\w-]+: [^;{}<>]*;$/);
    for (const f of FIELDS) {
      const want = varsFor(f, f.def);
      for (const name of Object.keys(f.old)) {
        expect(vars[name], `${f.slice}.${f.key} ${name}`).toBe(want[name]);
        expect(vars[name], name).not.toMatch(REM_LITERAL);
      }
    }
  });

  it.each(FIELDS.map((f) => [`${f.slice}.${f.key}`, f] as const))('%s: server and client agree on every field variable at every valid value', (_label, f) => {
    for (const v of validValues(f)) {
      const server = parseRootVars(computeServerThemeCSS({}, { [f.slice]: patchWith(f, v) } as never).rootVariablesCSS);
      const { unmount } = render(<ThemeProvider initialSliceStates={{ [f.slice]: patchWith(f, v) } as never}><div>x</div></ThemeProvider>);
      for (const name of Object.keys(f.old)) expect(rootVar(name), `${f.slice}.${f.key}=${v} ${name}`).toBe(server[name]);
      unmount();
      document.documentElement.removeAttribute('style');
    }
  });

  it('legacy stored values produce the same server output as the defaults', () => {
    const legacy = Object.fromEntries(SLICE_IDS.map((id) => [id, patchAll(FIELDS.filter((f) => f.slice === id), 'spacious')]));
    const a = computeServerThemeCSS({}, legacy as never).rootVariablesCSS;
    const b = computeServerThemeCSS().rootVariablesCSS;
    for (const f of FIELDS) for (const name of Object.keys(f.old)) expect(parseRootVars(a)[name], name).toBe(parseRootVars(b)[name]);
  });
});

describe('ruling 7: CSP, the migration adds no un-nonced style', () => {
  it('rendering with the new values adds no style attribute, and the nonce stays on the scale tag', () => {
    const { container } = render(
      <ThemeProvider nonce="n-1208" initialSliceStates={{ card: { spacing: setTo({ step: 'xl' }) }, tree: { itemGap: setTo({ step: 'none' }) }, drawer: { header: setTo({ detached: true, margin: 'md' }) } } as never}><div>x</div></ThemeProvider>,
    );
    expect(document.getElementById(TOOLCRIB_SCALE_STYLE_ID)!.nonce).toBe('n-1208');
    expect(container.querySelectorAll('[style]')).toHaveLength(0);
    expect(document.querySelectorAll('style[style]')).toHaveLength(0);
  });

  it('changing slice states at runtime creates no style element and leaves every nonce as it was', () => {
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }) => <ThemeProvider nonce="n-1208">{children}</ThemeProvider>,
    });
    const snap = () => [...document.querySelectorAll<HTMLStyleElement>('style')].map((s) => `${s.id}|${s.nonce}`).sort();
    const before = snap();
    act(() => {
      result.current.setSliceState('card', { spacing: { padding: 'xs' } } as never);
      result.current.setSliceState('sidebar', { itemGap: setTo({ step: 'none' }) } as never);
      result.current.setSliceState('table', { density: { step: 'xl' } } as never);
    });
    expect(snap()).toEqual(before);
  });
});
