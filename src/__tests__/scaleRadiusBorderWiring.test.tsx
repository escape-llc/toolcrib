/**
 * Issue #1214 (phase 2D) wiring: Theme Editor controls, ThemeProvider, SSR, CSP and
 * the Progress component reading an override.
 * Oracle: the issue's contract (Theme Editor: "the ladder Select (none, xs, sm, md,
 * lg, xl) plus a Round toggle, labels equal to step names"; SSR T33; CSP) and the
 * fixture in testUtils/radiusBorderFields.ts. API choices made here, because the
 * contract names no element: the ladder is a labelled Select (role `combobox`)
 * identified by which state key its selection changes (`trackRadius`, `borderStyle`);
 * the Round toggle is a switch or checkbox (role `switch` or `checkbox`) whose
 * accessible name matches /round/i and whose click flips the `round` state key; the
 * ladder Select is probed with `round: false` as the starting state, so the test does
 * not decide whether it is disabled while round is on.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, renderHook, screen, fireEvent, within, act } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { ThemeProvider, useTheme, TOOLCRIB_SCALE_STYLE_ID } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { rootVar as rootVarRaw } from './testUtils/documentStyles';
import { landEditorChange } from './testUtils/landEditorChange';
import { cornerRaw } from './testUtils/slicesBatch6';
import { rootSheetDeclarationLines } from './testUtils/rootSheet';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { SLICE_EDITOR_CONTROLS } from '../components/ThemeEditor/sliceEditorControls';
import { Progress } from '../components/Progress/Progress';
import { resolveSize } from '../theme/scale';
import {
  PROGRESS, BORDERS, PROGRESS_VALUES, BORDER_VALUES, LEGACY_WORDS, REM_LITERAL, OLD_ROUND_REM, sliceOf, radiusOf, borderOf, evalLength,
  stripFallbacks, patchWith,
} from './testUtils/radiusBorderFields';

/** The root variable, the literal colour fallback of a border ignored (#1308 step 7: the fallbacks go, names and values stay). */
const rootVar = (name: string): string => stripFallbacks(rootVarRaw(name));

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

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

