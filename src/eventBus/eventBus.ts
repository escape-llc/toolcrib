/**
 * Toolcrib Strongly-Typed Event Bus
 * Facilitates cross-tree action dispatching without prop-drilling or component hierarchy restructuring.
 */
import { type ThemeParameters, type GeneratedPalette } from '../theme/harmonies';
import { type SubthemeName } from '../theme/subtheme';
import { type ToolcribLocaleStrings } from '../components/Locale/LocaleContext';
import { isDevBuild } from '../theme/safeProps';

/** @barrelExport */
export interface AIEventMap {
  'theme:changed': {
    /** The full theme parameter state that produced this palette. */
    parameters: ThemeParameters;
    /** The generated HSV colour palette derived from the parameters. */
    palette: GeneratedPalette;
    /** The CSS custom properties map injected into `:root`. */
    cssVariables: Record<string, string>;
  };

  // Observer & Adaptive Sizing Events
  'element:resized': { id?: string; target: HTMLElement; width: number; height: number; contentHeight: number };
  /** `intersectionSet` names the options set (`root`/`rootMargin`/`threshold`) the event came from, opaque; absent for the default set. */
  'element:intersected': { id?: string; target: HTMLElement; isIntersecting: boolean; ratio: number; intersectionSet?: string };
  /** `target` is the exact node the mutation occurred on -- with `subtree: true`, this can be a DESCENDANT of whichever element `useMutationObserver`'s own `ref` points to, not that element itself (unlike `element:resized`/`element:intersected`, whose `target` is always the literal observed element -- a real MutationObserver API asymmetry, not an oversight). */
  'element:mutated': { id?: string; target: Node; type: MutationRecordType; attributeName: string | null; oldValue: string | null };
  'viewport:resized': { width: number; height: number };
  'popup:shown': { id: string; targetId?: string; data?: any };
  'popup:hidden': { id: string };
  'drawer:shown': { id: string; position?: 'top' | 'right' | 'bottom' | 'left'; data?: any };
  'drawer:hidden': { id: string };
  'modal:shown': { id: string; data?: any };
  'modal:hidden': { id: string };
  'alertdialog:shown': { id: string; data?: any };
  'alertdialog:hidden': { id: string };
  'collapsible:opened': { id?: string };
  'collapsible:closed': { id?: string };
  'form:submitted': { formId?: string; values: Record<string, any> };
  'form:validated': { formId?: string; isValid: boolean };
  'form:errored': { formId?: string; errors: Record<string, string> };
  'toast:shown': { id: string; type: SubthemeName; message: string; priority?: 'low' | 'medium' | 'high' | 'urgent'; loading?: boolean };
  'toast:updated': { id: string; type: SubthemeName; message: string; loading?: boolean };
  'toast:added': { id: string; type: SubthemeName; message: string; priority?: 'low' | 'medium' | 'high' | 'urgent'; loading?: boolean };
  'toast:expired': { id: string; message?: string; type?: string };
  'toast:dismissed': { id: string; message?: string; type?: string; reason?: 'user' | 'expired' | 'action' };
  'toast:action_clicked': { id: string; actionLabel: string; message?: string };
  /** A clipboard write succeeded (`useClipboard`, `<CopyButton>`). Carries the copied text's length, never the text: copied values are often secrets (API keys, tokens). `id` is the trigger's id when it has one. */
  'clipboard:copied': { id?: string; length: number };
  /** A clipboard write failed (no Clipboard API, insecure context, permission denied). `reason` is the error message. */
  'clipboard:failed': { id?: string; reason: string };
  'error:boundary': { componentName: string; error: string; stack?: string };
  'tooltip:shown': { id?: string; content: string };
  'tooltip:hidden': { id?: string };
  'hovercard:shown': { id?: string };
  'hovercard:hidden': { id?: string };
  'accordion:opened': { id?: string; itemValue: string };
  'accordion:closed': { id?: string; itemValue: string };
  'tree:expanded': { id?: string; itemId: string };
  'tree:collapsed': { id?: string; itemId: string };
  'menu:opened': { id?: string };
  'menu:closed': { id?: string };
  'menu:item_selected': { id?: string; itemValue: string };
  'commandpalette:open': { id?: string };
  'commandpalette:shown': { id?: string };
  'commandpalette:hidden': { id?: string };
  'commandpalette:item_selected': { id?: string; itemValue: string };
  'select:changed': { name?: string; value: string };
  'combobox:changed': { name?: string; value: string | string[] };
  'fileupload:changed': { name?: string; fileCount: number };
  'slider:changed': { name?: string; value: number };
  'rangeslider:changed': { name?: string; value: [number, number] };
  'toggle:changed': { name?: string; pressed: boolean };
  'rating:changed': { name?: string; value: number };
  'datepicker:changed': { name?: string; value: string | null };
  'calendar:changed': { name?: string; value: string | null };
  'daterangepicker:changed': { name?: string; value: { start: string; end: string } | null };
  'rangecalendar:changed': { name?: string; value: { start: string; end: string } };
  'alert:dismissed': { id?: string; subtheme?: string };
  'timefield:changed': { name?: string; value: string | null };
  'numberfield:changed': { name?: string; value: number | null };
  'checkboxgroup:changed': { name?: string; value: string[] };
  'otpfield:changed': { name?: string; value: string; complete: boolean };
  'togglegroup:changed': { name?: string; value: string | string[] };
  'progress:changed': { id?: string; value: number; max: number };
  'carousel:changed': { id?: string; activeIndex: number; previousIndex?: number };
  'tab:changed': { id?: string; activeId: string; previousId?: string };
  'filmstrip:changed': { id?: string; activeId: string; previousId?: string };
  /** Also emitted by `<Gallery>`'s internal `<Viewer>`, sharing that Gallery's own `id`. */
  'viewer:item_changed': { id?: string; activeIndex: number };
  'viewer:shown': { id?: string };
  'viewer:hidden': { id?: string };
  'stepper:changed': { id?: string; activeIndex: number; previousIndex?: number };
  /** `sortBy` is the whole multi-column sort in priority order (empty when unsorted) -- see issue #337; a real payload shape change from the previous single `key`/`direction` pair, not an addition alongside it. */
  'datatable:sorted': { id?: string; sortBy: { key: string; direction: 'asc' | 'desc' }[] };
  /** Emitted whenever `<DataTable quickFilter>`'s search value changes -- `matchCount` is how many rows matched at that moment (post-filter, pre-sort/pagination). For a data source the match count isn't known until the source answers, so it's the last known `totalCount`. */
  'datatable:filtered': { id?: string; value: string; matchCount: number };
  'datatable:paginated': { id?: string; page: number; pageSize: number };
  'datatable:selection_changed': { id?: string; selectedKeys: string[] };
  'pagination:changed': { id?: string; page: number; pageSize: number };
  'datatable:row_clicked': { id?: string; index: number };
  /** Emitted by a `<DataTable rowCommands>` action button click -- `command` is that command's own `id`, `key` is the row's resolved selection/row key (stringified `rowKey`, or the index-based fallback). */
  'datatable:row_command': { id?: string; command: string; key: string; index: number };
  /** Emitted whenever `<DataTable densitySelector>`'s density changes, whether controlled or uncontrolled -- see issue #339. */
  'datatable:density_changed': { id?: string; density: 'xs' | 'sm' | 'md' | 'lg' | 'xl' };
  /** Emitted once per crossing of `endReachedThreshold` while continuous-scrolling (`pagination={false}`) -- see issue #365 and `onEndReached`'s own doc. `loadedCount` is how many rows are currently loaded (the same number a listener would otherwise re-derive from `data.length`). */
  'datatable:end_reached': { id?: string; loadedCount: number };
  /** Emitted whenever `<DataTable csvExport>`'s built-in export button downloads a CSV -- `rowCount` is the full filtered + sorted dataset's size (every exported row, across every page), not just the current page's. See issue #338. */
  'datatable:exported': { id?: string; rowCount: number };
  /** Command: re-request the rows of the `<DataTable>` whose `id` matches -- how a mutation elsewhere invalidates a table backed by a data source (issue #905). A no-op re-render for an array `data`. */
  'datatable:refresh': { id: string };
  /** Emitted when a `<DataTable>` data source's request fails (a rejected Promise or a thrown error; an `AbortError` from a superseded request is not reported) -- the table shows an error banner with Retry. `message` is the error's message. See issue #905. */
  'datatable:load_error': { id: string; message: string };
  /** Emitted whenever `<DataTable columnVisibility>`'s show/hide state changes, whether controlled or uncontrolled -- `hiddenColumns` is the FULL current set of hidden `Column.key`s, not just the one that changed. See issue #340. */
  'datatable:columns_changed': { id?: string; hiddenColumns: string[] };
  /** Emitted whenever `<DataTable editable>`'s editing key-set gains a key -- `key` is the row's resolved `rowKey` (stringified), `index` its position in the raw `data` array (editable requires a real `rowKey`, so there's no index-fallback ambiguity here the way `datatable:row_command` has). See issue #545. */
  'datatable:row_edit_started': { id?: string; key: string; index: number };
  /** Emitted once a co-grid row's Save commits -- `values` is the edit schema's own `safeParse().data`, never the raw field strings (mirrors `<Form>`'s own `form:submitted` contract). See issue #545. */
  'datatable:row_edit_saved': { id?: string; key: string; index: number; values: unknown };
  /** Emitted when a co-grid row's Cancel discards its draft. See issue #545. */
  'datatable:row_edit_cancelled': { id?: string; key: string; index: number };
  'log:cleared': { timestamp: string };

