/**
 * Issue #1253: `surfaceContrast` through `ThemeProvider` (state, setter, `:root`), parity with the SSR
 * emitter, theme snapshots (LAWS.md T30, T31, T32) and the Theme Editor control.
 *
 * Oracles: the contract text; the table in `testUtils/surfaceLevels.ts`; the pre-change fixture.
 *
 * The contract names the editor control ("Surface contrast", sm / md / lg, Appearance section) but not
 * its element, so it is found by accessible name as a Select (combobox), a radiogroup or a button group;
 * each choice must carry exactly its step token (sm, md or lg) as a word, in that order.
 */
import { useEffect, type ReactNode } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, renderHook, screen, fireEvent, within, act } from '@testing-library/react';
import { ThemeProvider, useTheme, type ThemeProviderProps } from '../theme/themeContext';
import { ThemeEditor } from '../components/ThemeEditor/ThemeEditor';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { captureThemeSnapshot, applyThemeSnapshot, isThemeSnapshotLike, type ThemeSnapshot } from '../theme/themePersistence';
import { paintCss } from './testUtils/cssEval';
import {
  BACKGROUNDS, CONTRASTS, LEVELS, MODES, SURFACE_NAMES, need, paintHSV, parseRootVars, pickSurface, type Contrast,
} from './testUtils/surfaceLevels';
import { PRE_SURFACE_DEFAULT, PRE_SURFACE_VARIANTS } from './testUtils/surfacePreChangeSnapshot';
import { settleOverlay } from './testUtils/overlay';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

type Params = Record<string, unknown>;
const mount = (initial?: Params) =>
  renderHook(() => useTheme(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ThemeProvider initialParameters={initial as ThemeProviderProps['initialParameters']}>{children}</ThemeProvider>
    ),
  });
type Live = ReturnType<typeof mount>['result'];

const contrastOf = (r: Live) => r.current.parameters.surfaceContrast;
const server = (p: Params) => parseRootVars(computeServerThemeCSS(p as never).rootVariablesCSS);
const rootVar = (name: string) => document.documentElement.style.getPropertyValue(name).trim();
const rootSurface = () => Object.fromEntries(SURFACE_NAMES.map((n) => [n, rootVar(n)]));

afterEach(() => {
  document.documentElement.removeAttribute('style');
});

describe('ThemeProvider emits the surface tokens', () => {
  it.each(MODES.flatMap((m) => CONTRASTS.map((c) => [m, c] as const)))(
    '%s %s: cssVariables and :root carry all twelve, equal to the SSR emitter, painting the table',
    (mode, surfaceContrast) => {
      const p = { isDarkMode: mode === 'dark', surfaceContrast };
      const t = mount(p);
      const expected = pickSurface(server(p));
      expect(pickSurface(t.result.current.cssVariables)).toEqual(expected);
      expect(rootSurface()).toEqual(expected);
      const vars = t.result.current.cssVariables;
      const hue = Number(need(vars, '--ai-hue-base'));
      for (const n of LEVELS) {
        expect(paintCss(need(vars, `--ai-surface-${n}`), vars), `level ${n}`).toEqual(paintHSV(hue, BACKGROUNDS[surfaceContrast][mode][n]));
      }
      expect(contrastOf(t.result)).toBe(surfaceContrast);
      t.unmount();
    },
  );

  it('follows a live light/dark toggle', () => {
    const t = mount({ surfaceContrast: 'lg' });
    act(() => t.result.current.toggleDarkMode());
    expect(rootSurface()).toEqual(pickSurface(server({ surfaceContrast: 'lg', isDarkMode: true })));
    act(() => t.result.current.toggleDarkMode());
    expect(rootSurface()).toEqual(pickSurface(server({ surfaceContrast: 'lg', isDarkMode: false })));
    t.unmount();
  });

  it.each(Object.keys(PRE_SURFACE_VARIANTS))('every pre-existing variable is unchanged: %s', (name) => {
    const { parameters, diff } = PRE_SURFACE_VARIANTS[name];
    const before = { ...PRE_SURFACE_DEFAULT, ...diff };
    for (const surfaceContrast of CONTRASTS) {
      const t = mount({ ...parameters, surfaceContrast });
      const now = t.result.current.cssVariables;
      expect(Object.keys(before).filter((k) => now[k] !== before[k]), surfaceContrast).toEqual([]);
      t.unmount();
    }
  });
});

