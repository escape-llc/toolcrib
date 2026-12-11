'use client';

import { aiBus } from '../eventBus/eventBus';

/**
 * The `IntersectionObserver` options a registration asks for. Two registrations
 * share one browser observer iff their options are equal by `intersectionSetId`.
 * @barrelExport
 */
export interface IntersectionOptions {
  root?: Element | Document | null;
  rootMargin?: string;
  threshold?: number | number[];
}

/** @barrelExport */
export interface ObservedElementConfig {
  id?: string;
  debounceMs?: number;
  /** Tracks intersection with the default options set (no root, `0px` margin, threshold `0`). Ignored when `intersection` is set. */
  enableIntersection?: boolean;
  /**
   * Tracks intersection with these options; setting it implies tracking, and a
   * registration with both this and `enableIntersection` uses this set only.
   * Registrations with equal options (see `intersectionSetId`) share one
   * `IntersectionObserver`; `element:intersected` carries the set's identity
   * as `intersectionSet` (absent for the default set).
   */
  intersection?: IntersectionOptions;
  /**
   * Opts an element into centralized `MutationObserver` tracking (issue
   * #515) -- one shared `MutationObserver` instance covers every
   * observed element, the same "one shared instance per observer type"
   * shape `resizeObserver`/`intersectionObserver` already establish,
   * rather than a consumer creating its own dedicated instance (the
   * pattern this ticket found and closed: `connectedPopoverStyles.ts`'s
   * `useActualPopoverSide` was the one real, pre-existing ad hoc case).
   * Passed straight through to the real `MutationObserver.observe()`
   * call, unmodified.
   */
  mutationOptions?: MutationObserverInit;
}

/**
 * The union of several `MutationObserverInit`s: everything any of them asks
 * for. `MutationObserver.observe()` on an already-observed node REPLACES its
 * options, so one element watched by two hooks has to be observed once with
 * both hooks' needs; each `useMutationObserver` filters records back down to
 * its own options.
 */
export function mergeMutationOptions(all: MutationObserverInit[]): MutationObserverInit | undefined {
  if (all.length === 0) return undefined;
  // attributeFilter / attributeOldValue imply attributes, and
  // characterDataOldValue implies characterData (DOM spec).
  const wantsAttributes = (o: MutationObserverInit) => o.attributes ?? (o.attributeFilter !== undefined || o.attributeOldValue !== undefined);
  const attrUsers = all.filter(wantsAttributes);
  const merged: MutationObserverInit = {};
  if (all.some(o => o.childList)) merged.childList = true;
  if (all.some(o => o.subtree)) merged.subtree = true;
  if (all.some(o => o.characterData ?? o.characterDataOldValue !== undefined)) merged.characterData = true;
  if (all.some(o => o.characterDataOldValue)) merged.characterDataOldValue = true;
  if (attrUsers.length > 0) {
    merged.attributes = true;
    if (attrUsers.some(o => o.attributeOldValue)) merged.attributeOldValue = true;
    // Unfiltered if any user wants every attribute.
    if (attrUsers.every(o => o.attributeFilter)) {
      merged.attributeFilter = [...new Set(attrUsers.flatMap(o => o.attributeFilter ?? []))];
    }
  }
  return merged;
}

// Root elements have no stable string form, so each gets a number the first time it is seen.
let rootIds: WeakMap<object, number> | null = null;
let nextRootId = 1;

/** The key of the default options set: no root, `0px` margin, thresholds `[0]`. */
const DEFAULT_SET_KEY = '[0,"0px",[0]]';

/**
 * The key of an `IntersectionObserver` options set: two option objects have the
 * same key iff they are the same set. Normalized per the Intersection Observer
 * spec's defaults and constructor steps: an absent `root` is `null`,
 * `rootMargin` is trimmed and defaults to `0px`, and `threshold` becomes a list
 * (a number to `[n]`, none or empty to `[0]`) that is sorted numerically and
 * de-duplicated. `rootMargin` equality is conservative (`10px` and
 * `10px 10px 10px 10px` are different keys), which only means less sharing.
 */