  // Routing
  /** One-shot imperative navigation command — not state to replay (see STICKY_EVENTS comment below). */
  'route:navigate': { to: string };

  // Auth
  /** Announces that the current session/request is unauthorized — an API 401, a token expiry, a failed permission check. Not sticky: a persistently-mounted subscriber (matching the toast-container pattern) is expected to always be listening, the same way modal:shown/toast:shown aren't sticky either. */
  'auth:unauthorized': { reason?: string };

  // Locale
  /** Broadcasts whenever LocaleProvider's merged strings change — mirrors theme:changed's own broadcast, for anything reacting outside React context. Not sticky, same reasoning as theme:changed: a persistently-mounted listener (or one that reads useLocaleStrings() directly) doesn't need historical replay. */
  'locale:changed': { strings: ToolcribLocaleStrings };
  'layout:domain:created': { domainId: string; parentId: string; orientation: 'horizontal' | 'vertical' };
  'splitter:split_changed': { id: string; split: number };
  'layout:corners:squared': {
    domainId: string;
    slot: 'first' | 'second';
    orientation: 'horizontal' | 'vertical';
    squaredCorners: {
      topLeft?: boolean;
      topRight?: boolean;
      bottomLeft?: boolean;
      bottomRight?: boolean;
    };
  };
}

