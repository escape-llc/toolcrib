## 1. Root Setup

Wrap your app root in `<ToolcribProvider>` exactly once — components will throw ("must be used within a ...Provider") or silently no-op without it:

```tsx
import { ToolcribProvider } from '#toolcrib';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <ToolcribProvider>
    <App />
  </ToolcribProvider>
);
```

`ToolcribProvider` composes `ThemeProvider` > `ToastProvider` > `LocaleProvider` > your app + `ToastContainer`, in the one correct nesting order, so there's no separate `ToastContainer` to remember and no ordering to get wrong. (Omitting it used to be a common silent failure with manual wiring: `aiBus.showToast()` / `addToast()` still updated state and emitted bus events, but nothing appeared on screen.) Its own `theme`/`toast`/`strings` props pass straight through to the underlying providers — `theme` takes everything `ThemeProvider` itself accepts (`initialParameters`, `initialSliceStates`, `targetDocument`), `toast` takes everything `ToastProvider` accepts (`defaultAnchor`), `strings` takes a `LocaleStringsOverride` (see below).

For advanced composition — interleaving with a Router, Redux, or an Auth context at a specific nesting depth — `ThemeProvider`, `ToastProvider`, and `ToastContainer` are still individually exported and can be wired by hand in whatever order your app needs:

```tsx
import { ThemeProvider, ToastProvider, ToastContainer } from '#toolcrib';

<ThemeProvider>
  <ToastProvider>
    <App />
    <ToastContainer />
  </ToastProvider>
</ThemeProvider>
```

`ThemeProvider` injects the HSV-derived CSS variables at `:root` on mount — nothing themed will render correctly without it. `ThemeProvider` (or `ToolcribProvider`) is required at the root: components read the scale tokens (`--ai-radius-*`, `--ai-padding-*`, `--ai-margin-*`, `--ai-shadow-*`) with no fallback value, so rendering without a provider is unsupported. `ToastProvider` + `ToastContainer` are independent of `ThemeProvider` but must both be present together (the provider holds state; the container renders it). That injection is client-only, so a server-rendered page (Next.js, Remix) flashes unthemed content until hydration — `computeServerThemeCSS()` computes the same CSS as plain text for your own SSR framework to render synchronously instead. See `ai-docs/examples/ssr-theme-injection.md` for the full pattern, including which element ids matter for hydration to recognize it without duplicating.

For triggering navigation from anywhere in the tree via `aiBus.navigate()` — a `CommandPalette` item, a toast action, a modal confirm handler — mount `<RouterAdapterProvider adapter={...}>` once inside your actual router's tree (supplying `navigate` from whatever router library you use) and call `useRouterBridge()` once beneath it. See `ai-docs/examples/router-integration.md` for the full pattern, including controlled-overlay and `TabStrip` URL-sync approaches that don't need the event bus at all.

`<LocaleProvider strings={...}>` batch-overrides every localizable UI chrome string (`Pagination`'s "Previous page", `Tree`'s root `aria-label`, and others) in one place — pass it directly to `ToolcribProvider`'s own `strings` prop, or mount `<LocaleProvider>` standalone for advanced composition. Optional and graceful like `RouterAdapterProvider`, not required-and-throws like `ThemeProvider`: every string already has a harmless English default, so not mounting it changes nothing. Distinct from `<Calendar>`'s own `locale` prop (a BCP 47 tag for real date-name localization, untouched by this). See `ai-docs/examples/locale-provider.md`.

`aiBus.requireAuth(reason?)` announces that the current session/request is unauthorized (an API 401, a token expiry) from wherever that check actually happens, without prop-drilling a callback down to it — a persistently-mounted listener elsewhere in the tree decides what "unauthorized" means for your app. See `ai-docs/examples/auth-unauthorized.md`. `aiBus.onAny(...)`/`useAnyAIEvent(...)` (the wildcard subscription every event already passes through) is the same shape of mechanism generalized to forwarding toolcrib's whole event vocabulary somewhere else — see `ai-docs/examples/wildcard-event-monitoring.md`. For the specific case of reporting real end-user interaction analytics to your own destination, `useInteractionAnalytics(report, options?)` builds on that same wildcard stream but adds the privacy discipline that raw forwarding doesn't have for free: it reports event type plus a small, fixed allowlist of static identifier fields (`id`/`formId`/`name`/`componentName`) by default, never a raw payload — several channels carry real end-user data (`form:submitted.values`, `toast:shown.message`, every `*:changed` event's own `value`) or a raw DOM node (`element:resized`'s `target`) that a naive forwarder would leak. Pass `{ sanitize: (type, payload) => ... }` to replace the default allowlist entirely — call `defaultInteractionAnalyticsSanitizer(type, payload)` yourself first if you want the safe default plus a few more fields, rather than reimplementing it.
