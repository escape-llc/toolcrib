/**
 * LAWS.md T106 (theme swap: a theme change starts no transition; the cross-fade is instant without View Transitions or
 * under reduced motion).
 * Step 2 of #1308, motion domain: the theme swap (contract M4, M5, A5), unit level in jsdom.
 *
 * Oracles (contract text, A5): a change of the root sheet text sets `data-ai-theme-swap` on <html> in a layout effect
 * (so before paint), and a double requestAnimationFrame removes it; a second swap while one is pending restarts the
 * double rAF and only the latest removes the attribute; the server and the first client render (hydration) are not a
 * swap; with `crossFade` on, `document.startViewTransition` present and motion allowed, the swap commits INSIDE the
 * transition callback; with no API or with reduced motion (`'always'`, preset `none`, `'auto'` + OS reduce) it does not
 * go through it and is the instant swap.
 *
 * API choices (test-author, step 2): none beyond the contract. The swap is observed only through the attribute on
 * `document.documentElement`, the root sheet's text (`#toolcrib-root-variables`), the public setters of `useTheme()`,
 * and the global `requestAnimationFrame`/`matchMedia`/`document.startViewTransition` seams (stubbed here). The test
 * drives frames by hand, so it never sleeps.
 */
import { useLayoutEffect } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { ThemeProvider, useTheme, TOOLCRIB_ROOT_STYLE_ID, type ThemeContextType } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { requireSheet } from './testUtils/documentStyles';
import { motionState, type MotionState } from './testUtils/motionSlice';

const ATTR = 'data-ai-theme-swap';
const root = () => document.documentElement;

const held: { current?: ThemeContextType } = {};
/** The live theme API, as of the last commit. */
const live = (): ThemeContextType => {
  if (!held.current) throw new Error('Probe has not committed');
  return held.current;
};
function Probe() {
  const t = useTheme();
  useLayoutEffect(() => {
    held.current = t;
  });
  return null;
}
const rootText = () => requireSheet(document, TOOLCRIB_ROOT_STYLE_ID).textContent ?? '';
const slices = (m: Partial<MotionState>) => ({ animation: { motion: setTo(motionState(m)) } }) as never;
const mount = (m: Partial<MotionState> = {}) =>
  render(
    <ThemeProvider initialSliceStates={slices(m)}>
      <Probe />
    </ThemeProvider>,
  );
const flipDark = () => act(() => live().setDarkMode(!live().parameters.isDarkMode));

// ---- seams -------------------------------------------------------------------------------------------------------
let frames: Map<number, FrameRequestCallback>;
let nextId: number;
/** Runs the callbacks queued so far, once (callbacks they queue wait for the next call): one animation frame. */
const frame = () => {
  const batch = [...frames];
  frames.clear();
  act(() => batch.forEach(([, cb]) => cb(0)));
};
const origMatchMedia = window.matchMedia;

function setReducedOS(reduce: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: q.includes('prefers-reduced-motion') ? reduce : false,
    media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as never;
}

function stubViewTransition() {
  const seen: Array<{ before: string; after: string }> = [];
  const fn = vi.fn((cb: () => void) => {
    const before = rootText();
    cb();
    seen.push({ before, after: rootText() });
    return { finished: Promise.resolve(), ready: Promise.resolve(), updateCallbackDone: Promise.resolve(), skipTransition() {} };
  });
  Object.defineProperty(document, 'startViewTransition', { configurable: true, writable: true, value: fn });
  return { fn, seen };
}

beforeEach(() => {
  frames = new Map();
  nextId = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.set(++nextId, cb);
    return nextId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  root().removeAttribute(ATTR);
  setReducedOS(false);
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.matchMedia = origMatchMedia;
  delete (document as { startViewTransition?: unknown }).startViewTransition;
  root().removeAttribute(ATTR);
});