export type EventKey = keyof AIEventMap;
export type EventCallback<K extends EventKey> = (event: AIEventMap[K]) => void;

/** @barrelExport */
export interface WildcardEvent {
  /** The event-bus channel name (e.g. `'modal:shown'`, `'form:submitted'`). */
  type: EventKey;
  /** That channel's own, unmodified payload. */
  detail: AIEventMap[EventKey];
}
export type WildcardCallback = (event: WildcardEvent) => void;

/**
 * Events marked sticky replay their last-emitted payload(s) to a new
 * subscriber immediately upon `on()`, synchronously, before any future
 * event fires. This is for events broadcast from a component that may
 * mount/emit before an interested subscriber has attached — e.g.
 * `<TabStrip>` and `<TabStrip.Panel>` are independent, unrelated subtrees
 * with no DOM or effect-ordering guarantee between them, so a plain
 * pub/sub can permanently miss the initial broadcast depending on which
 * one happens to mount first. Designate an event sticky here, once, rather
 * than negotiating replay per subscription — the contract belongs to the
 * event, not to any particular publisher/subscriber pair.
 *
 * Replay is scoped per-entity: if the event payload has an `id` field
 * (most do — modal, popup, drawer, tab, toast, accordion, menu all key
 * off `id`), the last value is remembered separately for each `id`, and a
 * new subscriber is replayed the last value for *every* known `id`, same
 * as it would receive them as live events — its own filtering logic
 * (e.g. `event.id === groupId`) sorts out which one applies. Events
 * without an `id` field remember a single last value.
 */
const STICKY_EVENTS = new Set<EventKey>(['tab:changed']);

