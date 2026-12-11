/**
 * Issue #1273, C1-C3: `useViewportSize()` at `src/observer/useViewportSize.ts` (API choice made
 * here: no arguments, returns `{ width, height }`).
 *
 * Oracles: contract text C1-C3 and ruling R9; React's `useSyncExternalStore` semantics (the
 * server snapshot is used for the server render and while hydrating; a client-only render reads
 * the client snapshot at once); E27 for "import constructs nothing" (mirrors observer.test.ts's
 * first test); E08 for subscribe-on-mount / unsubscribe-on-unmount.
 *
 * Ambiguity reported to the arbiter: C1 says the hook "is updated from `viewport:resized`" and
 * that the client snapshot is `window.innerWidth/innerHeight`. These tests only emit events
 * whose payload equals the window's size (as the manager does), so both readings pass.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

const realSize = { w: window.innerWidth, h: window.innerHeight };

function setWindowSize(w: number, h: number) {
  Object.defineProperty(window, 'innerWidth', { value: w, configurable: true, writable: true });
  Object.defineProperty(window, 'innerHeight', { value: h, configurable: true, writable: true });
}

beforeEach(() => {
  vi.resetModules();
  setWindowSize(777, 333);
});

afterEach(() => {
  setWindowSize(realSize.w, realSize.h);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const noopObservers = () => {
  const ctor = () => vi.fn(function (this: unknown) { return { observe() {}, unobserve() {}, disconnect() {} }; });
  const RO = ctor();
  const IO = ctor();
  const MO = ctor();
  vi.stubGlobal('ResizeObserver', RO);
  vi.stubGlobal('IntersectionObserver', IO);
  vi.stubGlobal('MutationObserver', MO);
  return { RO, IO, MO };
};

describe('useViewportSize (C1)', () => {
  it('the server render is 0, 0, whatever the window size', async () => {
    noopObservers();
    const { useViewportSize } = await import('../observer/useViewportSize');
    function Probe() {
      const { width, height } = useViewportSize();
      return <span>{`${width}x${height}`}</span>;
    }
    expect(renderToString(<Probe />)).toContain('0x0');
  });

  it('a client-only render has the live size at its first render, not after an effect', async () => {
    noopObservers();
    const { useViewportSize } = await import('../observer/useViewportSize');
    const seen: Array<[number, number]> = [];
    const { result } = renderHook(() => {
      const v = useViewportSize();
      seen.push([v.width, v.height]);
      return v;
    });
    expect(seen[0]).toEqual([777, 333]);
    expect(result.current).toEqual({ width: 777, height: 333 });
    // innerWidth, not documentElement.clientWidth (jsdom reports 0 there).
    expect(seen.every(([w, h]) => w === 777 && h === 333)).toBe(true);
  });

  it('a hydrating client renders 0, 0 first (no mismatch), then the live size', async () => {
    noopObservers();
    const { useViewportSize } = await import('../observer/useViewportSize');
    const seen: string[] = [];
    function Probe() {
      const { width, height } = useViewportSize();
      const text = `${width}x${height}`;
      seen.push(text);
      return <span>{text}</span>;
    }
    const container = document.createElement('div');
    document.body.appendChild(container);
    container.innerHTML = renderToString(<Probe />);
    seen.length = 0;
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(container, <Probe />);
    });
    expect(seen[0]).toBe('0x0');
    expect(container.textContent).toBe('777x333');
    act(() => root!.unmount());
    container.remove();
  });

  it('updates from viewport:resized', async () => {
    noopObservers();
    const { useViewportSize } = await import('../observer/useViewportSize');
    const { aiBus } = await import('../eventBus/eventBus');
    const { result } = renderHook(() => useViewportSize());
    setWindowSize(640, 480);
    act(() => {
      aiBus.emit('viewport:resized', { width: 640, height: 480 });
    });
    expect(result.current).toEqual({ width: 640, height: 480 });
    setWindowSize(1024, 768);
    act(() => {
      aiBus.emit('viewport:resized', { width: 1024, height: 768 });
    });
    expect(result.current).toEqual({ width: 1024, height: 768 });
  });
});

describe('useViewportSize (C2): starts the manager inside the hook, never at import', () => {
  it('importing constructs no observer and adds no resize listener; rendering the hook does, and a window resize then flows with no element observed', async () => {
    const { RO, IO, MO } = noopObservers();
    const addListener = vi.spyOn(window, 'addEventListener');

    const mod = await import('../observer/useViewportSize');
    expect(RO).not.toHaveBeenCalled();
    expect(IO).not.toHaveBeenCalled();
    expect(MO).not.toHaveBeenCalled();
    expect(addListener.mock.calls.filter(([type]) => type === 'resize')).toHaveLength(0);

    vi.useFakeTimers();
    const { result } = renderHook(() => mod.useViewportSize());
    expect(RO).toHaveBeenCalledTimes(1);
    expect(addListener.mock.calls.filter(([type]) => type === 'resize')).toHaveLength(1);

    setWindowSize(500, 400);
    act(() => {
      window.dispatchEvent(new Event('resize'));
      vi.advanceTimersByTime(100); // the manager debounces viewport:resized by 100 ms
    });
    expect(result.current).toEqual({ width: 500, height: 400 });
  });
});

describe('useViewportSize (C3, E08): subscribes on mount, unsubscribes on unmount', () => {
  it('every subscription the hook makes on the bus is released on unmount', async () => {
    noopObservers();
    const { aiBus } = await import('../eventBus/eventBus');
    const { useViewportSize } = await import('../observer/useViewportSize');
    const live = new Set<number>();
    let n = 0;
    const wrap = (name: 'on' | 'onAny') => {
      const original = (aiBus as any)[name].bind(aiBus);
      vi.spyOn(aiBus as any, name).mockImplementation((...args: any[]) => {
        const unsub = original(...args);
        const id = n++;
        live.add(id);
        return () => {
          live.delete(id);
          return unsub();
        };
      });
    };
    wrap('on');
    wrap('onAny');
    const { unmount } = renderHook(() => useViewportSize());
    expect(live.size, 'the hook subscribes while mounted').toBeGreaterThan(0);
    unmount();
    expect(live.size, 'nothing stays subscribed after unmount').toBe(0);
  });

  it('after unmount a viewport:resized event reaches no render of the hook', async () => {
    noopObservers();
    const { aiBus } = await import('../eventBus/eventBus');
    const { useViewportSize } = await import('../observer/useViewportSize');
    let renders = 0;
    const { unmount } = renderHook(() => {
      renders++;
      return useViewportSize();
    });
    unmount();
    const before = renders;
    setWindowSize(111, 222);
    act(() => {
      aiBus.emit('viewport:resized', { width: 111, height: 222 });
    });
    expect(renders).toBe(before);
  });
});
