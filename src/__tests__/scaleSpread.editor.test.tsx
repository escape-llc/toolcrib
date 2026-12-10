/**
 * Issue #1242, scope item 5 and step 0b ruling 6: the Theme Editor kit control.
 *
 * Oracles: the ruling text.
 *  - a kit select with the six kits in the order default, tight, wide, linear, min, max; `custom`
 *    appears (last, disabled, choosing it does nothing) only while the normalized factors equal
 *    no kit exactly; the display is computed from the normalized factors;
 *  - four sliders, each min/max its band at step 0.05, showing the factor with 2 decimals, each
 *    with an aria-label; every edit (slider or kit) goes through `normalizeStepFactors` before
 *    dispatch; choosing a kit sets all four;
 *  - it sits next to the Scale slider, in the "Density, Spacing & Elevation" section
 *    (the contract's correction: ThemeEditor.tsx, not sliceEditorControls.tsx).
 *
 * The contract names no labels, so controls are found by what they are: the kit select is the
 * combobox whose options are the kit names; the four sliders are the sliders whose ARIA range is
 * a band (aria-valuemin/aria-valuemax of the ruled bands). The step is observed through the
 * keyboard: ArrowRight moves a slider by exactly its step. Option text is compared lower-cased,
 * since the contract fixes the names, not their capitalisation.
 */
import { useEffect } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { ThemeEditor } from '../components/ThemeEditor/ThemeEditor';
import { STEP_BANDS, STEP_KITS, normalizeStepFactors } from '../theme/scale';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as never;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
}

const FOUR = ['xs', 'sm', 'lg', 'xl'] as const;
const KIT_ORDER = ['default', 'tight', 'wide', 'linear', 'min', 'max'];
const four = (n: Record<string, number>) => ({ xs: n.xs, sm: n.sm, lg: n.lg, xl: n.xl });
const rootVar = (n: string) => document.documentElement.style.getPropertyValue(n);

let live: ReturnType<typeof useTheme> | undefined;
const Probe = () => {
  const theme = useTheme();
  // Captured in an effect (not during render) so the lint rule against render-time global writes holds;
  // effects flush inside RTL's render/act, so assertions read the committed theme.
  useEffect(() => {
    live = theme;
  });
  return null;
};

function openSection(initial?: Record<string, unknown>) {
  const utils = render(
    <ThemeProvider initialParameters={initial as never}>
      <Probe />
      <ThemeEditor />
    </ThemeProvider>,
  );
  fireEvent.click(screen.getByText(/Density, Spacing & Elevation/));
  return utils;
}

const clean = (s: string | null) => (s ?? '').replace(/✓\s*$/, '').trim().toLowerCase();

/** Opens a combobox, returns its option elements, leaves the listbox open. */
function openOptions(combo: HTMLElement): HTMLElement[] {
  if (!screen.queryByRole('listbox')) fireEvent.click(combo);
  return within(screen.getByRole('listbox')).getAllByRole('option');
}
function closeListbox() {
  const lb = screen.queryByRole('listbox');
  if (lb) fireEvent.keyDown(lb, { key: 'Escape' });
}

/** The kit select: the combobox that offers the kit names. */
function kitSelect(): HTMLElement {
  for (const combo of screen.getAllByRole('combobox')) {
    const labels = openOptions(combo).map((o) => clean(o.textContent));
    closeListbox();
    if (labels.includes('tight') && labels.includes('wide')) return combo;
  }
  throw new Error('no kit select found among the comboboxes');
}

function bandSlider(step: (typeof FOUR)[number]): HTMLElement {
  const hit = screen.getAllByRole('slider').filter(
    (el) => Number(el.getAttribute('aria-valuemin')) === STEP_BANDS[step].min && Number(el.getAttribute('aria-valuemax')) === STEP_BANDS[step].max,
  );
  expect(hit, `a slider for ${step}'s band`).toHaveLength(1);
  return hit[0];
}
const values = () => FOUR.map((s) => Number(bandSlider(s).getAttribute('aria-valuenow')));

afterEach(() => {
  document.documentElement.removeAttribute('style');
  live = undefined;
});

