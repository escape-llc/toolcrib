/**
 * #1289 (2c, surface mode): the `separation` setting through `defaultParameters`, `ThemeProvider` (state, setter,
 * no CSS), the SSR emitter, theme snapshots (LAWS.md T30, T31, T32), the Theme Editor control, and
 * `SurfaceProvider` / `useSurface` (React context only).
 *
 * Contract: issue #1289, "Contract (step 0)" A1, as amended by "Contract amendment 1" ("Separation travels by
 * React context only (A1 stands)... `computeServerThemeCSS` emits nothing that depends on `separation`"):
 *  - `ThemeParameters.separation: 'border' | 'surface'`; `defaultParameters.separation = 'border'`, read at call
 *    time; `resolveSeparation(value)` returns the value when valid, else that default (owner ruling: the default
 *    is `'border'`; DD-0001 "defaultParameters is the one source of fallback values").
 *  - `ThemeProvider`: state, `setSeparation`, no CSS variable, snapshot capture/apply, a Theme Editor control.
 *  - `<SurfaceProvider separation>`: React context only, no DOM element; it sets the region's separation and
 *    resets the depth to 0. Outside any provider the context value is the theme setting. The context exposes
 *    `separation` and `depth` (A4, so 2d can read the boundary).
 *
 * API designed by these tests (the contract names its concepts, not the identifiers):
 *  - `src/theme/defaultParameters.ts`: `defaultParameters.separation`, `resolveSeparation`, type `Separation`.
 *  - `src/theme/SurfaceContext.tsx`: `SurfaceProvider({ separation?, children })`, `useSurface(): { separation, depth }`.
 *  - `ThemeProvider`: `parameters.separation`, `setSeparation`, `initialParameters.separation`.
 *  - Theme Editor: a control named "Separation" offering "border" and "surface".
 *
 * Misreadings caught (frozen at step 0b of #1289):
 *  - M1 (separation travels as a DOM element, attribute or CSS variable): "renders no element", "no :root
 *    variable or attribute" and "the SSR text does not depend on separation".
 */
import { useEffect, type ReactNode } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, renderHook, screen, fireEvent, within, act } from '@testing-library/react';
import { ThemeProvider, useTheme, type ThemeProviderProps } from '../theme/themeContext';
import { ThemeEditor } from '../components/ThemeEditor/ThemeEditor';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { captureThemeSnapshot, applyThemeSnapshot, isThemeSnapshotLike, type ThemeSnapshot } from '../theme/themePersistence';
import * as defaults from '../theme/defaultParameters';
import { SurfaceProvider, useSurface } from '../theme/SurfaceContext';
import { Card } from '../components/Card/Card';
import { settleOverlay } from './testUtils/overlay';
import { rootDeclarations } from './testUtils/documentStyles';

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

const sep = (r: Live) => (r.current.parameters as unknown as { separation: string }).separation;
const setSep = (r: Live, v: unknown) => (r.current as unknown as { setSeparation: (v: unknown) => void }).setSeparation(v);
const resolve = (v: unknown) => (defaults as unknown as { resolveSeparation: (v: unknown) => string }).resolveSeparation(v);
const defaultSep = () => (defaults.defaultParameters as unknown as { separation: string }).separation;

afterEach(() => {
  document.documentElement.removeAttribute('style');
});

const INVALID: unknown[] = [undefined, null, '', 'xl', 'none', 'Surface', 'BORDER', 3, true, { base: 'surface' }, 'constructor', '__proto__'];
const label = (v: unknown) => JSON.stringify(v) ?? 'undefined';