const INVALID: unknown[] = [undefined, null, '', 'xl', 'none', 'MD', 3, { base: 'lg' }, 'constructor', '__proto__'];

describe('surfaceContrast state is always a valid step', () => {
  it('defaults to md', () => {
    const t = mount();
    expect(contrastOf(t.result)).toBe('md');
    expect(rootSurface()).toEqual(pickSurface(server({ surfaceContrast: 'md' })));
    t.unmount();
  });

  it.each(INVALID.map((v) => [JSON.stringify(v) ?? 'undefined', v]))('initialParameters surfaceContrast=%s reports md', (_label, bad) => {
    const t = mount({ surfaceContrast: bad });
    expect(contrastOf(t.result)).toBe('md');
    expect(pickSurface(t.result.current.cssVariables)).toEqual(pickSurface(server({ surfaceContrast: 'md' })));
    t.unmount();
  });

  it('setSurfaceContrast changes the parameter, cssVariables and :root', () => {
    const t = mount();
    for (const step of ['lg', 'sm', 'md'] as Contrast[]) {
      act(() => t.result.current.setSurfaceContrast(step));
      const expected = pickSurface(server({ surfaceContrast: step }));
      expect(contrastOf(t.result)).toBe(step);
      expect(pickSurface(t.result.current.cssVariables)).toEqual(expected);
      expect(rootSurface()).toEqual(expected);
    }
    t.unmount();
  });

  it.each(INVALID.map((v) => [JSON.stringify(v) ?? 'undefined', v]))('setSurfaceContrast(%s) normalizes state to the default', (_label, bad) => {
    const t = mount({ surfaceContrast: 'lg' });
    expect(contrastOf(t.result)).toBe('lg');
    act(() => t.result.current.setSurfaceContrast(bad as Contrast));
    expect(contrastOf(t.result)).toBe('md');
    expect(rootSurface()).toEqual(pickSurface(server({ surfaceContrast: 'md' })));
    t.unmount();
  });
});

describe('T30/T31/T32: snapshots carry surfaceContrast', () => {
  it.each(CONTRASTS)('T32: capture records %s and apply restores it', (step) => {
    const source = mount({ surfaceContrast: step });
    const snap = captureThemeSnapshot(source.result.current, 's');
    expect(snap.parameters?.surfaceContrast).toBe(step);
    expect(isThemeSnapshotLike(JSON.parse(JSON.stringify(snap)))).toBe(true);
    const target = mount({ surfaceContrast: step === 'sm' ? 'lg' : 'sm' });
    act(() => applyThemeSnapshot(target.result.current, JSON.parse(JSON.stringify(snap))));
    expect(contrastOf(target.result)).toBe(step);
    expect(pickSurface(target.result.current.cssVariables)).toEqual(pickSurface(server({ surfaceContrast: step })));
    source.unmount();
    target.unmount();
  });

  it('T32: a snapshot without surfaceContrast leaves the current value', () => {
    const t = mount({ surfaceContrast: 'lg' });
    act(() => applyThemeSnapshot(t.result.current, { schemaVersion: 1 }));
    expect(contrastOf(t.result)).toBe('lg');
    act(() => applyThemeSnapshot(t.result.current, { schemaVersion: 1, parameters: { hueSpread: 12 } }));
    expect(contrastOf(t.result)).toBe('lg');
    expect(t.result.current.parameters.hueSpread).toBe(12);
    t.unmount();
  });

  it.each(['xl', 'xs', 'none', '', 'MD', 'bogus', 2, null, { base: 'md' }].map((v) => [JSON.stringify(v), v]))(
    'T30: a snapshot with surfaceContrast=%s is rejected whole',
    (_label, bad) => {
      const snap = { schemaVersion: 1, parameters: { hueSpread: 123.5, surfaceContrast: bad } } as unknown as ThemeSnapshot;
      expect(isThemeSnapshotLike(snap)).toBe(false);
      const t = mount({ surfaceContrast: 'lg' });
      const before = JSON.stringify(t.result.current.parameters);
      expect(() => act(() => applyThemeSnapshot(t.result.current, snap))).toThrow(/surfaceContrast/);
      expect(JSON.stringify(t.result.current.parameters)).toBe(before);
      t.unmount();
    },
  );
});