class AIEventBus {
  private listeners: { [K in EventKey]?: Set<EventCallback<K>> } = {};
  private wildcardListeners = new Set<WildcardCallback>();
  private stickyValues: { [K in EventKey]?: Map<string, AIEventMap[K]> } = {};
  // STICKY_EVENTS is a hand-maintained Set, and stickyDiscriminator reads
  // `.id` through an `any` cast (TypeScript can't express "every AIEventMap
  // value this Set could contain must have an id field" on a plain Set
  // literal) -- nothing stops a future sticky event from being added
  // without one. That wouldn't crash: stickyDiscriminator falls back to a
  // single '' key, meaning every distinct instance of that event silently
  // shares one sticky slot instead of being scoped per-entity, exactly the
  // "nothing enforces the two stay in sync" failure mode this whole
  // exercise is about, just for this bus's own sticky mechanism instead of
  // a hand-rolled competitor substitute. Warned once per event key here,
  // dev-only, rather than left to be found by a real, confusing cross-talk
  // bug in a genuinely id-less sticky event later. If a real id-less
  // sticky use case is ever added deliberately, reconsider this condition
  // then -- none exists today.
  private warnedMissingStickyId = new Set<EventKey>();

  private stickyDiscriminator<K extends EventKey>(event: K, payload: AIEventMap[K]): string {
    const id = (payload as any)?.id;
    if (typeof id !== 'string' && isDevBuild() && !this.warnedMissingStickyId.has(event)) {
      this.warnedMissingStickyId.add(event);
      console.warn(
        `AIEventBus: sticky event "${event}" was emitted without a string "id" field. ` +
        `Its last value will be replayed to every new subscriber under one shared slot instead of ` +
        `being scoped per-entity -- confirm this is intentional (a genuinely single, global sticky value), ` +
        `or add an "id" field to this event's payload.`
      );
    }
    return typeof id === 'string' ? id : '';
  }

  /**
   * Subscribe to a strongly-typed event. Returns an unsubscribe function.
   * For events in `STICKY_EVENTS`, immediately replays any already-known
   * last value(s) to `callback` before returning.
   *
   * `'*'` is not a real `EventKey` and is no longer accepted here (it
   * previously reached the wildcard stream via `on('*' as any, cb)`, an
   * internal, type-cast-only mechanism, before `onAny` existed as its own
   * sanctioned API) -- use `onAny`/`useAnyAIEvent` instead. Deliberately
   * not kept as a compatibility shim: toolcrib is vendored via reviewed
   * patches, not an npm dependency under a semver contract, so a consumer
   * project's own AI agent reading this diff is expected to update the
   * one call site rather than have this bus carry a parallel legacy path
   * indefinitely. See AGENTS.md's own note on this policy.
   */
  on<K extends EventKey>(event: K, callback: EventCallback<K>): () => void {
    if (!this.listeners[event]) {
      this.listeners[event] = new Set() as any;
    }
    (this.listeners[event] as Set<EventCallback<K>>).add(callback);

    if (STICKY_EVENTS.has(event)) {
      const stored = this.stickyValues[event];
      if (stored) {
        // Isolated like emit()'s dispatch: a throw here used to escape on()
        // before it returned the unsubscribe function, leaving the callback
        // subscribed with nothing able to remove it (#981).
        stored.forEach(payload => {
          try {
            callback(payload);
          } catch (err) {
            console.error(`Error in AIEventBus subscriber for "${event}" (sticky replay):`, err);
          }
        });
      }
    }

    return () => {
      this.off(event, callback);
    };
  }

  /**
   * Unsubscribe from a strongly-typed event.
   */
  off<K extends EventKey>(event: K, callback: EventCallback<K>): void {
    const set = this.listeners[event];
    if (set) {
      set.delete(callback as any);
    }
  }

  /**
   * Subscribe to every event the bus ever emits, receiving `{ type, detail
   * }` for each one -- `type` is the channel name, `detail` its own
   * unmodified payload. This is the same wildcard mechanism `emit()`
   * already dispatches to internally; exposed here as a real, typed API
   * rather than the `on('*' as any, cb)` cast previously required to reach
   * it. Intended for cross-cutting concerns spanning every channel at once
   * (event monitoring, `useInteractionAnalytics`) rather than reacting to
   * one event.
   */
  onAny(callback: WildcardCallback): () => void {
    this.wildcardListeners.add(callback);
    return () => {
      this.wildcardListeners.delete(callback);
    };
  }

