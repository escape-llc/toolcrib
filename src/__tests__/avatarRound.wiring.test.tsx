/**
 * Issue #1244 wiring: Theme Editor control, ThemeProvider, SSR parity, stored
 * snapshots carrying the old `shape` key, global corner-radius independence, and
 * the Avatar component reading an override.
 *
 * Oracle: the issue's contract and rulings. Editor: "mirror Progress's control
 * exactly: radius ladder select with none (SIZE5_NONE_OPTIONS), `round` as a
 * Switch"; whatever Progress does with the select while round is on, Avatar does
 * the same. API choices made here, because the contract names no element: the
 * ladder is a Select (role combobox) identified by which state key its selection
 * changes (`radius`); the toggle is a switch or checkbox whose accessible name
 * matches /round/i and whose click flips the `round` key; the ladder is probed
 * with `round: false` as the starting state.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, renderHook, screen, fireEvent, within, act } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { ThemeProvider, useTheme, TOOLCRIB_RESPONSIVE_STYLE_ID, TOOLCRIB_SCALE_STYLE_ID } from '../theme/themeContext';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { SLICE_EDITOR_CONTROLS } from '../components/ThemeEditor/sliceEditorControls';
import { Avatar } from '../components/Avatar/Avatar';
import { resolveSize } from '../theme/scale';
import { AVATAR, AVATAR_VALUES, sliceOf, avatarRadius } from './testUtils/avatarFields';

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

function Host({ id, log, initial }: { id: string; log: Call[]; initial?: Rec }): ReactNode {
  const [s, setS] = useState<Rec>({ ...(sliceOf(id).defaultState as Rec), ...initial });
  return <>{SLICE_EDITOR_CONTROLS[id](s, (n: Rec) => { log.push({ prev: s, next: n }); setS(n); })}</>;
}

function findToggle() {
  return [...screen.queryAllByRole('switch'), ...screen.queryAllByRole('checkbox')].find(
    (e) => /round/i.test(e.getAttribute('aria-label') ?? '') || /round/i.test(e.closest('label')?.textContent ?? '') || /round/i.test(document.querySelector(`label[for="${e.id}"]`)?.textContent ?? ''),
  );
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
      if (j === 0) labels = opts.map((o) => (o.textContent ?? '').replace(/[^\w\s]+\s*$/, '').trim());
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

describe('Theme Editor: the avatar control', () => {
  it('one Select for radius offering none, xs, sm, md, lg, xl, labelled by step name', () => {
    const { result } = probe(AVATAR.slice, { round: false });
    const hits = result.filter((r) => r.key === AVATAR.radiusKey);
    expect(hits).toHaveLength(1);
    expect(hits[0].labels.map((l) => l.toLowerCase())).toEqual(AVATAR_VALUES);
    expect([...hits[0].values].sort()).toEqual([...AVATAR_VALUES].sort());
  });

  it('no old shape option remains (Circle / Rounded Square / Square)', () => {
    render(<Host id={AVATAR.slice} log={[]} initial={{ round: false }} />);
    fireEvent.click(screen.getAllByRole('combobox')[0]);
    const text = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent).join('|');
    expect(text).not.toMatch(/circle|rounded|square/i);
  });

  it('a Round Switch exists, starts on, and a click writes round: false and nothing else', () => {
    const log: Call[] = [];
    render(<Host id={AVATAR.slice} log={log} />);
    const toggle = findToggle();
    expect(toggle, 'a switch or checkbox named Round').toBeDefined();
    expect(toggle!.getAttribute('aria-checked') ?? (toggle as HTMLInputElement).checked?.toString()).toBe('true');
    fireEvent.click(toggle!);
    expect(log).toHaveLength(1);
    expect(log[0].next[AVATAR.roundKey]).toBe(false);
    const changed = Object.keys(log[0].next).filter((k) => log[0].next[k] !== log[0].prev[k]);
    expect(changed).toEqual([AVATAR.roundKey]);
  });

  it('toggling Round back on writes true, and the stored radius is kept through both flips', () => {
    const log: Call[] = [];
    render(<Host id={AVATAR.slice} log={log} initial={{ radius: 'xl', round: false }} />);
    const toggle = findToggle()!;
    expect(toggle.getAttribute('aria-checked') ?? (toggle as HTMLInputElement).checked?.toString()).toBe('false');
    fireEvent.click(toggle);
    expect(log[0].next[AVATAR.roundKey]).toBe(true);
    expect(log[0].next[AVATAR.radiusKey]).toBe('xl');
  });

  it('mirrors Progress: the radius Select is disabled while round is on exactly when Progress disables its own', () => {
    const disabled = (id: string) => {
      const { unmount } = render(<Host id={id} log={[]} initial={{ round: true }} />);
      const c = screen.getAllByRole('combobox')[0];
      const d = c.hasAttribute('disabled') || c.getAttribute('aria-disabled') === 'true' || c.hasAttribute('data-disabled');
      unmount();
      return d;
    };
    expect(disabled(AVATAR.slice)).toBe(disabled('progress'));
  });
});

describe('ThemeProvider paints the slice output', () => {
  it('at every round x radius value paints exactly the slice variable on :root', () => {
    for (const round of [true, false]) {
      for (const radius of AVATAR_VALUES) {
        const { unmount } = render(<ThemeProvider initialSliceStates={{ [AVATAR.slice]: { round, radius } } as never}><div>x</div></ThemeProvider>);
        expect(rootVar(AVATAR.variable), `round ${round} ${radius}`).toBe(avatarRadius({ round, radius }));
        unmount();
        document.documentElement.removeAttribute('style');
      }
    }
  });

  it('with no stored state it paints the default, 50%', () => {
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    expect(rootVar(AVATAR.variable)).toBe('50%');
  });

  it('setSliceState changes the variable at runtime, and an invalid radius falls back to md', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    act(() => { result.current.setSliceState(AVATAR.slice, { round: false, radius: 'lg' } as never); });
    expect(rootVar(AVATAR.variable)).toBe(resolveSize('radius', 'lg', 1));
    act(() => { result.current.setSliceState(AVATAR.slice, { radius: 'none' } as never); });
    expect(rootVar(AVATAR.variable)).toBe('0');
    act(() => { result.current.setSliceState(AVATAR.slice, { radius: 'circle' } as never); });
    expect(rootVar(AVATAR.variable)).toBe(resolveSize('radius', 'md', 1));
    act(() => { result.current.setSliceState(AVATAR.slice, { round: true } as never); });
    expect(rootVar(AVATAR.variable)).toBe('50%');
    act(() => { result.current.setSliceState(AVATAR.slice, { round: 'false' } as never); });
    expect(rootVar(AVATAR.variable)).toBe('50%');
  });
});

describe('stored snapshot carrying the old shape key', () => {
  it('a state with only the old shape key loads as the defaults (50%) without throwing', () => {
    for (const shape of ['circle', 'rounded-square', 'square']) {
      expect(() => render(<ThemeProvider initialSliceStates={{ [AVATAR.slice]: { shape } } as never}><div>x</div></ThemeProvider>), shape).not.toThrow();
      expect(rootVar(AVATAR.variable), shape).toBe('50%');
      document.documentElement.removeAttribute('style');
    }
  });

  it('the old key beside new keys is dropped: the new keys decide', () => {
    render(<ThemeProvider initialSliceStates={{ [AVATAR.slice]: { shape: 'square', round: false, radius: 'lg' } } as never}><div>x</div></ThemeProvider>);
    expect(rootVar(AVATAR.variable)).toBe(resolveSize('radius', 'lg', 1));
  });

  it('the server output for an old-key-only state equals the default server output', () => {
    const a = parseRootVars(computeServerThemeCSS({}, { [AVATAR.slice]: { shape: 'square' } } as never).rootVariablesCSS);
    const b = parseRootVars(computeServerThemeCSS().rootVariablesCSS);
    expect(a[AVATAR.variable]).toBe('50%');
    expect(a[AVATAR.variable]).toBe(b[AVATAR.variable]);
  });

  it('the slice itself ignores a stray shape key', () => {
    const s = sliceOf(AVATAR.slice);
    const v = (s.getCSSVariables({ shape: 'square' } as never) as Record<string, string>)[AVATAR.variable];
    expect(v).toBe('50%');
  });
});

describe('global corner-radius mode: Avatar radius with round false is independent of it', () => {
  it('the same value at mode md and lg (and every other step), client side', () => {
    const seen = new Set<string>();
    for (const mode of ['none', 'xs', 'sm', 'md', 'lg', 'xl']) {
      const { unmount } = render(
        <ThemeProvider initialParameters={{ cornerRadiusMode: mode } as never} initialSliceStates={{ [AVATAR.slice]: { round: false, radius: 'sm' } } as never}>
          <div>x</div>
        </ThemeProvider>,
      );
      seen.add(rootVar(AVATAR.variable));
      unmount();
      document.documentElement.removeAttribute('style');
    }
    expect([...seen]).toEqual([resolveSize('radius', 'sm', 1)]);
  });

  it('the same value at mode md and lg, server side', () => {
    const at = (mode: string, radius: string) => parseRootVars(computeServerThemeCSS({ cornerRadiusMode: mode } as never, { [AVATAR.slice]: { round: false, radius } } as never).rootVariablesCSS)[AVATAR.variable];
    for (const r of AVATAR_VALUES) {
      expect(at('lg', r), r).toBe(at('md', r));
      expect(at('md', r), r).toBe(resolveSize('radius', r as never, 1));
    }
  });

  it('round true is 50% at any global mode', () => {
    const at = (mode: string) => parseRootVars(computeServerThemeCSS({ cornerRadiusMode: mode } as never).rootVariablesCSS)[AVATAR.variable];
    expect(at('none')).toBe('50%');
    expect(at('xl')).toBe('50%');
  });
});

describe('SSR and client agree', () => {
  it('for every round x radius value the server string equals what ThemeProvider paints', () => {
    for (const round of [true, false]) {
      for (const radius of AVATAR_VALUES) {
        const state = { round, radius };
        const server = parseRootVars(computeServerThemeCSS({}, { [AVATAR.slice]: state } as never).rootVariablesCSS);
        const { unmount } = render(<ThemeProvider initialSliceStates={{ [AVATAR.slice]: state } as never}><div>x</div></ThemeProvider>);
        expect(rootVar(AVATAR.variable), JSON.stringify(state)).toBe(server[AVATAR.variable]);
        unmount();
        document.documentElement.removeAttribute('style');
      }
    }
  });

  it('the default server output carries 50% as an inert declaration', () => {
    const css = computeServerThemeCSS().rootVariablesCSS;
    expect(parseRootVars(css)[AVATAR.variable]).toBe('50%');
  });
});

describe('the Avatar component reads an override as the slice variable', () => {
  const carrier = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('*')].find((e) => e.style.getPropertyValue(AVATAR.variable));

  it('overrides={{ round: false, radius: lg }} carries the ladder value', () => {
    const { container } = render(<ThemeProvider><Avatar fallback="AB" overrides={{ round: false, radius: 'lg' }} /></ThemeProvider>);
    expect(carrier(container)!.style.getPropertyValue(AVATAR.variable)).toBe(resolveSize('radius', 'lg', 1));
  });

  it('overrides={{ round: false, radius: none }} is a bare zero', () => {
    const { container } = render(<ThemeProvider><Avatar fallback="AB" overrides={{ round: false, radius: 'none' }} /></ThemeProvider>);
    expect(carrier(container)!.style.getPropertyValue(AVATAR.variable)).toBe('0');
  });

  it('overrides={{ radius: lg }} alone shows nothing: the value stays 50% (round wins)', () => {
    const { container } = render(<ThemeProvider><Avatar fallback="AB" overrides={{ radius: 'lg' }} /></ThemeProvider>);
    expect(carrier(container)!.style.getPropertyValue(AVATAR.variable)).toBe('50%');
  });

  it('overrides={{ round: true, radius: none }} is 50%', () => {
    const { container } = render(<ThemeProvider><Avatar fallback="AB" overrides={{ round: true, radius: 'none' }} /></ThemeProvider>);
    expect(carrier(container)!.style.getPropertyValue(AVATAR.variable)).toBe('50%');
  });

  it('an old shape override is not an accepted option: it carries nothing the new keys did not decide', () => {
    const { container } = render(<ThemeProvider><Avatar fallback="AB" overrides={{ shape: 'square' } as never} /></ThemeProvider>);
    const el = carrier(container);
    // a shape-only override provides no radius/round key, so nothing is emitted for it
    expect(el).toBeUndefined();
  });
});
