/**
 * LAWS.md T112 (autoplay is not armed before the motion preference is known).
 * Step 3 of #1308, law L-armed (contract, ruling R5).
 *
 * In a `Carousel` with `autoplay`, until the motion preference has been read, autoplay is not running: no autoplay
 * timer is created and the slide region is `aria-live="polite"`. After the read, behaviour is unchanged. The rotation
 * control renders while the preference is unknown. A stopped or paused carousel stays `polite`.
 *
 * Sources outside the code: WCAG 2.3.3; WAI-ARIA APG carousel pattern (`aria-live` is `off` only while rotating);
 * owner ruling R5 (the place that counts for "no timer" is jsdom with a mocked embla that returns its API on the
 * first commit).
 *
 * Seams (test-author):
 *  - The embla mock returns its API on the first commit.
 *  - An "autoplay timer" is a `setInterval` with the autoplay delay; the delay is a value nothing else uses.
 *  - "Before the read" is observed by recording every value `aria-live` ever has in the document: with motion off the
 *    read can only answer "off the motion", so `off` must never appear.
 *  - jsdom does not evaluate `@media`, so `--ai-motion-on` is stubbed as the cascade of the root sheet in the
 *    document at the stubbed OS setting (the seam of `carousel.motion.law.test.tsx`).
 */
import { StrictMode } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { Carousel } from '../components/Carousel/Carousel';
import { ThemeProvider, TOOLCRIB_ROOT_STYLE_ID } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { cascadeAt } from './testUtils/factors';
import { motionState, type MotionState } from './testUtils/motionSlice';

const embla = vi.hoisted(() => {
  const scrollNext = vi.fn();
  const api = {
    selectedScrollSnap: () => 0,
    canScrollPrev: () => false,
    canScrollNext: () => true,
    scrollSnapList: () => [0, 1, 2],
    scrollNext,
    scrollPrev: () => {},
    scrollTo: () => {},
    on: () => {},
    off: () => {},
  };
  return { api, scrollNext };
});

vi.mock('embla-carousel-react', () => ({
  default: () => [() => {}, embla.api],
}));

const DELAY = 4321;
const slides = [
  { id: 's1', content: <span>Slide 1</span> },
  { id: 's2', content: <span>Slide 2</span> },
  { id: 's3', content: <span>Slide 3</span> },
];

let osReduce = false;
const origMatchMedia = window.matchMedia;

function stubMatchMedia(q: string) {
  return {
    get matches() {
      if (!q.includes('prefers-reduced-motion')) return false;
      return q.includes('no-preference') ? !osReduce : osReduce;
    },
    media: q,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  };
}

/** The root `--ai-motion-on` a browser would compute. Throws with no root sheet or no declaration. */
function computedMotionOn(): string {
  const sheets = [...document.querySelectorAll(`style[id="${TOOLCRIB_ROOT_STYLE_ID}"]`)].map((s) => s.textContent ?? '');
  if (sheets.length === 0) throw new Error('no root sheet in the document');
  const value = cascadeAt(sheets, { W: 'base', R: osReduce ? 'reduce' : 'no-preference', F: 'none' })['--ai-motion-on'];
  if (value === undefined) throw new Error('the root sheet does not declare --ai-motion-on');
  return value;
}

const views = () => new Set<Window & typeof globalThis>([window, document.defaultView!]);

function stubComputedStyle() {
  for (const view of views()) {
    const original = view.getComputedStyle;
    vi.spyOn(view, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) => {
      const real = original.call(view, el, pseudo);
      return new Proxy(real, {
        get(target, prop) {
          if (prop === 'getPropertyValue') {
            return (name: string) => (name === '--ai-motion-on' ? computedMotionOn() : target.getPropertyValue(name));
          }
          const v = Reflect.get(target, prop, target);
          return typeof v === 'function' ? v.bind(target) : v;
        },
      });
    });
  }
}

/** Every autoplay timer created, and those not yet cleared. */
let created: unknown[] = [];
let live = new Set<unknown>();

/** Installed over the fake timers, so it sees every call whichever view the component asks. */
function countTimers() {
  for (const view of views()) {
    const set = view.setInterval.bind(view);
    const clear = view.clearInterval.bind(view);
    vi.spyOn(view, 'setInterval').mockImplementation(((fn: TimerHandler, delay?: number, ...rest: unknown[]) => {
      const id = set(fn, delay, ...(rest as []));
      if (delay === DELAY) {
        created.push(id);
        live.add(id);
      }
      return id;
    }) as typeof view.setInterval);
    vi.spyOn(view, 'clearInterval').mockImplementation(((id: number) => {
      live.delete(id);
      clear(id);
    }) as typeof view.clearInterval);
  }
}

beforeEach(() => {
  osReduce = false;
  created = [];
  live = new Set();
  embla.scrollNext.mockClear();
  window.matchMedia = stubMatchMedia as never;
  stubComputedStyle();
  vi.useFakeTimers();
  countTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.matchMedia = origMatchMedia;
});

const tree = (m: Partial<MotionState>) => (
  <ThemeProvider initialSliceStates={{ animation: { motion: setTo(motionState(m)) } } as never}>
    <Carousel slides={slides} autoplay={{ delayMs: DELAY }} />
  </ThemeProvider>
);