describe('the default and resolveSeparation', () => {
  it('defaultParameters.separation is border (owner ruling: border mode is what exists today)', () => {
    expect(defaultSep()).toBe('border');
  });

  it.each(['border', 'surface'])('resolveSeparation(%s) is that value', (v) => {
    expect(resolve(v)).toBe(v);
  });

  it.each(INVALID.map((v) => [label(v), v]))('resolveSeparation(%s) is the default', (_l, v) => {
    expect(resolve(v)).toBe('border');
  });

  it('the fallback is read from defaultParameters at call time, not copied (DD-0001: one source of fallback values)', () => {
    const params = defaults.defaultParameters as unknown as { separation: string };
    const before = params.separation;
    try {
      params.separation = 'surface';
      expect(resolve('nonsense')).toBe('surface');
      expect(resolve(undefined)).toBe('surface');
      expect(resolve('border')).toBe('border');
    } finally {
      params.separation = before;
    }
    expect(resolve('nonsense')).toBe('border');
  });
});

describe('ThemeProvider carries separation as state, never as CSS', () => {
  it('defaults to border', () => {
    const t = mount();
    expect(sep(t.result)).toBe('border');
    t.unmount();
  });

  it.each(['border', 'surface'])('initialParameters separation=%s', (v) => {
    const t = mount({ separation: v });
    expect(sep(t.result)).toBe(v);
    t.unmount();
  });

  it.each(INVALID.map((v) => [label(v), v]))('initialParameters separation=%s reports the default', (_l, bad) => {
    const t = mount({ separation: bad });
    expect(sep(t.result)).toBe('border');
    t.unmount();
  });

  it('setSeparation changes the parameter', () => {
    const t = mount();
    for (const v of ['surface', 'border', 'surface']) {
      act(() => setSep(t.result, v));
      expect(sep(t.result)).toBe(v);
    }
    t.unmount();
  });

  it.each(INVALID.map((v) => [label(v), v]))('setSeparation(%s) normalizes state to the default', (_l, bad) => {
    const t = mount({ separation: 'surface' });
    act(() => setSep(t.result, bad));
    expect(sep(t.result)).toBe('border');
    t.unmount();
  });

  it('M1: nothing about separation reaches :root, the document or the emitted variables', () => {
    const t = mount({ separation: 'surface' });
    const names = Object.keys(t.result.current.cssVariables);
    expect(names.filter((n) => /separation|surface-mode|edge/i.test(n))).toEqual([]);
    const style = document.documentElement.getAttribute('style') ?? '';
    expect(style).not.toMatch(/separation|surface-mode/i);
    // The variables reach :root through the root sheet (#1303).
    expect(Object.entries(rootDeclarations()).join('\n')).not.toMatch(/separation|surface-mode/i);
    for (const el of [document.documentElement, document.body]) {
      expect(el.getAttributeNames().filter((a) => /separation/i.test(a))).toEqual([]);
    }
    t.unmount();
  });
});

describe('the SSR emitter does not depend on separation (A1 as amended)', () => {
  it('accepts the key and returns the same text for border and surface', () => {
    const a = computeServerThemeCSS({ separation: 'border' } as never);
    const b = computeServerThemeCSS({ separation: 'surface' } as never);
    const c = computeServerThemeCSS({ separation: 'nonsense' } as never);
    // #1293 owner ruling 1: in surface mode the table slice stops emitting --ai-table-stripe-bg (stripes fall
    // through to the level). That one variable is the only exemption; everything else stays identical.
    const strip = (css: typeof a) => ({ ...css, rootVariablesCSS: css.rootVariablesCSS.replace(/^\s*--ai-table-stripe-bg:[^;]*;\n?/m, '') });
    expect(strip(b)).toEqual(strip(a));
    expect(strip(c)).toEqual(strip(a));
    expect(b.rootVariablesCSS).not.toMatch(/--ai-table-stripe-bg/);
    expect(a.rootVariablesCSS.length).toBeGreaterThan(1000);
  });
});

