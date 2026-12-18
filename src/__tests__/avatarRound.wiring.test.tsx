/**
 * Issue #1244 wiring: Theme Editor control, ThemeProvider, SSR parity, stored
 * snapshots carrying the old `shape` key, global corner-radius independence, and
 * the Avatar component reading an override.
 *
 * #1308 step 7, batch 6: the slice is grouped, one `corner` sum (`{ kind: 'round' }` | `{ kind: 'rounded', radius }`, see
 * `testUtils/slicesBatch6.ts`). Every behavioural assertion is kept; what the shape forbids is stated here, with its proof:
 *  - the flat state `{ radius, round }` is the corner value (`cornerRaw`: `round: true` is `round`, `round: false` is `rounded`);
 *  - the editor's control emits a PATCH (a grouped slice's control does), landed on the state with `landEditorChange`; the probe
 *    identifies a Select by the leaf path it changes, `corner.radius`;
 *  - "the stored radius is kept through both flips" CANNOT hold: the `round` fiber has no radius (arbiter ruling: a sum, `round`
 *    replaces `round: true`), so a state `{ kind: 'round' }` holds none. Instead: toggling Round off writes `rounded` at the default
 *    radius `md`, and toggling it on writes `round`. Proof: `sumGroup.normalize` is per fiber, and the strict schema of `round` is
 *    `{ kind: 'round' }` alone (`slicesBatch6.law.test.tsx`);
 *  - the radius Select stays shown and enabled under `round` (the generic editor test in `ThemeEditor.test.tsx` opens every Select of
 *    every slice in its DEFAULT state, which is `round`, and expects the chosen option to show): choosing a radius while round is on
 *    turns Round off and sets that radius (`{ kind: 'rounded', radius }`). Proof: that generic test.
 *
 * Oracle: the issue's contract and rulings. Editor: "mirror Progress's control
 * exactly: radius ladder select with none (SIZE5_NONE_OPTIONS), `round` as a
 * Switch"; whatever Progress does with the select while round is on, Avatar does
 * the same. API choices made here, because the contract names no element: the
 * ladder is a Select (role combobox) identified by which leaf its selection
 * changes (`corner.radius`); the toggle is a switch or checkbox whose accessible name
 * matches /round/i and whose click flips the tag; the ladder is probed
 * with a `rounded` state as the starting state.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, renderHook, screen, fireEvent, within, act } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { rootVar } from './testUtils/documentStyles';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { SLICE_EDITOR_CONTROLS } from '../components/ThemeEditor/sliceEditorControls';
import { Avatar } from '../components/Avatar/Avatar';
import { resolveSize } from '../theme/scale';
import { setTo } from '../theme/patchAlgebra';
import { AVATAR, AVATAR_VALUES, sliceOf, avatarRadius } from './testUtils/avatarFields';
import { cornerRaw } from './testUtils/slicesBatch6';
import { landEditorChange } from './testUtils/landEditorChange';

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

const ROUNDED = (radius: string) => ({ corner: { kind: 'rounded', radius } });
/** The initial state of a slice that holds the old flat description, as a grouped state. */
const patchState = (round: unknown, radius: unknown) => ({ [AVATAR.slice]: { corner: setTo(cornerRaw(round, radius)) } });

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

function findToggle() {
  return [...screen.queryAllByRole('switch'), ...screen.queryAllByRole('checkbox')].find(
    (e) => /round/i.test(e.getAttribute('aria-label') ?? '') || /round/i.test(e.closest('label')?.textContent ?? '') || /round/i.test(document.querySelector(`label[for="${e.id}"]`)?.textContent ?? ''),
  );
}
const isOn = (toggle: HTMLElement) => toggle.getAttribute('aria-checked') ?? (toggle as HTMLInputElement).checked?.toString();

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
    for (const c of calls) for (const k of changedLeaves(c.prev, c.next)) keys.add(k);
    // choosing a radius flips the tag too, so a probe of the radius Select sees `corner.kind` change as well; the radius leaf is its key
    const key = keys.has('corner.radius') ? 'corner.radius' : keys.size === 1 ? [...keys][0] : null;
    const values = new Set<unknown>();
    if (key) for (const c of calls) { values.add(leafAt(c.next, key)); values.add(leafAt(c.prev, key)); }
    result.push({ key, labels, values });
  }
  return { result, log };
}

