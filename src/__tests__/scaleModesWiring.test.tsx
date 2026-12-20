/**
 * Issue #1206 (phase 1b) wiring: ThemeProvider, ThemeEditor and SSR.
 * Oracle: the issue's rulings 2, 3, 6, 7 and 8 and the contract that the
 * emitted variables are the tables the pure functions return. API choices made
 * here, because the ruling names no element: the Scale control is a slider whose
 * accessible name matches /scale/i and sits in a global section (found without
 * opening any component section); the four mode selects keep the labels they
 * have today ('Global Padding Mode', 'Global Margin & Element Gaps',
 * 'Corner Rounding Mode', 'Elevation & Shadow Depth').
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, renderHook, screen, fireEvent, within, act, waitFor } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';
import { ThemeProvider, useTheme, TOOLCRIB_ROOT_STYLE_ID, TOOLCRIB_SCALE_STYLE_ID, type ThemeContextType } from '../theme/themeContext';
import { rootSheetDeclarationLines } from './testUtils/rootSheet';
import { ThemeEditor } from '../components/ThemeEditor/ThemeEditor';
import { rootVar } from './testUtils/documentStyles';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { applyThemeSnapshot } from '../theme/themePersistence';
import { getPaddingVariables } from '../theme/padding';
import { getMarginVariables } from '../theme/margin';
import { getRadiusVariables } from '../theme/radius';
import { getShadowVariables } from '../theme/shadow';
import { SIZE5_STEPS, SIZE3_STEPS } from '../theme/scale';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

// words that only the removed vocabularies used; "normal"/"subtle"/"rounded" are left out
// because ordinary descriptive text in a new label could contain them
const LEGACY_WORDS = /compact|spacious|sharp|pill|glass/i;

function parseRootVars(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) out[m[1]] = m[2].trim();
  return out;
}

afterEach(() => {
  document.documentElement.removeAttribute('style');
});

let captured: ThemeContextType | undefined;
function Probe() {
  const theme = useTheme();
  // Captured in an effect (not during render) so the render stays pure.
  useEffect(() => {
    captured = theme;
  });
  return null;
}
function Editor({ children }: { children?: ReactNode }) {
  return (
    <ThemeProvider>
      <Probe />
      <ThemeEditor />
      {children}
    </ThemeProvider>
  );
}

function openDensity() {
  fireEvent.click(screen.getByText(/Density, Spacing & Elevation/));
}

describe('Theme Editor: Scale control (ruling 7)', () => {
  it('has exactly one Scale slider, positive-ranged, named by a visible label', () => {
    render(<Editor />);
    openDensity();
    const sliders = screen.getAllByRole('slider', { name: /scale/i });
    expect(sliders).toHaveLength(1);
    expect(Number(sliders[0].getAttribute('aria-valuemin'))).toBeGreaterThan(0);
    expect(Number(sliders[0].getAttribute('aria-valuenow'))).toBe(1);
  });

  it('moving it changes parameters.scale and --ai-scale on :root', async () => {
    render(<Editor />);
    openDensity();
    const slider = screen.getByRole('slider', { name: /scale/i });
    expect(rootVar('--ai-scale')).toBe('1');
    act(() => { slider.focus(); });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.keyUp(slider, { key: 'ArrowRight' });
    await waitFor(() => expect(Number(rootVar('--ai-scale'))).toBeGreaterThan(1));
    expect(captured!.parameters.scale).toBe(Number(rootVar('--ai-scale')));
    expect(Number(slider.getAttribute('aria-valuenow'))).toBe(captured!.parameters.scale);
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    fireEvent.keyUp(slider, { key: 'ArrowLeft' });
    await waitFor(() => expect(Number(rootVar('--ai-scale'))).toBeLessThan(1));
  });
});

describe('Theme Editor: mode selects offer exactly the ladder (ruling 7)', () => {
  const CASES: Array<{ label: string; ladder: readonly string[]; read: (t: ThemeContextType) => unknown }> = [
    { label: 'Global Padding Mode', ladder: ['none', ...SIZE5_STEPS], read: (t) => t.parameters.paddingMode },
    { label: 'Global Margin & Element Gaps', ladder: ['none', ...SIZE5_STEPS], read: (t) => t.parameters.marginMode },
    { label: 'Corner Rounding Mode', ladder: ['none', ...SIZE5_STEPS], read: (t) => t.parameters.cornerRadiusMode },
    { label: 'Elevation & Shadow Depth', ladder: ['none', ...SIZE3_STEPS], read: (t) => t.parameters.shadowMode },
  ];

  for (const c of CASES) {
    it(`${c.label}: one option per ladder entry, each selectable, none of them a legacy name`, () => {
      render(<Editor />);
      openDensity();
      const combo = (): HTMLElement => document.getElementById(screen.getByText(c.label).getAttribute('for')!)!;
      fireEvent.click(combo());
      const first = within(screen.getByRole('listbox')).getAllByRole('option');
      expect(first).toHaveLength(c.ladder.length);
      for (const o of first) expect(o.textContent ?? '', c.label).not.toMatch(LEGACY_WORDS);
      const count = first.length;
      fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });

      const reached = new Set<unknown>();
      for (let i = 0; i < count; i++) {
        if (!screen.queryByRole('listbox')) fireEvent.click(combo());
        const opts = within(screen.getByRole('listbox')).getAllByRole('option');
        fireEvent.click(opts[i]);
        reached.add(c.read(captured!));
      }
      expect([...reached].sort()).toEqual([...c.ladder].sort());
    });
  }
});

describe('legacy stored values fall back to md (ruling 2)', () => {
  function defaultVars() {
    const { unmount } = render(<ThemeProvider><div>x</div></ThemeProvider>);
    const snap: Record<string, string> = {};
    for (const t of [getPaddingVariables('md'), getMarginVariables('md'), getRadiusVariables('md'), getShadowVariables('md')]) {
      for (const k of Object.keys(t)) snap[k] = rootVar(k);
    }
    unmount();
    document.documentElement.removeAttribute('style');
    return snap;
  }

  it('the default theme paints the md tables', () => {
    const snap = defaultVars();
    for (const t of [getPaddingVariables('md'), getMarginVariables('md'), getRadiusVariables('md'), getShadowVariables('md')]) {
      for (const [k, v] of Object.entries(t)) expect(snap[k], k).toBe(v);
    }
  });

  it('initialParameters with legacy names paints the same variables as the default', () => {
    const expected = defaultVars();
    render(
      <ThemeProvider
        initialParameters={{ paddingMode: 'compact', marginMode: 'spacious', cornerRadiusMode: 'pill', shadowMode: 'glass' } as never}
      >
        <div>x</div>
      </ThemeProvider>,
    );
    for (const [k, v] of Object.entries(expected)) expect(rootVar(k), k).toBe(v);
  });

  it('applying a persisted snapshot with legacy names falls back to md and does not throw', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    act(() => { result.current.setPaddingMode('xl'); result.current.setCornerRadiusMode('xs'); result.current.setShadowMode('lg'); });
    expect(rootVar('--ai-padding-md')).toBe(getPaddingVariables('xl')['--ai-padding-md']);
    expect(() =>
      act(() => {
        applyThemeSnapshot(result.current, {
          schemaVersion: 1,
          parameters: { paddingMode: 'compact', marginMode: 'normal', cornerRadiusMode: 'pill', shadowMode: 'glass' },
        } as never);
      }),
    ).not.toThrow();
    expect(rootVar('--ai-padding-md')).toBe(getPaddingVariables('md')['--ai-padding-md']);
    expect(rootVar('--ai-radius-md')).toBe(getRadiusVariables('md')['--ai-radius-md']);
    expect(rootVar('--ai-shadow-md')).toBe(getShadowVariables('md')['--ai-shadow-md']);
  });

  it('the setters write the named mode table to :root, and none is zero / shadow none', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    for (const step of ['none', ...SIZE5_STEPS] as const) {
      act(() => { result.current.setPaddingMode(step); result.current.setMarginMode(step); result.current.setCornerRadiusMode(step); });
      for (const [k, v] of Object.entries(getPaddingVariables(step))) expect(rootVar(k), `padding ${step} ${k}`).toBe(v);
      for (const [k, v] of Object.entries(getMarginVariables(step))) expect(rootVar(k), `margin ${step} ${k}`).toBe(v);
      for (const [k, v] of Object.entries(getRadiusVariables(step))) expect(rootVar(k), `radius ${step} ${k}`).toBe(v);
    }
    for (const step of ['none', ...SIZE3_STEPS] as const) {
      act(() => { result.current.setShadowMode(step); });
      for (const [k, v] of Object.entries(getShadowVariables(step))) expect(rootVar(k), `shadow ${step} ${k}`).toBe(v);
    }
  });
});

describe('responsive mode configs still work with the new value sets (ruling 6)', () => {
  // #1308 A10: the tiers are `@media` blocks of the root sheet, after its base rule.
  const atWidth = (css: string, width: number) =>
    [...css.matchAll(new RegExp(`@media \\(min-width: ${width}px\\) \\{\\s*:where\\(:root\\) \\{([^}]*)\\}`, 'g'))].map((m) => m[1]).join('\n');

  it('SSR: a responsive padding config puts its base in the root rule and its tiers in @media blocks built from the tier modes', () => {
    const css = computeServerThemeCSS({ paddingMode: { base: 'md', md: 'lg', lg: 'xl' } } as never).rootVariablesCSS;
    const padding = (mode: 'md' | 'lg' | 'xl') => `--ai-padding-md: ${getPaddingVariables(mode)['--ai-padding-md']};`;
    expect(css.slice(0, css.indexOf('@media'))).toContain(padding('md'));
    expect(atWidth(css, 768)).toContain(padding('lg'));
    expect(atWidth(css, 1024)).toContain(padding('xl'));
  });

  it('a legacy tier value falls back to md for that tier, without throwing', () => {
    const legacy = computeServerThemeCSS({ cornerRadiusMode: { base: 'md', lg: 'pill' } } as never);
    const md = computeServerThemeCSS({ cornerRadiusMode: { base: 'md', lg: 'md' } } as never);
    expect(legacy.rootVariablesCSS).toBe(md.rootVariablesCSS);
  });

  it('ThemeProvider injects the root stylesheet with the tier values', () => {
    render(
      <ThemeProvider initialParameters={{ marginMode: { base: 'md', xl: 'xs' } } as never}>
        <div>x</div>
      </ThemeProvider>,
    );
    const el = document.getElementById(TOOLCRIB_ROOT_STYLE_ID);
    expect(el).not.toBeNull();
    expect(atWidth(el!.textContent!, 1280)).toContain(`--ai-margin-md: ${getMarginVariables('xs')['--ai-margin-md']};`);
  });
});

describe('SSR output (ruling 8, LAWS.md T33)', () => {
  it('rootVariablesCSS carries the md tables and the ratio variable at the default', () => {
    const vars = parseRootVars(computeServerThemeCSS().rootVariablesCSS);
    for (const t of [getPaddingVariables('md'), getMarginVariables('md'), getRadiusVariables('md'), getShadowVariables('md')]) {
      for (const [k, v] of Object.entries(t)) expect(vars[k], k).toBe(v);
    }
    expect(vars['--ai-space-x-ratio']).toBe('2');
  });

  it('no mode declaration carries a literal rem, and every declaration is inert', () => {
    for (const step of ['none', ...SIZE5_STEPS] as const) {
      const css = computeServerThemeCSS({ paddingMode: step, marginMode: step, cornerRadiusMode: step, shadowMode: step === 'xs' || step === 'xl' ? 'md' : step } as never).rootVariablesCSS;
      const lines = rootSheetDeclarationLines(css);
      for (const line of lines) expect(line, step).toMatch(/^ {2}--[\w-]+: [^;{}<>]*;$/);
      // --ai-radius-full is a kind (always fully round), exempt by name from the no-literal check (#1246)
      const full = lines.filter((l) => /--ai-radius-full:/.test(l));
      expect(full, step).toEqual(['  --ai-radius-full: 999rem;']);
      // --ai-shadow-hover is the hover interaction token, not a shadow ladder step, so it is exempt from the rem check too.
      for (const line of lines.filter((l) => /--ai-(padding|margin|radius|shadow)-/.test(l) && !/--ai-radius-full:/.test(l) && !/--ai-shadow-hover:/.test(l))) {
        expect(line, `${step}: ${line}`).not.toMatch(/\d\s*rem\b/);
      }
    }
  });

  it('legacy mode names produce the same server output as md', () => {
    const legacy = computeServerThemeCSS({ paddingMode: 'compact', marginMode: 'spacious', cornerRadiusMode: 'pill', shadowMode: 'glass' } as never);
    const md = computeServerThemeCSS({ paddingMode: 'md', marginMode: 'md', cornerRadiusMode: 'md', shadowMode: 'md' } as never);
    expect(legacy.rootVariablesCSS).toBe(md.rootVariablesCSS);
  });

  it('server and client agree on every mode variable for every ladder step', () => {
    for (const step of SIZE5_STEPS) {
      const server = parseRootVars(computeServerThemeCSS({ paddingMode: step, marginMode: step, cornerRadiusMode: step } as never).rootVariablesCSS);
      const { unmount } = render(
        <ThemeProvider initialParameters={{ paddingMode: step, marginMode: step, cornerRadiusMode: step }}><div>x</div></ThemeProvider>,
      );
      for (const t of [getPaddingVariables(step), getMarginVariables(step), getRadiusVariables(step)]) {
        for (const k of Object.keys(t)) expect(rootVar(k), `${step} ${k}`).toBe(server[k]);
      }
      unmount();
      document.documentElement.removeAttribute('style');
    }
  });
});

describe('CSP: the mode migration adds no un-nonced style (ruling 8)', () => {
  it('the nonce still reaches the scale style, and the modes add no style attribute anywhere', () => {
    const { container } = render(
      <ThemeProvider nonce="n-1206" initialParameters={{ paddingMode: 'lg', shadowMode: 'sm' }}><div>x</div></ThemeProvider>,
    );
    expect(document.getElementById(TOOLCRIB_SCALE_STYLE_ID)!.nonce).toBe('n-1206');
    expect(container.querySelectorAll('[style]')).toHaveLength(0);
    expect(document.querySelectorAll('style[style]')).toHaveLength(0);
  });

  it('changing modes at runtime creates no style element and leaves every existing nonce as it was', () => {
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }) => <ThemeProvider nonce="n-1206">{children}</ThemeProvider>,
    });
    const snap = () => [...document.querySelectorAll<HTMLStyleElement>('style')].map((s) => `${s.id}|${s.nonce}`).sort();
    const before = snap();
    act(() => { result.current.setPaddingMode('xl'); result.current.setShadowMode('lg'); result.current.setCornerRadiusMode('none'); });
    expect(snap()).toEqual(before);
  });
});