describe('T30/T31/T32: snapshots carry separation', () => {
  it.each(['border', 'surface'])('T32: capture records %s and apply restores it', (value) => {
    const source = mount({ separation: value });
    const snap = captureThemeSnapshot(source.result.current, 's');
    expect((snap.parameters as unknown as { separation?: string } | undefined)?.separation).toBe(value);
    expect(isThemeSnapshotLike(JSON.parse(JSON.stringify(snap)))).toBe(true);
    const target = mount({ separation: value === 'surface' ? 'border' : 'surface' });
    act(() => applyThemeSnapshot(target.result.current, JSON.parse(JSON.stringify(snap))));
    expect(sep(target.result)).toBe(value);
    source.unmount();
    target.unmount();
  });

  it('T32: a snapshot without separation leaves the current value (an old snapshot still loads)', () => {
    const t = mount({ separation: 'surface' });
    act(() => applyThemeSnapshot(t.result.current, { schemaVersion: 1 }));
    expect(sep(t.result)).toBe('surface');
    act(() => applyThemeSnapshot(t.result.current, { schemaVersion: 1, parameters: { hueSpread: 12 } }));
    expect(sep(t.result)).toBe('surface');
    expect(t.result.current.parameters.hueSpread).toBe(12);
    t.unmount();
  });

  it.each(['xl', 'none', '', 'Surface', 'bogus', 2, null, { base: 'surface' }].map((v) => [label(v), v]))(
    'T30: a snapshot with separation=%s is rejected whole',
    (_l, bad) => {
      const snap = { schemaVersion: 1, parameters: { hueSpread: 123.5, separation: bad } } as unknown as ThemeSnapshot;
      expect(isThemeSnapshotLike(snap)).toBe(false);
      const t = mount({ separation: 'surface' });
      const before = JSON.stringify(t.result.current.parameters);
      expect(() => act(() => applyThemeSnapshot(t.result.current, snap))).toThrow(/separation/);
      expect(JSON.stringify(t.result.current.parameters)).toBe(before);
      t.unmount();
    },
  );
});

describe('Theme Editor: Separation control', () => {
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

  const NAME = /separation/i;
  const find = () =>
    screen.queryByRole('combobox', { name: NAME }) ?? screen.queryByRole('radiogroup', { name: NAME }) ?? screen.queryByRole('group', { name: NAME });
  const control = () => {
    const el = find();
    if (!el) throw new Error('no control named "Separation"');
    return el;
  };
  function choices(): Array<{ el: HTMLElement; value: string }> {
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
      const words = `${el.getAttribute('aria-label') ?? el.textContent}`.toLowerCase().match(/\b(border|surface)\b/g) ?? [];
      return { el, value: words.join('+') };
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
    return (text.toLowerCase().match(/\b(border|surface)\b/g) ?? []).join('+');
  }

  it('is in the Appearance section (open by default) and offers border and surface', () => {
    renderEditor();
    expect(choices().map((c) => c.value).sort()).toEqual(['border', 'surface']);
  });

  it.each(['border', 'surface'])('shows the current value: %s', (value) => {
    renderEditor({ separation: value });
    expect(shown()).toBe(value);
  });

  it('goes away with the Appearance section', async () => {
    renderEditor();
    control();
    fireEvent.click(screen.getByText(/Typography \(Font Family, Size & Line Height\)/));
    await settleOverlay();
    expect(find()).toBeNull();
  });

  it('choosing a value sets the theme parameter', async () => {
    renderEditor();
    for (const value of ['surface', 'border', 'surface']) {
      const hit = choices().find((c) => c.value === value);
      if (!hit) throw new Error(`no ${value} choice`);
      fireEvent.click(hit.el);
      await settleOverlay();
      expect((live!.parameters as unknown as { separation: string }).separation).toBe(value);
      expect(shown()).toBe(value);
    }
  });
});