  /**
   * Emit an event payload to all active subscribers.
   */
  emit<K extends EventKey>(event: K, payload: AIEventMap[K]): void {
    if (STICKY_EVENTS.has(event)) {
      if (!this.stickyValues[event]) {
        this.stickyValues[event] = new Map() as any;
      }
      (this.stickyValues[event] as Map<string, AIEventMap[K]>).set(this.stickyDiscriminator(event, payload), payload);
    }

    const set = this.listeners[event];
    if (set) {
      set.forEach(callback => {
        try {
          callback(payload);
        } catch (err) {
          console.error(`Error in AIEventBus subscriber for "${event}":`, err);
        }
      });
    }

    // Notify wildcard subscribers (e.g. for event monitoring, interaction analytics)
    this.wildcardListeners.forEach(callback => {
      try {
        callback({ type: event, detail: payload });
      } catch (err) {
        console.error(`Error in AIEventBus wildcard subscriber for "${event}":`, err);
      }
    });
  }

  /**
   * Remove a single sticky entry for `event`/`id` (or the whole event's
   * sticky map if `id` is omitted). `stickyValues` otherwise only ever
   * grows — every distinct id ever emitted for a sticky event stays
   * remembered for the app's lifetime, which is fine for statically-known,
   * finite ids but a real leak if an id is ever generated per dynamic
   * instance (e.g. one `<TabStrip>` per row in a list that gets created and
   * destroyed repeatedly). The component that owns the id is what knows
   * when it's genuinely done with it — this just gives it a way to say so
   * on unmount rather than the bus guessing.
   */
  clearSticky<K extends EventKey>(event: K, id?: string): void {
    const stored = this.stickyValues[event];
    if (!stored) return;
    if (id === undefined) {
      delete this.stickyValues[event];
    } else {
      stored.delete(id);
    }
  }

  /**
   * Helper methods for AI convenience to trigger common global actions
   */
  openModal(id: string, data?: any) {
    this.emit('modal:shown', { id, data });
  }

  closeModal(id: string) {
    this.emit('modal:hidden', { id });
  }

  openAlertDialog(id: string, data?: any) {
    this.emit('alertdialog:shown', { id, data });
  }

  closeAlertDialog(id: string) {
    this.emit('alertdialog:hidden', { id });
  }

  openDrawer(id: string, position: 'top' | 'right' | 'bottom' | 'left' = 'right', data?: any) {
    this.emit('drawer:shown', { id, position, data });
  }

  closeDrawer(id: string) {
    this.emit('drawer:hidden', { id });
  }

  openCommandPalette(id?: string) {
    this.emit('commandpalette:open', { id });
  }

  openPopup(id: string, targetId?: string, data?: any) {
    this.emit('popup:shown', { id, targetId, data });
  }

  closePopup(id: string) {
    this.emit('popup:hidden', { id });
  }

  navigate(to: string) {
    this.emit('route:navigate', { to });
  }

  requireAuth(reason?: string) {
    this.emit('auth:unauthorized', { reason });
  }

  /** @manifestReturns string (toast id) */
  showToast(message: string, type: SubthemeName = 'info', priority: 'low' | 'medium' | 'high' | 'urgent' = 'medium') {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    this.emit('toast:shown', { id, type, message, priority });
    return id;
  }

  /**
   * One toast for the life of a promise: a loading toast (spinner, no
   * auto-dismiss) while it's pending, updated in place to success or error
   * when it settles, then dismissing on the normal timer. `success`/`error`
   * can be functions of the result or the rejection reason. Returns the
   * same promise, so the caller can still `await` it (a rejection still
   * reaches the caller; it isn't swallowed).
   * @manifestReturns the same promise, for awaiting
   */
  showToastPromise<T>(
    promise: Promise<T>,
    messages: { loading: string; success: string | ((value: T) => string); error: string | ((reason: unknown) => string) }
  ): Promise<T> {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    this.emit('toast:shown', { id, type: 'info', message: messages.loading, loading: true });
    promise.then(
      value => {
        const message = typeof messages.success === 'function' ? messages.success(value) : messages.success;
        this.emit('toast:updated', { id, type: 'success', message, loading: false });
      },
      (reason: unknown) => {
        const message = typeof messages.error === 'function' ? messages.error(reason) : messages.error;
        this.emit('toast:updated', { id, type: 'error', message, loading: false });
      }
    );
    return promise;
  }
}

export const aiBus = /* @__PURE__ */ new AIEventBus();