function intersectionSetKey(options: IntersectionOptions | undefined): string {
  const root = options?.root ?? null;
  let rootId = 0;
  if (root !== null) {
    rootIds ??= new WeakMap();
    let id = rootIds.get(root);
    if (id === undefined) {
      id = nextRootId++;
      rootIds.set(root, id);
    }
    rootId = id;
  }
  const rootMargin = (options?.rootMargin ?? '0px').trim();
  const t = options?.threshold;
  const list = t === undefined ? [] : Array.isArray(t) ? t : [t];
  const thresholds = [...new Set(list.length === 0 ? [0] : list)].sort((a, b) => a - b);
  return JSON.stringify([rootId, rootMargin, thresholds]);
}

/**
 * The `intersectionSet` an `element:intersected` event carries for `options`:
 * an opaque string, equal for equal options sets, and `undefined` for the
 * default set. `useInView` compares it against the event's.
 */
export function intersectionSetId(options?: IntersectionOptions): string | undefined {
  const key = intersectionSetKey(options);
  return key === DEFAULT_SET_KEY ? undefined : key;
}

/** One `observe()` call: its config, plus the options set it tracks intersection in (null: none). */
type Registration = ObservedElementConfig & { setKey: string | null };

class GlobalObserverManager {
  private resizeObserver: ResizeObserver | null = null;
  // One IntersectionObserver per options set, by key. The default set's is built
  // at construction; any other is built when a registration first needs it and
  // disconnected when the last element using it leaves.
  private intersectionObservers = new Map<string, IntersectionObserver>();
  // The elements each live set's observer currently observes.
  private intersectionElements = new Map<string, Set<HTMLElement>>();
  private mutationObserver: MutationObserver | null = null;
  private resizeListener: (() => void) | null = null;

  // One entry per observe() call, not per element (#982): two hooks on the
  // same element used to share one config slot, so the second observe()
  // overwrote the first's and either hook's unobserve() stopped both.
  private trackedElements = new Map<HTMLElement, Set<Registration>>();
  private debounceTimers = new Map<HTMLElement, any>();
  // The mutation options each element is currently observed with, to skip
  // re-observing when they haven't changed.
  private observedMutationOptions = new Map<HTMLElement, string>();

  private registrations(element: HTMLElement): Registration[] {
    return [...(this.trackedElements.get(element) ?? [])];
  }

  /** The first id among `regs`, for the event's own `id` field. */
  private firstId(regs: ObservedElementConfig[]): string | undefined {
    return regs.find(r => r.id !== undefined)?.id;
  }

  constructor() {
    this.initObservers();
  }

  private initObservers() {
    if (typeof window === 'undefined') return;

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(entries => {
        entries.forEach(entry => {
          const target = entry.target as HTMLElement;
          const regs = this.registrations(target);
          if (regs.length === 0) return;

          // One event per element, at the shortest debounce any registration asked for.
          const debounceMs = Math.min(...regs.map(r => r.debounceMs ?? 50));

          if (this.debounceTimers.has(target)) {
            clearTimeout(this.debounceTimers.get(target));
          }

          const timer = setTimeout(() => {
            this.debounceTimers.delete(target);
            const { width, height } = entry.contentRect;
            const contentHeight = target.scrollHeight;

            const current = this.registrations(target);
            if (current.length === 0) return;
            aiBus.emit('element:resized', {
              id: this.firstId(current),
              target,
              width,
              height,
              contentHeight,
            });
          }, debounceMs);

          this.debounceTimers.set(target, timer);
        });
      });
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObservers.set(DEFAULT_SET_KEY, this.createIntersectionObserver(DEFAULT_SET_KEY));
      this.intersectionElements.set(DEFAULT_SET_KEY, new Set());
    }

    if (typeof MutationObserver !== 'undefined') {
      this.mutationObserver = new MutationObserver(mutations => {
        mutations.forEach(mutation => {
          // `subtree: true` (the one real motivating use case, issue
          // #515, needs it) means `mutation.target` can be a DESCENDANT
          // of whichever element `observe()` was actually called on, not
          // that element itself -- unlike the resize/intersection
          // entries above, which always report the literal observed
          // element. Walk up from the real mutation target to find which
          // tracked root element (and therefore which config/id) this
          // mutation actually belongs to. The walk skips a tracked element
          // with no mutationOptions (one tracked only for size, by
          // useAdaptiveSize): stopping there dropped the record, so an
          // ancestor's subtree observer never saw mutations beneath it (#981).
          let node: Node | null = mutation.target;
          let regs: ObservedElementConfig[] = [];
          while (node) {
            // A registration covers this record if it is on the target itself, or watches its subtree.
            const isTarget = node === mutation.target;
            regs = node instanceof HTMLElement ? this.registrations(node).filter(r => r.mutationOptions && (isTarget || r.mutationOptions.subtree)) : [];
            if (regs.length > 0) break;
            node = node.parentNode;
          }
          if (!node) return;

          aiBus.emit('element:mutated', {
            id: this.firstId(regs),
            target: mutation.target,
            type: mutation.type,
            attributeName: mutation.attributeName,
            oldValue: mutation.oldValue,
          });
        });
      });
    }