describe('Theme Editor: the avatar control', () => {
  it('one Select for radius offering none, xs, sm, md, lg, xl, labelled by step name', () => {
    const { result } = probe(AVATAR.slice, ROUNDED('md'));
    const hits = result.filter((r) => r.key === 'corner.radius');
    expect(hits).toHaveLength(1);
    expect(hits[0].labels.map((l) => l.toLowerCase())).toEqual(AVATAR_VALUES);
    expect([...hits[0].values].filter((v) => v !== undefined).sort()).toEqual([...AVATAR_VALUES].sort());
  });

  it('no old shape option remains (Circle / Rounded Square / Square)', () => {
    render(<Host id={AVATAR.slice} log={[]} initial={ROUNDED('md')} />);
    fireEvent.click(screen.getAllByRole('combobox')[0]);
    const text = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent).join('|');
    expect(text).not.toMatch(/circle|rounded|square/i);
  });

  it('a Round Switch exists, starts on, and a click writes the rounded corner at the default radius and nothing else', () => {
    const log: Call[] = [];
    render(<Host id={AVATAR.slice} log={log} />);
    const toggle = findToggle();
    expect(toggle, 'a switch or checkbox named Round').toBeDefined();
    expect(isOn(toggle!)).toBe('true');
    fireEvent.click(toggle!);
    expect(log).toHaveLength(1);
    expect(log[0].next.corner).toEqual({ kind: 'rounded', radius: 'md' });
    expect(Object.keys(log[0].next)).toEqual(Object.keys(log[0].prev));
    expect(changedLeaves(log[0].prev, log[0].next).every((p) => p.startsWith('corner'))).toBe(true);
  });

  it('toggling Round back on writes round; the radius is NOT kept through the flips (the round fiber has none)', () => {
    const log: Call[] = [];
    render(<Host id={AVATAR.slice} log={log} initial={ROUNDED('xl')} />);
    const toggle = findToggle()!;
    expect(isOn(toggle)).toBe('false');
    fireEvent.click(toggle);
    expect(log[0].next.corner).toEqual({ kind: 'round' });
    fireEvent.click(findToggle()!);
    expect(log[1].next.corner).toEqual({ kind: 'rounded', radius: 'md' });
  });

  it('choosing a radius while Round is on turns Round off and sets that radius (the Select stays shown and enabled)', () => {
    const log: Call[] = [];
    render(<Host id={AVATAR.slice} log={log} />);
    const combo = screen.getAllByRole('combobox')[0];
    expect(combo.hasAttribute('disabled') || combo.getAttribute('aria-disabled') === 'true').toBe(false);
    fireEvent.click(combo);
    const opts = within(screen.getByRole('listbox')).getAllByRole('option');
    fireEvent.click(opts.find((o) => /\blg\b/i.test(o.textContent ?? ''))!);
    expect(log[0].next.corner).toEqual({ kind: 'rounded', radius: 'lg' });
  });

  it('mirrors Progress: the radius Select is disabled while round is on exactly when Progress disables its own', () => {
    const disabled = (id: string) => {
      const { unmount } = render(<Host id={id} log={[]} />);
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
        const { unmount } = render(<ThemeProvider initialSliceStates={patchState(round, radius) as never}><div>x</div></ThemeProvider>);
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
    const set = (round: unknown, radius?: unknown) => act(() => { result.current.setSliceState(AVATAR.slice, { corner: setTo(cornerRaw(round, radius)) } as never); });
    set(false, 'lg');
    expect(rootVar(AVATAR.variable)).toBe(resolveSize('radius', 'lg', 1));
    set(false, 'none');
    expect(rootVar(AVATAR.variable)).toBe('0');
    set(false, 'circle');
    expect(rootVar(AVATAR.variable)).toBe(resolveSize('radius', 'md', 1));
    set(true);
    expect(rootVar(AVATAR.variable)).toBe('50%');
    set(false, 'xl');
    set('false', 'xl');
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
    render(<ThemeProvider initialSliceStates={{ [AVATAR.slice]: { shape: 'square', corner: setTo({ kind: 'rounded', radius: 'lg' }) } } as never}><div>x</div></ThemeProvider>);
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

  it('the old flat keys, as a stored state, are the default too (they name no group)', () => {
    render(<ThemeProvider initialSliceStates={{ [AVATAR.slice]: { round: false, radius: 'xl' } } as never}><div>x</div></ThemeProvider>);
    expect(rootVar(AVATAR.variable)).toBe('50%');
  });
});

describe('global corner-radius mode: Avatar radius with round false is independent of it', () => {
  it('the same value at mode md and lg (and every other step), client side', () => {
    const seen = new Set<string>();
    for (const mode of ['none', 'xs', 'sm', 'md', 'lg', 'xl']) {
      const { unmount } = render(
        <ThemeProvider initialParameters={{ cornerRadiusMode: mode } as never} initialSliceStates={patchState(false, 'sm') as never}>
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
    const at = (mode: string, radius: string) => parseRootVars(computeServerThemeCSS({ cornerRadiusMode: mode } as never, patchState(false, radius) as never).rootVariablesCSS)[AVATAR.variable];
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
        const state = patchState(round, radius);
        const server = parseRootVars(computeServerThemeCSS({}, state as never).rootVariablesCSS);
        const { unmount } = render(<ThemeProvider initialSliceStates={state as never}><div>x</div></ThemeProvider>);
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
  const corner = (round: unknown, radius?: unknown) => ({ corner: setTo(cornerRaw(round, radius)) });

  it('overrides={{ corner: rounded lg }} carries the ladder value', () => {
    const { container } = render(<ThemeProvider><Avatar fallback="AB" overrides={corner(false, 'lg') as never} /></ThemeProvider>);
    expect(carrier(container)!.style.getPropertyValue(AVATAR.variable)).toBe(resolveSize('radius', 'lg', 1));
  });

  it('overrides={{ corner: rounded none }} is a bare zero', () => {
    const { container } = render(<ThemeProvider><Avatar fallback="AB" overrides={corner(false, 'none') as never} /></ThemeProvider>);
    expect(carrier(container)!.style.getPropertyValue(AVATAR.variable)).toBe('0');
  });

  it('a radius patch alone shows nothing: the value stays 50% (round wins, the patch acts on the rounded fiber)', () => {
    const radiusOnly = { corner: { kind: 'fiber', fibers: { rounded: { radius: setTo('lg') } } } };
    const { container } = render(<ThemeProvider><Avatar fallback="AB" overrides={radiusOnly as never} /></ThemeProvider>);
    expect(carrier(container)!.style.getPropertyValue(AVATAR.variable)).toBe('50%');
  });

  it('overrides={{ corner: round }} is 50%, whatever radius the description carries', () => {
    const { container } = render(<ThemeProvider><Avatar fallback="AB" overrides={corner(true, 'none') as never} /></ThemeProvider>);
    expect(carrier(container)!.style.getPropertyValue(AVATAR.variable)).toBe('50%');
  });

  it('an old shape override is not an accepted option: it carries nothing the new keys did not decide', () => {
    const { container } = render(<ThemeProvider><Avatar fallback="AB" overrides={{ shape: 'square' } as never} /></ThemeProvider>);
    expect(carrier(container)).toBeUndefined();
  });
});