describe('Theme Editor: the kit select', () => {
  it('offers exactly the six kits in the ruled order (and no custom while the factors match a kit)', () => {
    openSection();
    const options = openOptions(kitSelect());
    expect(options.map((o) => clean(o.textContent))).toEqual(KIT_ORDER);
  });

  it('shows the kit the factors equal: default at first', () => {
    openSection();
    expect(clean(kitSelect().textContent)).toContain('default');
  });

  it.each(KIT_ORDER)('shows %s when the provider starts with that kit', (name) => {
    openSection({ stepFactors: (STEP_KITS as Record<string, unknown>)[name] });
    expect(clean(kitSelect().textContent)).toContain(name);
  });

  it.each(KIT_ORDER.slice(1))('choosing %s sets all four factors (state, sliders and :root)', (name) => {
    openSection();
    const options = openOptions(kitSelect());
    fireEvent.click(options.find((o) => clean(o.textContent) === name)!);
    const kit = (STEP_KITS as Record<string, Record<string, number>>)[name];
    expect(live!.parameters.stepFactors).toEqual(four(kit));
    expect(values()).toEqual(FOUR.map((s) => kit[s]));
    for (const s of FOUR) expect(rootVar(`--ai-scale-${s}`), s).toBe(String(kit[s]));
    expect(clean(kitSelect().textContent)).toContain(name);
  });

  it('choosing a kit then default restores the default kit exactly', () => {
    openSection({ stepFactors: STEP_KITS.max });
    fireEvent.click(openOptions(kitSelect()).find((o) => clean(o.textContent) === 'default')!);
    expect(live!.parameters.stepFactors).toEqual(four(STEP_KITS.default));
  });
});

describe('Theme Editor: custom is a display state, not a stored value', () => {
  const customStart = { xs: 0.35, sm: 0.8, lg: 1.35, xl: 2.45 };

  it('custom is the last option, disabled, and shown as selected, only while the factors match no kit', () => {
    openSection({ stepFactors: customStart });
    const combo = kitSelect();
    expect(clean(combo.textContent)).toContain('custom');
    const options = openOptions(combo);
    expect(options.map((o) => clean(o.textContent))).toEqual([...KIT_ORDER, 'custom']);
    const custom = options[options.length - 1];
    expect(custom.getAttribute('aria-disabled') === 'true' || custom.hasAttribute('data-disabled') || (custom as HTMLButtonElement).disabled).toBe(true);
  });

  it('choosing custom does nothing: no dispatch, factors unchanged', () => {
    openSection({ stepFactors: customStart });
    const before = JSON.stringify(live!.parameters.stepFactors);
    const options = openOptions(kitSelect());
    fireEvent.click(options[options.length - 1]);
    expect(JSON.stringify(live!.parameters.stepFactors)).toBe(before);
    expect(values()).toEqual(FOUR.map((s) => customStart[s]));
  });

  it('nothing stores a kit name: the stored value is only the four numbers', () => {
    openSection();
    fireEvent.click(openOptions(kitSelect()).find((o) => clean(o.textContent) === 'wide')!);
    expect(Object.keys(live!.parameters.stepFactors).sort()).toEqual(['lg', 'sm', 'xl', 'xs']);
    expect(JSON.stringify(live!.parameters)).not.toMatch(/wide/);
  });

  it('moving one slider off a kit turns the display to custom, and moving it back turns it to the kit', () => {
    openSection();
    const xs = bandSlider('xs');
    act(() => xs.focus());
    fireEvent.keyDown(xs, { key: 'ArrowRight' });
    expect(clean(kitSelect().textContent)).toContain('custom');
    fireEvent.keyDown(bandSlider('xs'), { key: 'ArrowLeft' });
    expect(clean(kitSelect().textContent)).toContain('default');
    expect(clean(kitSelect().textContent)).not.toContain('custom');
  });

  it('is computed from the NORMALIZED factors: a garbage initial value that normalizes to a kit shows that kit', () => {
    openSection({ stepFactors: { xs: 9, sm: 'x', lg: null, xl: 0 } });
    expect(clean(kitSelect().textContent)).toContain('default');
    expect(clean(kitSelect().textContent)).not.toContain('custom');
  });

  it('an off-grid initial value that rounds to a kit shows that kit (match is exact on the normalized numbers, no tolerance)', () => {
    openSection({ stepFactors: { xs: 0.52, sm: 0.75, lg: 1.5, xl: 2 } });
    expect(clean(kitSelect().textContent)).toContain('default');
  });
});