describe('Theme Editor: Surface contrast control', () => {
  let live: ReturnType<typeof useTheme> | undefined;
  const Probe = () => {
    const theme = useTheme();
    useEffect(() => {
      live = theme;
    });
    return null;
  };
  const renderEditor = (initial?: Params) =>
    render(
      <ThemeProvider initialParameters={initial as ThemeProviderProps['initialParameters']}>
        <Probe />
        <ThemeEditor />
      </ThemeProvider>,
    );

  const NAME = /surface contrast/i;
  const find = () =>
    screen.queryByRole('combobox', { name: NAME }) ?? screen.queryByRole('radiogroup', { name: NAME }) ?? screen.queryByRole('group', { name: NAME });
  const control = () => {
    const el = find();
    if (!el) throw new Error('no control named "Surface contrast"');
    return el;
  };
  /** The choices (opening a Select if needed), each with its step token. */
  function choices(): Array<{ el: HTMLElement; step: string }> {
    const c = control();
    let items: HTMLElement[];
    if (c.getAttribute('role') === 'combobox') {
      if (!screen.queryByRole('listbox')) fireEvent.click(c);
      items = within(screen.getByRole('listbox')).getAllByRole('option');
    } else {
      items = within(c).queryAllByRole('radio');
      if (items.length === 0) items = within(c).getAllByRole('button');
    }
    return items.map((el) => {
      const words = `${el.getAttribute('aria-label') ?? el.textContent}`.toLowerCase().match(/\b(sm|md|lg)\b/g) ?? [];
      return { el, step: words.join('+') };
    });
  }
  function shown(): string {
    const c = control();
    const text =
      c.getAttribute('role') === 'combobox'
        ? `${c.textContent}`
        : choices()
            .filter(({ el }) => el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-pressed') === 'true')
            .map(({ el }) => `${el.getAttribute('aria-label') ?? el.textContent}`)
            .join(' ');
    return (text.toLowerCase().match(/\b(sm|md|lg)\b/g) ?? []).join('+');
  }

  it('is in the Appearance section (open by default) and offers sm, md, lg', () => {
    renderEditor();
    expect(choices().map((c) => c.step)).toEqual(['sm', 'md', 'lg']);
  });

  it('goes away with the Appearance section', async () => {
    renderEditor();
    control();
    fireEvent.click(screen.getByText(/Typography \(Font Family, Size & Line Height\)/));
    await settleOverlay();
    expect(find()).toBeNull();
  });

  it.each(CONTRASTS)('shows the current value: %s', (step) => {
    renderEditor({ surfaceContrast: step });
    expect(shown()).toBe(step);
  });

  it('choosing a step sets the theme parameter and the :root tokens', async () => {
    renderEditor();
    for (const step of ['lg', 'sm', 'md']) {
      const hit = choices().find((c) => c.step === step);
      if (!hit) throw new Error(`no ${step} choice`);
      fireEvent.click(hit.el);
      await settleOverlay();
      expect(live!.parameters.surfaceContrast).toBe(step);
      expect(rootSurface()).toEqual(pickSurface(server({ surfaceContrast: step })));
      expect(shown()).toBe(step);
    }
  });
});
