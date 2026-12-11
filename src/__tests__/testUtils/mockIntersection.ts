/**
 * Test helper for #1273 (E29, E30, B5, B6): a controllable IntersectionObserver that records
 * EVERY constructed instance with the options it was built with, which elements it observes,
 * and how often it was disconnected; plus a reference implementation of the B2 options-set
 * equality, written from the contract (W3C Intersection Observer defaults and constructor
 * steps), never from the manager.
 */
import { vi } from 'vitest';

export interface MockIO {
  index: number;
  callback: (entries: any[], observer: unknown) => void;
  options: IntersectionObserverInit | undefined;
  observed: Set<Element>;
  observeCalls: number;
  disconnectCalls: number;
}

/** Installs the mock as the global IntersectionObserver; returns the live record of instances. */
export function installMockIO(): MockIO[] {
  const instances: MockIO[] = [];
  class MockIntersectionObserver {
    rec: MockIO;
    constructor(callback: MockIO['callback'], options?: IntersectionObserverInit) {
      this.rec = { index: instances.length, callback, options, observed: new Set(), observeCalls: 0, disconnectCalls: 0 };
      instances.push(this.rec);
    }
    observe(el: Element) {
      this.rec.observed.add(el);
      this.rec.observeCalls++;
    }
    unobserve(el: Element) {
      this.rec.observed.delete(el);
    }
    disconnect() {
      this.rec.observed.clear();
      this.rec.disconnectCalls++;
    }
    takeRecords() {
      return [];
    }
  }
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
  return instances;
}

/** jsdom has no ResizeObserver; the manager builds one at its first call. */
export function installNoopResizeObserver() {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
}

/** Drives one instance's callback the way the browser does. */
export function fire(inst: MockIO, target: Element, isIntersecting: boolean, intersectionRatio: number) {
  inst.callback([{ target, isIntersecting, intersectionRatio }], inst);
}

// ---------------------------------------------------------------- B2 reference

export type Opts = { root?: Element | Document | null; rootMargin?: string; threshold?: number | number[] };

const rootIds = new WeakMap<object, number>();
let nextRootId = 1;

/** Normal form of an options set per B2: implicit root = null, margin trimmed ('0px' default), thresholds sorted unique ([0] default). */
export function normalizeB2(o: Opts | IntersectionObserverInit | undefined) {
  const root = o?.root ?? null;
  const rootId = root === null ? 0 : rootIds.get(root) ?? (rootIds.set(root, nextRootId++), nextRootId - 1);
  const rootMargin = (o?.rootMargin ?? '0px').trim();
  const t = o?.threshold;
  const list = t === undefined ? [] : Array.isArray(t) ? t : [t];
  const thresholds = [...new Set(list.length === 0 ? [0] : list)].sort((a, b) => a - b);
  return { rootId, rootMargin, thresholds };
}

/** Equal-by-B2 key: two option sets are equal iff their keys are equal. */
export const b2Key = (o: Opts | IntersectionObserverInit | undefined) => JSON.stringify(normalizeB2(o));

export const DEFAULT_KEY = b2Key(undefined);
