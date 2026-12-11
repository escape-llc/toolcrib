/**
 * Issue #1273, B6 (and B5 for useAdaptiveSize): `useInView(ref, options?)`.
 *
 * Oracles: contract text B1-B6 and rulings R5, R6, R11. API choices made here: the hook lives
 * at `src/observer/useInView.ts`, `options` has the same shape as `ObservedElementConfig.intersection`
 * (`{ root?, rootMargin?, threshold? }`), and it returns `{ isIntersecting, ratio }`. Options
 * equality is B2 (`b2Key` in testUtils/mockIntersection.ts, a reference written from the W3C
 * definition). Events are driven through a mock IntersectionObserver's callback, the way the
 * browser does, against a fresh manager per test.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { installMockIO, installNoopResizeObserver, fire, type MockIO, type Opts } from './testUtils/mockIntersection';

async function setup() {
  vi.resetModules();
  installNoopResizeObserver();
  const instances = installMockIO();
  const { useInView } = await import('../observer/useInView');
  const { useAdaptiveSize } = await import('../observer/useAdaptiveSize');
  const { getObserverManager } = await import('../observer/observerManager');
  const manager = getObserverManager();
  const el = document.createElement('div');
  document.body.appendChild(el);
  const ref = { current: el };
  return { instances, useInView, useAdaptiveSize, manager, el, ref };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const withMargin = (instances: MockIO[], m: string) => instances.filter((i) => (i.options?.rootMargin ?? '').trim() === m);

describe('useInView (B6)', () => {
  it('server render and the first client render are { isIntersecting: false, ratio: 0 }', async () => {
    const { useInView, ref, instances } = await setup();
    function Probe() {
      const { isIntersecting, ratio } = useInView(ref, { rootMargin: '10px' });
      return <span>{`${isIntersecting}|${ratio}`}</span>;
    }
    expect(renderToString(<Probe />)).toContain('false|0');
    // On the client nothing has happened yet either: false and 0, never `true` as useAdaptiveSize starts.
    const { result } = renderHook(() => useInView(ref, { rootMargin: '10px' }));
    expect(result.current).toEqual({ isIntersecting: false, ratio: 0 });
    expect(withMargin(instances, '10px')).toHaveLength(1);
  });

  it('server render with no options is the same', async () => {
    const { useInView } = await setup();
    function Probe() {
      const r = useInView({ current: null });
      return <span>{`${r.isIntersecting}|${r.ratio}`}</span>;
    }
    expect(renderToString(<Probe />)).toContain('false|0');
  });

  it('registers its element on mount in the set its options name, and updates from that set`s events', async () => {
    const { useInView, ref, el, instances } = await setup();
    const { result } = renderHook(() => useInView(ref, { rootMargin: '10px', threshold: [0, 0.5] }));
    const [inst] = withMargin(instances, '10px');
    expect(inst.observed.has(el)).toBe(true);
    act(() => fire(inst, el, true, 0.4));
    expect(result.current).toEqual({ isIntersecting: true, ratio: 0.4 });
    act(() => fire(inst, el, false, 0));
    expect(result.current).toEqual({ isIntersecting: false, ratio: 0 });
  });

  it('with no options it uses the default set (equal by B2), the same instance useAdaptiveSize uses', async () => {
    const { useInView, ref, el, instances } = await setup();
    const { result } = renderHook(() => useInView(ref));
    expect(instances).toHaveLength(1);
    expect(instances[0].observed.has(el)).toBe(true);
    act(() => fire(instances[0], el, true, 1));
    expect(result.current).toEqual({ isIntersecting: true, ratio: 1 });
  });

  it('ignores events for a different element', async () => {
    const { useInView, ref, manager, instances } = await setup();
    const other = document.createElement('div');
    manager.observe(other, { intersection: { rootMargin: '10px' } });
    const { result } = renderHook(() => useInView(ref, { rootMargin: '10px' }));
    const [inst] = withMargin(instances, '10px');
    act(() => fire(inst, other, true, 1));
    expect(result.current).toEqual({ isIntersecting: false, ratio: 0 });
  });

  it('acts only on its own options set: a sibling registration with a different rootMargin on the same element does not change it', async () => {
    const { useInView, ref, el, manager, instances } = await setup();
    const { result } = renderHook(() => useInView(ref, { rootMargin: '10px' }));
    manager.observe(el, { id: 'sibling', intersection: { rootMargin: '20px' } });
    manager.observe(el, { id: 'default', enableIntersection: true });
    const own = withMargin(instances, '10px')[0];
    const sibling = withMargin(instances, '20px')[0];
    expect(sibling).not.toBe(own);
    act(() => fire(sibling, el, true, 0.9));
    act(() => fire(instances[0], el, true, 0.8));
    expect(result.current).toEqual({ isIntersecting: false, ratio: 0 });
    act(() => fire(own, el, true, 0.3));
    expect(result.current).toEqual({ isIntersecting: true, ratio: 0.3 });
    act(() => fire(sibling, el, false, 0));
    expect(result.current).toEqual({ isIntersecting: true, ratio: 0.3 });
  });

  it('unmount removes only its own registration (not the element-wide unobserve)', async () => {
    const { useInView, ref, el, manager, instances } = await setup();
    const siblingSame = manager.observe(el, { id: 'same-set', intersection: { rootMargin: '10px' } });
    const events: any[] = [];
    const { aiBus } = await import('../eventBus/eventBus');
    aiBus.on('element:intersected', (e: any) => events.push(e));
    manager.observe(el, { id: 'default', enableIntersection: true });
    const { unmount } = renderHook(() => useInView(ref, { rootMargin: '10px' }));
    const own = withMargin(instances, '10px')[0];
    unmount();
    // Same set, other registration: the instance lives on and still observes the element.
    expect(own.disconnectCalls).toBe(0);
    expect(own.observed.has(el)).toBe(true);
    // The default registration on the same element is untouched.
    expect(instances[0].observed.has(el)).toBe(true);
    fire(instances[0], el, true, 1);
    expect(events.map((e) => e.id)).toEqual(['default']);
    // Its last registration leaving ends the set (E30).
    siblingSame();
    expect(own.disconnectCalls).toBe(1);
  });

  it('unmounting the only registration of its set disconnects that set`s instance and leaves the default one', async () => {
    const { useInView, ref, el, instances } = await setup();
    const { unmount } = renderHook(() => useInView(ref, { rootMargin: '10px' }));
    const own = withMargin(instances, '10px')[0];
    unmount();
    expect(own.disconnectCalls).toBe(1);
    expect(own.observed.has(el)).toBe(false);
    expect(instances[0].disconnectCalls).toBe(0);
  });

  it('an inline options literal does not re-register per render, and neither does an equal-by-B2 respelling', async () => {
    const { useInView, ref, instances } = await setup();
    const { rerender } = renderHook(({ o }: { o: Opts }) => useInView(ref, o), {
      initialProps: { o: { rootMargin: '10px', threshold: [0, 0.5, 1] } as Opts },
    });
    const built = instances.length;
    const own = withMargin(instances, '10px')[0];
    const calls = own.observeCalls;
    rerender({ o: { rootMargin: '10px', threshold: [0, 0.5, 1] } });
    rerender({ o: { rootMargin: '10px', threshold: [0, 0.5, 1] } });
    rerender({ o: { rootMargin: ' 10px ', threshold: [1, 0.5, 0, 0.5] } });
    rerender({ o: { root: null, rootMargin: '10px', threshold: [0, 0.5, 1] } });
    expect(instances).toHaveLength(built);
    expect(own.observeCalls).toBe(calls);
    expect(own.disconnectCalls).toBe(0);
    expect(own.observed.size).toBe(1);
  });

  it('options that change by B2 re-register: rootMargin, threshold, root', async () => {
    const { useInView, ref, el, instances } = await setup();
    const { rerender } = renderHook(({ o }: { o: Opts }) => useInView(ref, o), {
      initialProps: { o: { rootMargin: '10px' } as Opts },
    });
    const first = withMargin(instances, '10px')[0];
    rerender({ o: { rootMargin: '20px' } });
    const second = withMargin(instances, '20px')[0];
    expect(second).toBeDefined();
    expect(second.observed.has(el)).toBe(true);
    expect(first.disconnectCalls).toBe(1); // the last element left that set (E30)
    expect(first.observed.has(el)).toBe(false);

    rerender({ o: { rootMargin: '20px', threshold: [0, 0.5] } });
    const third = instances.filter((i) => i.disconnectCalls === 0 && i.observed.has(el));
    expect(third).toHaveLength(1);
    expect(third[0]).not.toBe(second);
    expect(second.disconnectCalls).toBe(1);

    const root = document.createElement('section');
    rerender({ o: { rootMargin: '20px', threshold: [0, 0.5], root } });
    const fourth = instances.filter((i) => i.disconnectCalls === 0 && i.observed.has(el));
    expect(fourth).toHaveLength(1);
    expect(fourth[0].options?.root).toBe(root);
  });

  it('after a change it follows the new set: the old set`s events are ignored, the new one`s applied', async () => {
    const { useInView, ref, el, instances } = await setup();
    const { result, rerender } = renderHook(({ o }: { o: Opts }) => useInView(ref, o), {
      initialProps: { o: { rootMargin: '10px' } as Opts },
    });
    const first = withMargin(instances, '10px')[0];
    rerender({ o: { rootMargin: '20px' } });
    const second = withMargin(instances, '20px')[0];
    act(() => fire(first, el, true, 1));
    expect(result.current.isIntersecting).toBe(false);
    act(() => fire(second, el, true, 0.7));
    expect(result.current).toEqual({ isIntersecting: true, ratio: 0.7 });
  });
});

describe('useAdaptiveSize reacts only to default-set events (B5, R5)', () => {
  it('registers in the default set', async () => {
    const { useAdaptiveSize, ref, el, instances } = await setup();
    renderHook(() => useAdaptiveSize(ref, { enableIntersection: true }));
    expect(instances[0].observed.has(el)).toBe(true);
  });

  it('an event from a sibling registration with a different options set on the same element does not change isIntersecting', async () => {
    const { useAdaptiveSize, ref, el, manager, instances } = await setup();
    const { result } = renderHook(() => useAdaptiveSize(ref, { enableIntersection: true }));
    expect(result.current.isIntersecting).toBe(true);
    manager.observe(el, { id: 'sibling', intersection: { rootMargin: '10px' } });
    const sibling = withMargin(instances, '10px')[0];
    act(() => fire(sibling, el, false, 0));
    expect(result.current.isIntersecting).toBe(true);
    act(() => fire(instances[0], el, false, 0));
    expect(result.current.isIntersecting).toBe(false);
    act(() => fire(sibling, el, true, 1));
    expect(result.current.isIntersecting).toBe(false);
    act(() => fire(instances[0], el, true, 1));
    expect(result.current.isIntersecting).toBe(true);
  });
});