describe('A5 swap attribute (M4)', () => {
  it('the first render is not a swap: no attribute, then none after any number of frames', () => {
    mount();
    expect(root().hasAttribute(ATTR)).toBe(false);
    for (let i = 0; i < 4; i++) {
      frame();
      expect(root().hasAttribute(ATTR), `after frame ${i + 1}`).toBe(false);
    }
  });

  it('hydration is not a swap', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let html: string;
    try {
      html = renderToString(<ThemeProvider initialSliceStates={slices({})}><Probe /></ThemeProvider>);
    } finally {
      spy.mockRestore();
    }
    expect(html).toContain(TOOLCRIB_ROOT_STYLE_ID);
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
    let hydrated: ReturnType<typeof hydrateRoot> | undefined;
    act(() => {
      hydrated = hydrateRoot(container, <ThemeProvider initialSliceStates={slices({})}><Probe /></ThemeProvider>);
    });
    expect(root().hasAttribute(ATTR)).toBe(false);
    for (let i = 0; i < 3; i++) frame();
    expect(root().hasAttribute(ATTR)).toBe(false);
    act(() => hydrated?.unmount());
    container.remove();
  });

  it('a change of the root sheet sets the attribute before paint (in the same commit) and removes it after two frames', () => {
    mount();
    const before = rootText();
    flipDark();
    expect(rootText(), 'the dark toggle changed the root sheet').not.toBe(before);
    expect(root().getAttribute(ATTR), 'set synchronously, no frame has run').not.toBeNull();
    frame();
    expect(root().hasAttribute(ATTR), 'still set after one frame').toBe(true);
    frame();
    expect(root().hasAttribute(ATTR), 'removed after two frames').toBe(false);
  });

  it('any root-sheet change counts, not only dark mode (a base colour edit)', () => {
    mount();
    act(() => live().setBaseColor({ h: 123, s: 50, v: 50 }));
    expect(root().hasAttribute(ATTR)).toBe(true);
    frame();
    frame();
    expect(root().hasAttribute(ATTR)).toBe(false);
  });

  it('a second change while one is pending extends the window: only the latest removes the attribute', () => {
    mount();
    flipDark();
    frame(); // swap 1 is one frame from done
    flipDark(); // swap 2 restarts the double rAF
    frame(); // swap 1's second frame would run here
    expect(root().hasAttribute(ATTR), 'the first swap\'s timer must not end the second swap').toBe(true);
    frame();
    expect(root().hasAttribute(ATTR), 'two frames after the second swap').toBe(false);
  });

  it('a re-render that leaves the root sheet text unchanged is not a swap', () => {
    const { rerender } = mount();
    act(() => live().setDarkMode(live().parameters.isDarkMode));
    expect(root().hasAttribute(ATTR), 'same value').toBe(false);
    rerender(
      <ThemeProvider initialSliceStates={slices({})}>
        <Probe />
        <span>unrelated</span>
      </ThemeProvider>,
    );
    expect(root().hasAttribute(ATTR), 'unrelated re-render').toBe(false);
  });
});

describe('M5/A5 cross-fade', () => {
  it('with crossFade on and the API present, the swap commits inside the transition callback', () => {
    const { fn, seen } = stubViewTransition();
    mount({ crossFade: true, reducedMotion: 'never' });
    const original = rootText();
    flipDark();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(seen[0].before, 'the sheet is still the old one when the callback starts').toBe(original);
    expect(seen[0].after, 'and is the new one when it returns (flushSync)').not.toBe(original);
    expect(rootText()).toBe(seen[0].after);
    flipDark();
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('with crossFade off (the default) the API is not used, and the swap is the instant one', () => {
    const { fn } = stubViewTransition();
    mount({ crossFade: false });
    const original = rootText();
    flipDark();
    expect(fn).not.toHaveBeenCalled();
    expect(rootText()).not.toBe(original);
    expect(root().hasAttribute(ATTR)).toBe(true);
  });

  it('with no API the swap is the instant one, and does not throw', () => {
    expect((document as { startViewTransition?: unknown }).startViewTransition).toBeUndefined();
    mount({ crossFade: true });
    const original = rootText();
    flipDark();
    expect(rootText()).not.toBe(original);
    expect(root().hasAttribute(ATTR)).toBe(true);
  });

  it.each([
    ['reducedMotion always', { reducedMotion: 'always' as const }, false],
    ['preset none', { preset: 'none' as const, reducedMotion: 'never' as const }, false],
    ['auto with the OS set to reduce', { reducedMotion: 'auto' as const }, true],
  ])('under reduced motion (%s) it does not go through the API', (_name, motion, osReduce) => {
    setReducedOS(osReduce);
    const { fn } = stubViewTransition();
    mount({ crossFade: true, ...motion });
    const original = rootText();
    flipDark();
    expect(fn).not.toHaveBeenCalled();
    expect(rootText()).not.toBe(original);
    expect(root().hasAttribute(ATTR)).toBe(true);
  });

  it('auto with the OS NOT set to reduce does go through the API (so the reduced cases above are not a dead path)', () => {
    setReducedOS(false);
    const { fn } = stubViewTransition();
    mount({ crossFade: true, reducedMotion: 'auto' });
    flipDark();
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