describe('SurfaceProvider is React context only, and useSurface exposes separation and depth (A1, A4)', () => {
  const Reader = ({ onRead }: { onRead: (v: { separation: string; depth: number }) => void }) => {
    onRead(useSurface() as { separation: string; depth: number });
    return null;
  };
  const read = (ui: ReactNode): { separation: string; depth: number } => {
    let got: { separation: string; depth: number } | undefined;
    render(<>{ui}<Reader onRead={(v) => { got = v; }} /></>);
    if (!got) throw new Error('Reader did not render');
    return got;
  };
  /** The last Reader in `ui` (nested ones) wins, so wrap the Reader where it should read. */
  const readIn = (wrap: (reader: ReactNode) => ReactNode) => {
    let got: { separation: string; depth: number } | undefined;
    render(<>{wrap(<Reader onRead={(v) => { got = v; }} />)}</>);
    if (!got) throw new Error('Reader did not render');
    return got;
  };

  it('M1: renders no element of its own and sets no attribute or style on anything', () => {
    const { container } = render(
      <div data-testid="host">
        <SurfaceProvider separation="surface"><span>child</span></SurfaceProvider>
      </div>,
    );
    const host = screen.getByTestId('host');
    expect(host.children).toHaveLength(1);
    expect(host.children[0].tagName).toBe('SPAN');
    expect(container.querySelectorAll('[data-ai-separation], [data-ai-domain], [data-ai-edge]')).toHaveLength(0);
    expect(host.getAttributeNames()).toEqual(['data-testid']);
    expect(host.children[0].getAttributeNames()).toEqual([]);
  });

  it('outside any provider, the context is the theme setting (border by default) at depth 0', () => {
    expect(read(null)).toEqual({ separation: 'border', depth: 0 });
  });

  it.each(['border', 'surface'])('outside any SurfaceProvider, a ThemeProvider with separation=%s is the context value', (value) => {
    expect(readIn((r) => <ThemeProvider initialParameters={{ separation: value } as never}>{r}</ThemeProvider>)).toEqual({ separation: value, depth: 0 });
  });

  it.each(['border', 'surface'])('<SurfaceProvider separation=%s> sets the region, at depth 0', (value) => {
    expect(readIn((r) => <SurfaceProvider separation={value as never}>{r}</SurfaceProvider>)).toEqual({ separation: value, depth: 0 });
  });

  it('a SurfaceProvider overrides the ThemeProvider in both directions', () => {
    expect(readIn((r) => <ThemeProvider initialParameters={{ separation: 'surface' } as never}><SurfaceProvider separation="border">{r}</SurfaceProvider></ThemeProvider>).separation).toBe('border');
    expect(readIn((r) => <ThemeProvider initialParameters={{ separation: 'border' } as never}><SurfaceProvider separation="surface">{r}</SurfaceProvider></ThemeProvider>).separation).toBe('surface');
  });

  it('without a separation prop it inherits the enclosing separation, and still resets the depth', () => {
    const got = readIn((r) => (
      <ThemeProvider initialParameters={{ separation: 'surface' } as never}>
        <Card><Card><SurfaceProvider>{r}</SurfaceProvider></Card></Card>
      </ThemeProvider>
    ));
    expect(got).toEqual({ separation: 'surface', depth: 0 });
  });

  it('an invalid separation prop resolves to the default', () => {
    expect(readIn((r) => <ThemeProvider initialParameters={{ separation: 'surface' } as never}><SurfaceProvider separation={'nonsense' as never}>{r}</SurfaceProvider></ThemeProvider>).separation).toBe('border');
  });

  it('depth counts the surface containers above, and a provider resets it (N1 sees this through the levels)', () => {
    const depthAfter = (n: number) =>
      readIn((r) => {
        let tree: ReactNode = r;
        for (let i = 0; i < n; i++) tree = <Card>{tree}</Card>;
        return <SurfaceProvider separation="surface">{tree}</SurfaceProvider>;
      }).depth;
    expect([0, 1, 2, 3, 5].map(depthAfter)).toEqual([0, 1, 2, 3, 5]);
    const reset = readIn((r) => (
      <SurfaceProvider separation="surface"><Card><Card><SurfaceProvider separation="surface">{r}</SurfaceProvider></Card></Card></SurfaceProvider>
    ));
    expect(reset.depth).toBe(0);
  });

  it('in border mode a container does not count: depth stays 0 (border mode changes nothing)', () => {
    const got = readIn((r) => <SurfaceProvider separation="border"><Card><Card>{r}</Card></Card></SurfaceProvider>);
    expect(got).toEqual({ separation: 'border', depth: 0 });
  });
});
