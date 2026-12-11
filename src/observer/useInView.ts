'use client';

import { useEffect, useState, type RefObject } from 'react';
import { getObserverManager, intersectionSetId, type IntersectionOptions } from './observerManager';
import { useAIEvent } from '../eventBus/useAIEvent';

/** @barrelExport */
export interface InViewResult {
  /** Whether the element currently intersects the root. `false` on the server and before the first event. */
  isIntersecting: boolean;
  /** How much of the element is visible, 0 to 1. `0` on the server and before the first event. */
  ratio: number;
}

/**
 * Whether `ref`'s element is in view, through the shared `IntersectionObserver`
 * behind `observerManager`. `options` is `{ root, rootMargin, threshold }`,
 * the same as `IntersectionObserver`'s; leave it out for the default (the
 * viewport, no margin, any visible pixel).
 *
 * Elements whose options are equal share one browser observer. Options are
 * compared by value (a trimmed `rootMargin`, a sorted threshold list, the same
 * `root` element), not object identity, so an inline literal doesn't
 * re-register on every render.
 *
 * Starts as `{ isIntersecting: false, ratio: 0 }`, on the server and on the
 * client until the first event. (`useAdaptiveSize`'s `isIntersecting` starts
 * `true`; this one doesn't assume the element is visible.)
 * @barrelExport
 */
export function useInView(ref: RefObject<HTMLElement | null>, options?: IntersectionOptions): InViewResult {
  const [state, setState] = useState<InViewResult>({ isIntersecting: false, ratio: 0 });
  // Identity of this hook's options set: undefined for the default set.
  const setId = intersectionSetId(options);

  useEffect(() => {
    let cancelled = false;
    let rafId: number | null = null;
    let attempts = 0;
    let stopObserving: (() => void) | null = null;
    // Same bounded retry as useAdaptiveSize: a portal target's ref can attach a frame or two late.
    const MAX_ATTACH_RETRY_FRAMES = 10;

    const trySetup = () => {
      if (cancelled) return;
      const el = ref.current;
      if (!el) {
        if (attempts++ < MAX_ATTACH_RETRY_FRAMES) {
          rafId = requestAnimationFrame(trySetup);
        }
        return;
      }
      stopObserving = getObserverManager().observe(el, { intersection: options ?? {} });
    };

    trySetup();

    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      // Removes only this hook's registration; another hook on the same element keeps its own.
      stopObserving?.();
    };
    // Keyed by the options set's identity, not the `options` object: an
    // equal-by-value literal each render must not re-register.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, setId]);

  useAIEvent('element:intersected', event => {
    if (ref.current && event.target === ref.current && event.intersectionSet === setId) {
      setState({ isIntersecting: event.isIntersecting, ratio: event.ratio });
    }
  });

  return state;
}
