# DD-0002 Observers

## S. Scope

The observer subsystem is how toolkit code and consumer apps learn that an element changed size, crossed into view or mutated, and that the window resized. It owns the shared browser observers, the hooks over them, and the lint rule that keeps consumer code on those hooks.

In scope:
- the shared manager (`file:src/observer/observerManager.ts#getObserverManager`) and its events on the bus;
- the hooks `file:src/observer/useAdaptiveSize.ts#useAdaptiveSize`, `file:src/observer/useMutationObserver.ts#useMutationObserver`, `file:src/observer/useInView.ts#useInView` and `file:src/observer/useViewportSize.ts#useViewportSize`;
- the consumer lint rule `file:eslint-rules/no-raw-observer.js#noRawObserver`.

Out of scope: `<DeferredContent>`'s `contentvisibilityautostatechange` subscription, which is a rendering-pipeline signal and not an observer; and how consumers wire the lint rules, which belongs to the CLI.

## P. Parts

- **Manager.** One `GlobalObserverManager`, built on the first `getObserverManager()` call, never at import (`law:E27`). It holds one `ResizeObserver`, one `MutationObserver`, one window `resize` listener, and one `IntersectionObserver` per intersection options set.
- **Registrations.** `observe(element, config)` adds one registration (`file:src/observer/observerManager.ts#ObservedElementConfig`) and returns a function that removes only that registration (`law:E05`). Several hooks can watch one element, each with its own config (`law:E07`).
- **Intersection options sets.** A registration names its set with `intersection` (`file:src/observer/observerManager.ts#IntersectionOptions`: `root`, `rootMargin`, `threshold`), or asks for the default set with `enableIntersection`. Registrations with equal sets share one browser observer (`law:E29`). `file:src/observer/observerManager.ts#intersectionSetId` gives a set's identity, `undefined` for the default set.
- **Hooks.**
  - `useAdaptiveSize`: an element's size, and default-set visibility when it is passed `enableIntersection`.
  - `useMutationObserver`: DOM changes under an element.
  - `useInView`: visibility in one options set, as `{ isIntersecting, ratio }`.
  - `useViewportSize`: the window's inner size.
- **Lint rule.** `no-raw-observer` reports a hand-rolled observer or resize listener in consumer code and names the hook to use instead (`law:X34`). Inside the vendored toolkit, a repo scan holds the same line with an exact-count allowlist (`law:X35`).

## F. Flow

1. A hook's effect calls `getObserverManager().observe(...)` once its ref has an element, and the effect cleanup removes that registration.
2. The browser observers call back into the manager.
3. The manager emits on the bus:
   - `event:element:resized`, debounced to the shortest `debounceMs` among the element's registrations;
   - `event:element:intersected`, carrying `intersectionSet` for a non-default set;
   - `event:element:mutated`, sent to the nearest covering ancestor registration;
   - `event:viewport:resized`, debounced 100 ms.
4. Each hook subscribes with `useAIEvent` and acts only on events for its own element. `useInView` and `useAdaptiveSize` also match the event's `intersectionSet` against their own set, so two sets on one element never cross.
5. `useViewportSize` reads the size through `useSyncExternalStore`. The snapshot comes from `window`; `event:viewport:resized` only triggers a re-read.

## L. Laws

- `law:E05`, `law:E07`: registrations are independent, and removing one is idempotent.
- `law:E08`: hooks subscribe on mount and unsubscribe on unmount.
- `law:E27`: importing builds nothing.
- `law:E29`: options sets partition registrations.
- `law:E30`: lifecycle of non-default sets.
- `law:X34`: what the lint rule reports.
- `law:X35`: the source allowlist.

## D. Decisions

- **Hooks, not raw observers** (`issue:1273`). Consumer code observes through the hooks: they clean up on unmount, are safe on the server, build nothing at import, and feed one source the Theme Editor and analytics can see. A feature that genuinely needs its own observer may have one, with a comment giving the reason. `file:src/theme/safeAreaBoundary.ts#useViewportInsets` is such a case: it measures a target window that can be another document, and the manager watches only the main window.
- **One `IntersectionObserver` per options set** (`issue:1273`). A browser observer's options are fixed at construction, so a single shared instance cannot serve a preload margin, a scroll-container root or a visibility threshold. Equality of sets follows the spec's defaults and threshold steps. Margin equality is conservative: `10px` and `10px 10px 10px 10px` are different sets, which only costs sharing.
- **The default set is eager, the others lazy** (`issue:1273`). The default set's observer is built with the manager, as the resize and mutation observers are. Any other set's observer is built when first needed and disconnected when its last element leaves, so a page's custom sets cost nothing once their elements are gone.
- **`useViewportSize` renders `0, 0` on the server and while hydrating** (`issue:1273`). A client-only render has the live size at once. The server snapshot keeps hydration markup identical.
- **CSS before JavaScript for the viewport.** The lint message for a resize listener names a media or container query first, and `useViewportSize` second.
- **Known lint gaps.** The rule does not follow an aliased constructor (`const O = win.ResizeObserver; new O()`), a computed member, a dynamic event name, or `new (win?.X)()`. The repo scan covers the toolkit's own source, and these forms are rare in consumer code.
- **Real-browser wiring is not under test** (`issue:1273`). The tests drive a mock `IntersectionObserver`. The manager passes each set's options to the browser unchanged, so the browser's own handling of `rootMargin` and `threshold` is its contract, not this subsystem's.

## Q. Questions