// #1308 step 7 batch 2: HoverCard and Popup are grouped, so their control emits a patch that lands on the state
// (`landEditorChange`), and the field is the dotted path `border.step`; Progress is still flat, its key a top-level one.
function Host({ id, log, initial }: { id: string; log: Call[]; initial?: Rec }): ReactNode {
  const [s, setS] = useState<Rec>({ ...(sliceOf(id).defaultState as Rec), ...initial });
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
function probe(id: string, initial?: Rec) {
  const log: Call[] = [];
  render(<Host id={id} log={log} initial={initial} />);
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

describe("Theme Editor: each field's control offers exactly its ladder, labelled by step name", () => {
  it('Progress: one Select for trackRadius with none, xs, sm, md, lg, xl', () => {
    const { result } = probe(PROGRESS.slice, { corner: { kind: 'rounded', radius: 'md' } });
    const hits = result.filter((r) => r.key === PROGRESS.radiusKey);
    expect(hits).toHaveLength(1);
    expect(hits[0].labels).toHaveLength(6);
    expect([...hits[0].values].sort()).toEqual([...PROGRESS_VALUES].sort());
    for (const l of hits[0].labels) {
      expect(l).not.toMatch(LEGACY_WORDS);
      expect(PROGRESS_VALUES).toContain(l.toLowerCase());
    }
    expect(hits[0].labels.map((l) => l.toLowerCase())).toEqual(PROGRESS_VALUES);
  });

  for (const b of BORDERS) {
    it(`${b.slice}: one Select for borderStyle with none, sm, md, lg`, () => {
      const { result } = probe(b.slice);
      const hits = result.filter((r) => r.key === `${b.group}.${b.key}`);
      expect(hits, `${b.slice}.${b.group} has exactly one control`).toHaveLength(1);
      expect(hits[0].labels).toHaveLength(4);
      expect([...hits[0].values].sort()).toEqual([...BORDER_VALUES].sort());
      for (const l of hits[0].labels) {
        expect(l).not.toMatch(LEGACY_WORDS);
        expect(BORDER_VALUES).toContain(l.toLowerCase());
      }
      expect(hits[0].labels.map((l) => l.toLowerCase())).toEqual(BORDER_VALUES);
    });
  }

  // #1308 step 7 batch 6: `round` is the tag of the group `corner`; a click writes the rounded corner at the default radius md
  // (the round fiber holds no radius, so none is kept through the flip; see avatarRound.wiring.test.tsx for the proof).
  it('Progress: a Round toggle exists, starts on, and a click writes the rounded corner and nothing else', () => {
    const log: Call[] = [];
    render(<Host id={PROGRESS.slice} log={log} />);
    const toggle = [...screen.queryAllByRole('switch'), ...screen.queryAllByRole('checkbox')].find((e) => /round/i.test(e.getAttribute('aria-label') ?? '') || /round/i.test(e.closest('label')?.textContent ?? '') || /round/i.test(document.querySelector(`label[for="${e.id}"]`)?.textContent ?? ''));
    expect(toggle, 'a switch or checkbox named Round').toBeDefined();
    expect(toggle!.getAttribute('aria-checked') ?? (toggle as HTMLInputElement).checked?.toString()).toBe('true');
    fireEvent.click(toggle!);
    expect(log).toHaveLength(1);
    expect(leafAt(log[0].next, PROGRESS.roundKey)).toBe('rounded');
    expect(log[0].next.corner).toEqual({ kind: 'rounded', radius: 'md' });
    expect(Object.keys(log[0].next).filter((k) => log[0].next[k] !== log[0].prev[k])).toEqual([PROGRESS.group]);
  });
});

describe('ThemeProvider paints the slice output and falls back for unknown values', () => {
  it('Progress at every round x ladder value paints exactly the slice variable on :root', () => {
    for (const round of [true, false]) {
      for (const step of PROGRESS_VALUES) {
        const { unmount } = render(<ThemeProvider initialSliceStates={{ [PROGRESS.slice]: { corner: setTo(cornerRaw(round, step)) } } as never}><div>x</div></ThemeProvider>);
        expect(rootVar(PROGRESS.variable), `round ${round} ${step}`).toBe(radiusOf({ round, trackRadius: step }));
        expect(rootVar(PROGRESS.variable)).not.toMatch(REM_LITERAL);
        unmount();
        document.documentElement.removeAttribute('style');
      }
    }
  });

  it('borders at every valid value paint exactly the slice variable on :root', () => {
    for (const b of BORDERS) {
      for (const v of BORDER_VALUES) {
        const { unmount } = render(<ThemeProvider initialSliceStates={{ [b.slice]: patchWith(b, v) } as never}><div>x</div></ThemeProvider>);
        expect(rootVar(b.variable), `${b.slice} ${v}`).toBe(borderOf(b, v));
        expect(rootVar(b.variable)).not.toMatch(REM_LITERAL);
        unmount();
        document.documentElement.removeAttribute('style');
      }
    }
  });

  it('legacy stored values paint the defaults, without throwing', () => {
    // HoverCard: the old flat key (it names no group, so it paints the default); Popup: a legacy word in the group's own place
    const legacy = { [PROGRESS.slice]: { trackRadius: 'pill' }, hoverCard: { borderStyle: 'bordered' }, popup: { border: setTo({ step: 'borderless' }) } };
    expect(() => render(<ThemeProvider initialSliceStates={legacy as never}><div>x</div></ThemeProvider>)).not.toThrow();
    expect(evalLength(rootVar(PROGRESS.variable))).toBeCloseTo(OLD_ROUND_REM, 9);
    for (const b of BORDERS) {
      expect(rootVar(b.variable)).toBe(borderOf(b, 'md'));
      expect(rootVar(b.variable)).not.toMatch(REM_LITERAL);
    }
  });

  it('setSliceState changes the variables at runtime, and a legacy patch falls back to the default', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    const setCorner = (round: unknown, radius?: unknown) => act(() => { result.current.setSliceState(PROGRESS.slice, { corner: setTo(cornerRaw(round, radius)) } as never); });
    setCorner(false, 'lg');
    expect(rootVar(PROGRESS.variable)).toBe(resolveSize('radius', 'lg', 1));
    setCorner(false, 'none');
    expect(rootVar(PROGRESS.variable)).toBe('0');
    setCorner(false, 'sharp');
    expect(rootVar(PROGRESS.variable)).toBe(resolveSize('radius', 'md', 1));
    setCorner(true);
    expect(evalLength(rootVar(PROGRESS.variable))).toBeCloseTo(OLD_ROUND_REM, 9);
    act(() => { result.current.setSliceState('popup', { border: setTo({ step: 'none' }) } as never); });
    expect(rootVar('--ai-popup-border')).toBe('none');
    act(() => { result.current.setSliceState('popup', { border: setTo({ step: 'bordered' }) } as never); });
    expect(rootVar('--ai-popup-border')).toBe(borderOf(BORDERS[1], 'md'));
  });
});

describe('a component override reaches the element as the slice variable', () => {
  const carrier = (container: HTMLElement, name: string) => [...container.querySelectorAll<HTMLElement>('*')].find((e) => e.style.getPropertyValue(name));

  const corner = (round: unknown, radius?: unknown) => ({ corner: setTo(cornerRaw(round, radius)) }) as never;

  it('<Progress overrides={{ corner: rounded lg }}> carries only the radius variable, evaluated by the scale', () => {
    const { container } = render(<ThemeProvider><Progress value={40} aria-label="p" overrides={corner(false, 'lg')} /></ThemeProvider>);
    const el = carrier(container, PROGRESS.variable);
    expect(el, `an element carrying ${PROGRESS.variable}`).toBeDefined();
    expect(el!.style.getPropertyValue(PROGRESS.variable)).toBe(resolveSize('radius', 'lg', 1));
  });

  it('<Progress overrides={{ corner: rounded none }}> is a bare zero', () => {
    const { container } = render(<ThemeProvider><Progress value={40} aria-label="p" overrides={corner(false, 'none')} /></ThemeProvider>);
    expect(carrier(container, PROGRESS.variable)!.style.getPropertyValue(PROGRESS.variable)).toBe('0');
  });

  it('a legacy override value falls back to the default step instead of an invalid length', () => {
    const { container } = render(<ThemeProvider><Progress value={40} aria-label="p" overrides={corner(false, 'sharp')} /></ThemeProvider>);
    expect(carrier(container, PROGRESS.variable)!.style.getPropertyValue(PROGRESS.variable)).toBe(resolveSize('radius', 'md', 1));
  });

  it('round true carries the pill, 0.625rem at scale 1', () => {
    const { container } = render(<ThemeProvider><Progress value={40} aria-label="p" overrides={corner(true, 'xs')} /></ThemeProvider>);
    expect(evalLength(carrier(container, PROGRESS.variable)!.style.getPropertyValue(PROGRESS.variable))).toBeCloseTo(OLD_ROUND_REM, 9);
  });
});

describe('SSR output (LAWS.md T33)', () => {
  it('the default server output carries the three variables at their defaults, as inert declarations', () => {
    const css = computeServerThemeCSS().rootVariablesCSS;
    const vars = parseRootVars(css);
    for (const line of rootSheetDeclarationLines(css)) expect(line).toMatch(/^ {2}--[\w-]+: [^;{}<>]*;$/);
    expect(vars[PROGRESS.variable]).toBe(radiusOf({}));
    expect(vars[PROGRESS.variable]).not.toMatch(REM_LITERAL);
    for (const b of BORDERS) {
      expect(stripFallbacks(vars[b.variable]), b.variable).toBe(borderOf(b, 'md'));
      expect(vars[b.variable], b.variable).not.toMatch(REM_LITERAL);
    }
  });

  it('server and client agree at every valid value', () => {
    const cases: Array<{ slice: string; state: Rec; name: string }> = [
      ...[true, false].flatMap((round) => PROGRESS_VALUES.map((v) => ({ slice: PROGRESS.slice, state: { corner: setTo(cornerRaw(round, v)) }, name: PROGRESS.variable }))),
      ...BORDERS.flatMap((b) => BORDER_VALUES.map((v) => ({ slice: b.slice, state: patchWith(b, v), name: b.variable }))),
    ];
    expect(cases).toHaveLength(12 + 8);
    for (const c of cases) {
      const server = parseRootVars(computeServerThemeCSS({}, { [c.slice]: c.state } as never).rootVariablesCSS);
      const { unmount } = render(<ThemeProvider initialSliceStates={{ [c.slice]: c.state } as never}><div>x</div></ThemeProvider>);
      expect(rootVar(c.name), `${c.slice} ${JSON.stringify(c.state)}`).toBe(stripFallbacks(server[c.name]));
      expect(server[c.name]).not.toMatch(REM_LITERAL);
      unmount();
      document.documentElement.removeAttribute('style');
    }
  });

  it('legacy stored values produce the same server output as the defaults', () => {
    const legacy = { [PROGRESS.slice]: { trackRadius: 'pill' }, hoverCard: { borderStyle: 'bordered' }, popup: { border: setTo({ step: 'borderless' }) } };
    const a = parseRootVars(computeServerThemeCSS({}, legacy as never).rootVariablesCSS);
    const b = parseRootVars(computeServerThemeCSS().rootVariablesCSS);
    for (const n of [PROGRESS.variable, ...BORDERS.map((x) => x.variable)]) {
      expect(a[n], n).toBeTruthy();
      expect(a[n], n).toBe(b[n]);
    }
  });

  it('a value never smuggles a declaration or a tag out of the root block', () => {
    const css = computeServerThemeCSS({}, { [PROGRESS.slice]: { corner: setTo(cornerRaw(false, '0 0 1px red; --zz: 1')) }, popup: { border: setTo({ step: '</style><b>' }) } } as never).rootVariablesCSS;
    expect(css.toLowerCase()).not.toContain('</style');
    expect(css).not.toContain('--zz');
  });
});

describe('CSP: the migration adds no un-nonced style', () => {
  it('rendering with the new values adds no style attribute, and the nonce stays on the scale tag', () => {
    const { container } = render(
      <ThemeProvider nonce="n-1214" initialSliceStates={{ [PROGRESS.slice]: { corner: setTo(cornerRaw(false, 'lg')) }, hoverCard: { border: setTo({ step: 'none' }) }, popup: { border: setTo({ step: 'lg' }) } } as never}>
        <div>x</div>
      </ThemeProvider>,
    );
    expect(document.getElementById(TOOLCRIB_SCALE_STYLE_ID)!.nonce).toBe('n-1214');
    expect(container.querySelectorAll('[style]')).toHaveLength(0);
    expect(document.querySelectorAll('style[style]')).toHaveLength(0);
  });

  it('changing slice states at runtime creates no style element and leaves every nonce as it was', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ({ children }) => <ThemeProvider nonce="n-1214">{children}</ThemeProvider> });
    const snap = () => [...document.querySelectorAll<HTMLStyleElement>('style')].map((s) => `${s.id}|${s.nonce}`).sort();
    const before = snap();
    act(() => {
      result.current.setSliceState(PROGRESS.slice, { corner: setTo(cornerRaw(false, 'sm')) } as never);
      result.current.setSliceState('hoverCard', { border: setTo({ step: 'none' }) } as never);
      result.current.setSliceState('popup', { border: setTo({ step: 'lg' }) } as never);
    });
    expect(snap()).toEqual(before);
  });
});