describe('Theme Editor: the four band sliders', () => {
  it('there is one slider per band, each with an aria-label, all different from each other and from Scale', () => {
    openSection();
    const labels = FOUR.map((s) => bandSlider(s).getAttribute('aria-label'));
    for (const l of labels) expect((l ?? '').trim().length).toBeGreaterThan(0);
    expect(new Set(labels).size).toBe(4);
    expect(labels).not.toContain('Scale');
  });

  it('start at the default kit values', () => {
    openSection();
    expect(values()).toEqual([0.5, 0.75, 1.5, 2]);
  });

  it('show the factor with 2 decimals', () => {
    openSection();
    for (const t of ['0.50', '0.75', '1.50', '2.00']) {
      expect(screen.queryAllByText(new RegExp(`^${t.replace('.', '\\.')}x?$`)).length, t).toBeGreaterThanOrEqual(1);
    }
  });

  for (const s of FOUR) {
    it(`${s}: ArrowRight adds exactly one grid step (0.05) and ArrowLeft takes it back`, () => {
      openSection();
      const before = STEP_KITS.default[s];
      const el = bandSlider(s);
      act(() => el.focus());
      fireEvent.keyDown(el, { key: 'ArrowRight' });
      expect(Number(bandSlider(s).getAttribute('aria-valuenow'))).toBe(Number((before + 0.05).toFixed(2)));
      fireEvent.keyDown(bandSlider(s), { key: 'ArrowLeft' });
      expect(Number(bandSlider(s).getAttribute('aria-valuenow'))).toBe(before);
    });

    it(`${s}: End goes to the band's max and Home to its min, and no further`, () => {
      openSection();
      const el = bandSlider(s);
      act(() => el.focus());
      fireEvent.keyDown(el, { key: 'End' });
      expect(Number(bandSlider(s).getAttribute('aria-valuenow'))).toBe(STEP_BANDS[s].max);
      fireEvent.keyDown(bandSlider(s), { key: 'ArrowRight' });
      expect(Number(bandSlider(s).getAttribute('aria-valuenow'))).toBe(STEP_BANDS[s].max);
      fireEvent.keyDown(bandSlider(s), { key: 'Home' });
      expect(Number(bandSlider(s).getAttribute('aria-valuenow'))).toBe(STEP_BANDS[s].min);
      fireEvent.keyDown(bandSlider(s), { key: 'ArrowLeft' });
      expect(Number(bandSlider(s).getAttribute('aria-valuenow'))).toBe(STEP_BANDS[s].min);
    });
  }

  it('an edit reaches the theme as a normalized value (no float artefact), and :root', () => {
    openSection();
    const el = bandSlider('xs');
    act(() => el.focus());
    fireEvent.keyDown(el, { key: 'ArrowRight' });
    expect(live!.parameters.stepFactors).toEqual(four(normalizeStepFactors({ ...STEP_KITS.default, xs: 0.55 })));
    expect(live!.parameters.stepFactors.xs).toBe(0.55);
    expect(rootVar('--ai-scale-xs')).toBe('0.55');
    expect(rootVar('--ai-scale-sm')).toBe('0.75');
    expect(rootVar('--ai-scale-md')).toBe('1');
  });

  it('a series of edits keeps every stored factor on the grid and in its band', () => {
    openSection();
    for (const s of FOUR) {
      const el = bandSlider(s);
      act(() => el.focus());
      for (let i = 0; i < 3; i++) fireEvent.keyDown(bandSlider(s), { key: 'ArrowRight' });
    }
    const f = live!.parameters.stepFactors as Record<string, number>;
    for (const s of FOUR) {
      expect(f[s]).toBeGreaterThanOrEqual(STEP_BANDS[s].min);
      expect(f[s]).toBeLessThanOrEqual(STEP_BANDS[s].max);
      expect(Number(f[s].toFixed(2))).toBe(f[s]);
    }
    expect(f).toEqual(four(normalizeStepFactors(f)));
  });

  it('sliders follow a kit chosen in the select, and a change made elsewhere (setStepFactors)', () => {
    openSection();
    act(() => live!.setStepFactors(STEP_KITS.tight));
    expect(values()).toEqual(FOUR.map((s) => STEP_KITS.tight[s]));
    expect(clean(kitSelect().textContent)).toContain('tight');
  });
});
