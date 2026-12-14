/**
 * Step 2 of #1308, brief F3: Carousel autoplay follows the root `--ai-motion-on`, whatever changes it.
 *
 * Oracles (contract F3, A10, WCAG 2.3.3): while `autoplay` is on, rotation stops within one commit of the root
 * `--ai-motion-on` becoming `0`, and starts again when it becomes `1` again, unless the user stopped or paused it. The
 * causes are the OS `prefers-reduced-motion` setting under `reducedMotion: 'auto'`, and a runtime theme change to
 * `reducedMotion: 'always'` or preset `none`. Related law: T26 (`always` and preset `none` are the zero form).
 *
 * Seams (test-author):
 *  - Rotation is observed only as calls to the mocked embla instance's `scrollNext` under fake timers (the mock of
 *    `Carousel.test.tsx`: jsdom has no layout, so embla cannot run).
 *  - jsdom does not evaluate `@media`, so `getComputedStyle` is stubbed for the ONE property `--ai-motion-on`. Its
 *    value is not scripted by the test: it is the cascade (`testUtils/factors.ts`, written from Media Queries 4 and
 *    Cascade 4) of the root sheet text the real `ThemeProvider` has in the document, at the OS setting of the stubbed
 *    `matchMedia`. So it follows both the theme and the OS. Every other property is jsdom's own.
 *  - The theme is changed only through `useTheme().setSliceState`.
 */
import { useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { Carousel } from '../components/Carousel/Carousel';
import { ThemeProvider, useTheme, TOOLCRIB_ROOT_STYLE_ID, type ThemeContextType } from '../theme/themeContext';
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

// ---- the OS setting ----------------------------------------------------------------------------------------------
let osReduce = false;
type Listener = (e: { matches: boolean; media: string }) => void;
let queries: Array<{ media: string; listeners: Set<Listener>; matches: () => boolean }> = [];

function stubMatchMedia(q: string) {
  const matches = () => {
    if (!q.includes('prefers-reduced-motion')) return false;
    return q.includes('no-preference') ? !osReduce : osReduce;
  };
  const entry = { media: q, listeners: new Set<Listener>(), matches };
  queries.push(entry);
  return {
    get matches() {
      return matches();
    },
    media: q,
    onchange: null,
    addEventListener: (_: string, cb: Listener) => void entry.listeners.add(cb),
    removeEventListener: (_: string, cb: Listener) => void entry.listeners.delete(cb),
    addListener: (cb: Listener) => void entry.listeners.add(cb),
    removeListener: (cb: Listener) => void entry.listeners.delete(cb),
    dispatchEvent: () => false,
  };
}

async function setOS(reduce: boolean) {
  await act(async () => {
    const before = queries.map((q) => q.matches());
    osReduce = reduce;
    queries.forEach((q, i) => {
      if (q.matches() !== before[i]) q.listeners.forEach((cb) => cb({ matches: q.matches(), media: q.media }));
    });
  });
}

// ---- the computed value ------------------------------------------------------------------------------------------
/** The root `--ai-motion-on` a browser would compute now. Throws with no root sheet or no declaration. */
function computedMotionOn(): string {
  const sheets = [...document.querySelectorAll(`style[id="${TOOLCRIB_ROOT_STYLE_ID}"]`)].map((s) => s.textContent ?? '');
  if (sheets.length === 0) throw new Error('no root sheet in the document');
  const value = cascadeAt(sheets, { W: 'base', R: osReduce ? 'reduce' : 'no-preference', F: 'none' })['--ai-motion-on'];
  if (value === undefined) throw new Error('the root sheet does not declare --ai-motion-on');
  return value;
}

/** What the component is told: the same call a component makes, through the stub. */
const readByComponent = () => getComputedStyle(document.documentElement).getPropertyValue('--ai-motion-on');

function stubComputedStyle() {
  const views = new Set<Window & typeof globalThis>([window, document.defaultView!]);
  for (const view of views) {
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

// ---- the theme ---------------------------------------------------------------------------------------------------
const held: { current?: ThemeContextType } = {};
function Probe() {
  const theme = useTheme();
  useLayoutEffect(() => {
    held.current = theme;
  });
  return null;
}
const motionPatch = (m: Partial<MotionState>) => ({ motion: setTo(motionState(m)) }) as never;

async function setMotion(m: Partial<MotionState>) {
  await act(async () => {
    if (!held.current) throw new Error('Probe has not committed');
    held.current.setSliceState('animation', motionPatch(m));
  });
}

const DELAY = 1000;
const slides = [
  { id: 's1', content: <span>Slide 1</span> },
  { id: 's2', content: <span>Slide 2</span> },
  { id: 's3', content: <span>Slide 3</span> },
];

async function mount(m: Partial<MotionState>) {
  const { container } = render(
    <ThemeProvider initialSliceStates={{ animation: motionPatch(m) } as never}>
      <Probe />
      <div data-testid="host">
        <Carousel slides={slides} autoplay={{ delayMs: DELAY }} />
      </div>
    </ThemeProvider>,
  );
  await act(async () => {});
  const carousel = container.querySelector('[data-testid="host"]')?.firstElementChild as HTMLElement | null;
  if (!carousel) throw new Error('the Carousel did not render');
  return carousel;
}

/** The number of automatic advances in the next `intervals` autoplay intervals. */
function advancesIn(intervals: number): number {
  embla.scrollNext.mockClear();
  act(() => {
    vi.advanceTimersByTime(intervals * DELAY);
  });
  return embla.scrollNext.mock.calls.length;
}

const expectStopped = (why: string) => expect(advancesIn(5), why).toBe(0);
/** Rotating at its own pace: a restart may cost the first tick; a second timer would double the count. */
const expectRotating = (why: string) => {
  const n = advancesIn(3);
  expect(n, why).toBeGreaterThanOrEqual(2);
  expect(n, why).toBeLessThanOrEqual(3);
};

const origMatchMedia = window.matchMedia;

beforeEach(() => {
  osReduce = false;
  queries = [];
  held.current = undefined;
  embla.scrollNext.mockClear();
  window.matchMedia = stubMatchMedia as never;
  stubComputedStyle();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.matchMedia = origMatchMedia;
});

/** Runtime theme changes that make `--ai-motion-on` 0, each from a theme under which it is 1. */
const THEME_OFF: Array<[string, Partial<MotionState>]> = [
  ["reducedMotion 'always'", { reducedMotion: 'always' }],
  ["preset 'none'", { preset: 'none', reducedMotion: 'never' }],
];

describe('F3 the seam: the stubbed computed value follows the theme and the OS', () => {
  it.each(THEME_OFF)('%s makes it 0, and back again makes it 1', async (_name, off) => {
    await mount({ reducedMotion: 'never' });
    expect(readByComponent()).toBe('1');
    await setMotion(off);
    expect(readByComponent()).toBe('0');
    await setMotion({ reducedMotion: 'never' });
    expect(readByComponent()).toBe('1');
  });

  it("the OS setting changes it under 'auto' only", async () => {
    await mount({ reducedMotion: 'auto' });
    await setOS(true);
    expect(readByComponent()).toBe('0');
    await setMotion({ reducedMotion: 'never' });
    expect(readByComponent()).toBe('1');
  });
});

describe('F3 a runtime theme change stops and resumes rotation', () => {
  it.each(THEME_OFF)('%s stops it, and undoing that starts it again', async (_name, off) => {
    await mount({ reducedMotion: 'never' });
    expectRotating('before the change');
    await setMotion(off);
    expectStopped('motion is off');
    await setMotion({ reducedMotion: 'never' });
    expectRotating('motion is on again');
  });

  it.each<[string, Partial<MotionState>, boolean]>([
    ["reducedMotion 'always'", { reducedMotion: 'always' }, false],
    ["preset 'none'", { preset: 'none', reducedMotion: 'never' }, false],
    ["'auto' with the OS set to reduce", { reducedMotion: 'auto' }, true],
  ])('mounted with motion off (%s), it starts when the theme turns motion on', async (_name, off, reduce) => {
    osReduce = reduce;
    await mount(off);
    expectStopped('mounted with motion off');
    await setMotion({ reducedMotion: 'never' });
    expectRotating('the theme turned motion on');
  });

  it('rotation the user stopped stays stopped when the theme turns motion off and on', async () => {
    await mount({ reducedMotion: 'never' });
    fireEvent.click(screen.getByLabelText('Stop slide rotation'));
    expectStopped('the user stopped it');
    await setMotion({ reducedMotion: 'always' });
    expectStopped('motion is off');
    await setMotion({ reducedMotion: 'never' });
    expectStopped('motion is on again, but the user stopped it');
  });

  it('rotation paused under the pointer stays paused when the theme turns motion off and on', async () => {
    const carousel = await mount({ reducedMotion: 'never' });
    fireEvent.mouseEnter(carousel);
    expectStopped('the pointer is over it');
    await setMotion({ reducedMotion: 'always' });
    await setMotion({ reducedMotion: 'never' });
    expectStopped('motion is on again, but the pointer is still over it');
    fireEvent.mouseLeave(carousel);
    expectRotating('the pointer left');
  });
});

describe('F3 the OS setting stops and resumes rotation', () => {
  it("under 'auto', reduce stops it and no-preference starts it again", async () => {
    await mount({ reducedMotion: 'auto' });
    expectRotating('before the change');
    await setOS(true);
    expectStopped('the OS asks to reduce motion');
    await setOS(false);
    expectRotating('the OS no longer asks');
  });

  it("control: under 'never', the OS asking to reduce leaves it rotating", async () => {
    await mount({ reducedMotion: 'never' });
    expectRotating('before the change');
    await setOS(true);
    expectRotating("'never' ignores the OS");
  });
});

/**
 * F4: under `<ThemeProvider targetDocument={frame}>` a Carousel rendered into that document follows the
 * `--ai-motion-on` of THAT document, and the OS setting of that document's window, not the host's.
 *
 * Further seams:
 *  - The frame is a real same-origin iframe, so it has its own window. The Carousel is portalled into it from the host
 *    React tree.
 *  - The stubbed `--ai-motion-on` of an element is the cascade of the root sheet in the element's OWN document at that
 *    document's window's OS setting, and `''` where that document has no root sheet (an undeclared custom property).
 *    The host document has none. Which window's `getComputedStyle` is asked makes no difference, as in a browser.
 *  - Each window has its own stubbed `matchMedia` setting. A browser would give both the same answer; they differ here
 *    only so that a read of the wrong window shows.
 *  - The frame's timers are forwarded to the faked global ones, so either may drive the rotation.
 */
describe('F4 a Carousel in a targetDocument follows that document', () => {
  type Matcher = ReturnType<typeof stubMatchMedia>;
  let frame: HTMLIFrameElement;
  let frameDoc: Document;
  let frameWin: Window & typeof globalThis;
  let frameReduce = false;
  let frameQueries: Array<{ media: string; listeners: Set<Listener>; matches: () => boolean }> = [];

  function frameMatchMedia(q: string): Matcher {
    const matches = () => {
      if (!q.includes('prefers-reduced-motion')) return false;
      return q.includes('no-preference') ? !frameReduce : frameReduce;
    };
    const entry = { media: q, listeners: new Set<Listener>(), matches };
    frameQueries.push(entry);
    return {
      get matches() {
        return matches();
      },
      media: q,
      onchange: null,
      addEventListener: (_: string, cb: Listener) => void entry.listeners.add(cb),
      removeEventListener: (_: string, cb: Listener) => void entry.listeners.delete(cb),
      addListener: (cb: Listener) => void entry.listeners.add(cb),
      removeListener: (cb: Listener) => void entry.listeners.delete(cb),
      dispatchEvent: () => false,
    };
  }

  async function setFrameOS(reduce: boolean) {
    await act(async () => {
      const before = frameQueries.map((q) => q.matches());
      frameReduce = reduce;
      frameQueries.forEach((q, i) => {
        if (q.matches() !== before[i]) q.listeners.forEach((cb) => cb({ matches: q.matches(), media: q.media }));
      });
    });
  }

  function motionOnIn(doc: Document): string {
    const sheets = [...doc.querySelectorAll(`style[id="${TOOLCRIB_ROOT_STYLE_ID}"]`)].map((s) => s.textContent ?? '');
    if (sheets.length === 0) return '';
    const reduce = doc === frameDoc ? frameReduce : osReduce;
    const value = cascadeAt(sheets, { W: 'base', R: reduce ? 'reduce' : 'no-preference', F: 'none' })['--ai-motion-on'];
    if (value === undefined) throw new Error('the root sheet does not declare --ai-motion-on');
    return value;
  }

  const readIn = (doc: Document) =>
    doc.defaultView!.getComputedStyle(doc.documentElement).getPropertyValue('--ai-motion-on');

  beforeEach(() => {
    vi.restoreAllMocks();
    document.querySelectorAll(`style[id="${TOOLCRIB_ROOT_STYLE_ID}"]`).forEach((s) => s.remove());
    frameReduce = false;
    frameQueries = [];
    frame = document.createElement('iframe');
    document.body.appendChild(frame);
    frameDoc = frame.contentDocument!;
    frameWin = frame.contentWindow as Window & typeof globalThis;
    if (!frameDoc || !frameWin || frameDoc.defaultView !== frameWin) throw new Error('the iframe has no window');
    frameWin.matchMedia = frameMatchMedia as never;
    Object.assign(frameWin, {
      setTimeout: (...a: Parameters<typeof setTimeout>) => globalThis.setTimeout(...a),
      clearTimeout: (id: Parameters<typeof clearTimeout>[0]) => globalThis.clearTimeout(id),
      setInterval: (...a: Parameters<typeof setInterval>) => globalThis.setInterval(...a),
      clearInterval: (id: Parameters<typeof clearInterval>[0]) => globalThis.clearInterval(id),
    });
    for (const view of new Set<Window & typeof globalThis>([window, document.defaultView!, frameWin])) {
      const original = view.getComputedStyle;
      vi.spyOn(view, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) => {
        const real = original.call(view, el, pseudo);
        return new Proxy(real, {
          get(target, prop) {
            if (prop === 'getPropertyValue') {
              return (name: string) =>
                name === '--ai-motion-on' ? motionOnIn(el.ownerDocument) : target.getPropertyValue(name);
            }
            const v = Reflect.get(target, prop, target);
            return typeof v === 'function' ? v.bind(target) : v;
          },
        });
      });
    }
  });

  afterEach(() => {
    cleanup();
    frame.remove();
  });

  async function mountInFrame(m: Partial<MotionState>) {
    const host = frameDoc.createElement('div');
    frameDoc.body.appendChild(host);
    render(
      <ThemeProvider targetDocument={frameDoc} initialSliceStates={{ animation: motionPatch(m) } as never}>
        <Probe />
        {createPortal(<Carousel slides={slides} autoplay={{ delayMs: DELAY }} />, host)}
      </ThemeProvider>,
    );
    await act(async () => {});
    if (!host.firstElementChild) throw new Error('the Carousel did not render into the frame');
  }

  /** `[name, theme, frame OS asks to reduce]` under which the frame's `--ai-motion-on` is 0. */
  const FRAME_OFF: Array<[string, Partial<MotionState>, boolean]> = [
    ...THEME_OFF.map(([name, m]): [string, Partial<MotionState>, boolean] => [name, m, false]),
    ["'auto' with the frame's OS set to reduce", { reducedMotion: 'auto' }, true],
  ];

  it.each(FRAME_OFF)('the seam: %s is 0 in the frame and undeclared in the host', async (_name, m, reduce) => {
    frameReduce = reduce;
    await mountInFrame(m);
    expect(readIn(frameDoc)).toBe('0');
    expect(readIn(document)).toBe('');
  });

  it.each(FRAME_OFF)('mounted with motion off (%s), it does not rotate', async (_name, m, reduce) => {
    frameReduce = reduce;
    await mountInFrame(m);
    expectStopped("the frame's --ai-motion-on is 0");
  });

  it.each<[string, Partial<MotionState>]>([
    ["'never'", { reducedMotion: 'never' }],
    ["'auto' with no OS request", { reducedMotion: 'auto' }],
  ])('control: with motion on (%s), it rotates', async (_name, m) => {
    await mountInFrame(m);
    expect(readIn(frameDoc)).toBe('1');
    expectRotating("the frame's --ai-motion-on is 1");
  });

  it("control: under 'auto' only the host window asking to reduce leaves it rotating", async () => {
    osReduce = true;
    await mountInFrame({ reducedMotion: 'auto' });
    expectRotating("the frame's window does not ask");
  });

  it.each(THEME_OFF)('a runtime change to %s stops it, and undoing that starts it again', async (_name, off) => {
    await mountInFrame({ reducedMotion: 'never' });
    expectRotating('before the change');
    await setMotion(off);
    expectStopped('motion is off in the frame');
    await setMotion({ reducedMotion: 'never' });
    expectRotating('motion is on again');
  });

  it("under 'auto', the OS setting of the frame's window stops it and starts it again", async () => {
    await mountInFrame({ reducedMotion: 'auto' });
    expectRotating('before the change');
    await setFrameOS(true);
    expectStopped("the frame's window asks to reduce motion");
    await setFrameOS(false);
    expectRotating("the frame's window no longer asks");
  });
});