    // Global viewport resize listener
    let windowTimer: any = null;
    this.resizeListener = () => {
      if (windowTimer) clearTimeout(windowTimer);
      windowTimer = setTimeout(() => {
        aiBus.emit('viewport:resized', {
          width: window.innerWidth,
          height: window.innerHeight,
        });
      }, 100);
    };
    window.addEventListener('resize', this.resizeListener);
  }

  /**
   * Builds the browser observer for the options set `key`. Its events are
   * routed to the registrations in that set only, so one element observed in
   * two sets gets each set's own event, with that set's first `id`.
   */
  private createIntersectionObserver(key: string, options?: IntersectionOptions): IntersectionObserver {
    const init: IntersectionObserverInit = {};
    if (options?.root !== undefined) init.root = options.root;
    if (options?.rootMargin !== undefined) init.rootMargin = options.rootMargin;
    if (options?.threshold !== undefined) init.threshold = options.threshold;
    const callback: IntersectionObserverCallback = entries => {
      entries.forEach(entry => {
        const target = entry.target as HTMLElement;
        const regs = this.registrations(target).filter(r => r.setKey === key);
        if (regs.length === 0) return;

        aiBus.emit('element:intersected', {
          id: this.firstId(regs),
          target,
          isIntersecting: entry.isIntersecting,
          ratio: entry.intersectionRatio,
          ...(key === DEFAULT_SET_KEY ? {} : { intersectionSet: key }),
        });
      });
    };
    // The default set is built with no options at all, as before.
    return new IntersectionObserver(callback, key === DEFAULT_SET_KEY ? undefined : init);
  }

  /**
   * Detaches the global `resize` listener. The manager is a module-level
   * singleton, so nothing calls this in normal app lifetime — it exists for
   * HMR/test teardown, where the module (and this listener) would otherwise
   * be re-created on `window` without ever removing the previous instance's.
   */
  public destroy() {
    if (typeof window === 'undefined' || !this.resizeListener) return;
    window.removeEventListener('resize', this.resizeListener);
    this.resizeListener = null;
  }

  /**
   * Adds one registration for `element` and returns a function that removes
   * that registration only. Several callers (hooks) can observe the same
   * element, each with its own config; the browser observers are driven by
   * what all of them need together, and each element emits one event per
   * change (with the first registration's `id`). A config change is a remove
   * and a fresh `observe()`, which is what a hook's effect cleanup and re-run
   * already do.
   */
  public observe(element: HTMLElement | null, config: ObservedElementConfig = {}): () => void {
    if (!element) return () => {};

    let regs = this.trackedElements.get(element);
    const firstRegistration = !regs;
    if (!regs) {
      regs = new Set();
      this.trackedElements.set(element, regs);
    }
    // A registration's identity is its own object: copy it, so a caller
    // passing the same config object twice still gets two registrations.
    const registration: Registration = {
      ...config,
      // The set is fixed now, so a caller mutating its options object later can't move the registration.
      setKey: config.intersection ? intersectionSetKey(config.intersection) : config.enableIntersection ? DEFAULT_SET_KEY : null,
    };
    regs.add(registration);

    if (firstRegistration && this.resizeObserver) {
      this.resizeObserver.observe(element);
    }
    this.syncIntersectionAndMutation(element);

    let removed = false;
    return () => {
      if (removed) return;
      removed = true;
      const current = this.trackedElements.get(element);
      if (!current?.delete(registration)) return;
      if (current.size === 0) {
        this.unobserve(element);
      } else {
        this.syncIntersectionAndMutation(element);
      }
    };
  }

  /**
   * Puts `element` in exactly the intersection options sets `regs` ask for:
   * observed by each wanted set's observer (building a non-default one on first
   * need), and unobserved by every other. A non-default set whose last element
   * leaves is disconnected and dropped; the default set's observer stays.
   */
  private syncIntersection(element: HTMLElement, regs: Registration[]) {
    const wanted = new Map<string, IntersectionOptions | undefined>();
    for (const r of regs) if (r.setKey !== null && !wanted.has(r.setKey)) wanted.set(r.setKey, r.intersection);

    for (const [key, elements] of [...this.intersectionElements]) {
      if (wanted.has(key) || !elements.delete(element)) continue;
      const observer = this.intersectionObservers.get(key);
      observer?.unobserve(element);
      if (key !== DEFAULT_SET_KEY && elements.size === 0) {
        observer?.disconnect();
        this.intersectionObservers.delete(key);
        this.intersectionElements.delete(key);
      }
    }

    for (const [key, options] of wanted) {
      let observer = this.intersectionObservers.get(key);
      if (!observer) {
        // The default set's is built at construction (or never, with no IntersectionObserver);
        // the check for any other is made here, when it is first needed.
        if (key === DEFAULT_SET_KEY || typeof IntersectionObserver === 'undefined') continue;
        observer = this.createIntersectionObserver(key, options);
        this.intersectionObservers.set(key, observer);
        this.intersectionElements.set(key, new Set());
      }
      const elements = this.intersectionElements.get(key)!;
      if (!elements.has(element)) {
        elements.add(element);
        observer.observe(element);
      }
    }
  }

  /** Points the intersection and mutation observers at what `element`'s registrations currently need. */
  private syncIntersectionAndMutation(element: HTMLElement) {
    const regs = this.registrations(element);
    this.syncIntersection(element, regs);
    if (this.mutationObserver) {
      const merged = mergeMutationOptions(regs.flatMap(r => (r.mutationOptions ? [r.mutationOptions] : [])));
      const key = merged ? JSON.stringify(merged) : undefined;
      // With no mutation registrations left the element stays observed (see
      // unobserve's comment): the walk in the callback finds no registration
      // that wants it and drops the record.
      if (merged && key !== this.observedMutationOptions.get(element)) {
        // Replaces this element's options with the merged set.
        this.mutationObserver.observe(element, merged);
        this.observedMutationOptions.set(element, key!);
      }
    }
  }

  /** Stops tracking `element` for every caller at once. Prefer the function `observe()` returns, which removes only its own registration. */
  public unobserve(element: HTMLElement | null) {
    if (!element) return;

    if (this.debounceTimers.has(element)) {
      clearTimeout(this.debounceTimers.get(element));
      this.debounceTimers.delete(element);
    }

    if (this.trackedElements.has(element)) {
      this.trackedElements.delete(element);
      this.observedMutationOptions.delete(element);

      if (this.resizeObserver) {
        this.resizeObserver.unobserve(element);
      }
      // No registrations left: leaves every options set, dropping any that empties.
      this.syncIntersection(element, []);
      // No equivalent `mutationObserver.unobserve(element)` call --
      // MutationObserver's own API doesn't have one; `.disconnect()` is
      // the only stop method it exposes, and it's all-or-nothing (stops
      // every observed target on that instance, not just this one), so
      // calling it here would silently break every OTHER element still
      // being tracked. This is a real, documented MutationObserver API
      // limitation, not an oversight -- deleting this element from
      // `trackedElements` just above is what actually stops it from this
      // manager's own perspective: the mutation callback above looks up
      // the tracked config for every incoming record and silently drops
      // anything it can't find, so mutations for an untracked element's
      // subtree keep arriving at the browser level (a harmless, bounded
      // cost -- the node is typically about to be garbage-collected once
      // unmounted anyway) but are never emitted on the bus.
    }
  }
}

let instance: GlobalObserverManager | null = null;

/**
 * The shared observer manager, constructed on first call. Constructing it
 * creates the browser observers and a window `resize` listener, so doing that
 * at import time would run for every consumer of the barrel whether or not
 * anything observes (#1033); a bundler can't drop a `new` it can't prove pure.
 * The `viewport:resized` event therefore starts flowing once the first element
 * is observed (or this is first called), not at import.
 */
export function getObserverManager(): GlobalObserverManager {
  if (!instance) instance = new GlobalObserverManager();
  return instance;
}