/** The slide region: the `aria-live` element holding the slides. Throws when there is none. */
function slideRegion(root: ParentNode): Element {
  const found = [...root.querySelectorAll('[aria-live]')].filter((el) => el.textContent?.includes('Slide 1'));
  if (found.length !== 1) throw new Error(`expected one aria-live slide region, found ${found.length}`);
  return found[0];
}

/** Every DOM change under body from now on, whether or not the observer's callback has run. */
function record(options: MutationObserverInit) {
  const records: MutationRecord[] = [];
  const observer = new MutationObserver((batch) => void records.push(...batch));
  observer.observe(document.body, { subtree: true, ...options });
  return (): MutationRecord[] => {
    records.push(...observer.takeRecords());
    observer.disconnect();
    return records;
  };
}

/** Records every value any `aria-live` attribute in the body has had, from before the first commit. */
function recordAriaLive() {
  const stop = record({ attributes: true, attributeFilter: ['aria-live'], attributeOldValue: true });
  return (): string[] => {
    const seen = stop().flatMap((r) => (r.oldValue === null ? [] : [r.oldValue]));
    seen.push(slideRegion(document.body).getAttribute('aria-live')!);
    return seen;
  };
}

const ROTATION = 'button[aria-label*="slide rotation" i]';
const holdsRotationControl = (node: Node) =>
  node instanceof Element && (node.matches(ROTATION) || node.querySelector(ROTATION) !== null);

const tick = (intervals: number) =>
  act(() => {
    vi.advanceTimersByTime(intervals * DELAY);
  });

const OFF: Array<[string, Partial<MotionState>, boolean]> = [
  ["reducedMotion 'always'", { reducedMotion: 'always' }, false],
  ["preset 'none'", { preset: 'none', reducedMotion: 'never' }, false],
  ["'auto' with the OS set to reduce", { reducedMotion: 'auto' }, true],
];

describe.each([
  ['', false],
  [' under StrictMode', true],
])('L-armed%s', (_name, strict) => {
  const mount = async (m: Partial<MotionState>) => {
    const out = render(strict ? <StrictMode>{tree(m)}</StrictMode> : tree(m));
    await act(async () => {});
    return out;
  };

  it.each(OFF)('--ai-motion-on 0 (%s): no autoplay timer is ever created', async (_n, m, reduce) => {
    osReduce = reduce;
    await mount(m);
    expect(computedMotionOn()).toBe('0');
    tick(5);
    expect(created, 'autoplay timers created').toHaveLength(0);
    expect(embla.scrollNext).not.toHaveBeenCalled();
  });

  it.each(OFF)('--ai-motion-on 0 (%s): aria-live is polite in every commit', async (_n, m, reduce) => {
    osReduce = reduce;
    const values = recordAriaLive();
    await mount(m);
    tick(5);
    const seen = values();
    expect(seen.filter((v) => v !== 'polite'), `aria-live values: ${seen.join(', ')}`).toEqual([]);
  });

  // After the read, behaviour is as before (today the control is then absent), so what is checked is that the
  // control was in the document at some commit, before the read could answer "off the motion".
  it.each(OFF)('--ai-motion-on 0 (%s): the rotation control renders before the read', async (_n, m, reduce) => {
    osReduce = reduce;
    const stop = record({ childList: true });
    const { container } = await mount(m);
    const removed = stop().flatMap((r) => [...r.removedNodes]);
    expect(holdsRotationControl(container) || removed.some(holdsRotationControl), 'rotation control ever rendered').toBe(true);
  });

  it('--ai-motion-on 1: an autoplay timer is created and the carousel rotates with aria-live off', async () => {
    const { container } = await mount({ reducedMotion: 'never' });
    expect(computedMotionOn()).toBe('1');
    expect(created.length).toBeGreaterThanOrEqual(1);
    expect(live.size, 'live autoplay timers').toBe(1);
    expect(slideRegion(container).getAttribute('aria-live')).toBe('off');
    tick(3);
    expect(embla.scrollNext).toHaveBeenCalledTimes(3);
  });

  it('a carousel the user stopped is polite and has no live timer', async () => {
    const { container } = await mount({ reducedMotion: 'never' });
    fireEvent.click(screen.getByRole('button', { name: /slide rotation/i }));
    expect(slideRegion(container).getAttribute('aria-live')).toBe('polite');
    expect(live.size).toBe(0);
  });

  it('a carousel paused under the pointer is polite and has no live timer', async () => {
    const { container } = await mount({ reducedMotion: 'never' });
    fireEvent.mouseEnter(slideRegion(container));
    expect(slideRegion(container).getAttribute('aria-live')).toBe('polite');
    expect(live.size).toBe(0);
  });
});

describe('L-armed: the server HTML', () => {
  function serverHTML(): HTMLElement {
    vi.stubGlobal('window', undefined);
    vi.stubGlobal('document', undefined);
    let html: string;
    try {
      html = renderToString(tree({ reducedMotion: 'auto' }));
    } finally {
      vi.unstubAllGlobals();
    }
    const host = document.createElement('div');
    host.innerHTML = html;
    return host;
  }

  it('says aria-live="polite"', () => {
    expect(slideRegion(serverHTML()).getAttribute('aria-live')).toBe('polite');
  });

  it('has the rotation control', () => {
    const buttons = [...serverHTML().querySelectorAll('button[aria-label]')].map((b) => b.getAttribute('aria-label'));
    expect(buttons.filter((label) => /slide rotation/i.test(label!))).toHaveLength(1);
  });
});
