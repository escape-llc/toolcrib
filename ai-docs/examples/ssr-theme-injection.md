<!-- Generated from ai-docs/templates/examples/ssr-theme-injection.md.hbs via `npm run generate-docs` -- do not hand-edit; edit the .hbs template and regenerate instead. -->

# Worked Example: Server Rendering

There is nothing to do. `<ThemeProvider>` (and so `<ToolcribProvider>`)
renders its CSS as `<style>` elements before its children, and components
render their own sheets, so a server-rendered page (Next.js, Remix) is themed
in the first response, with JavaScript not yet running.

```tsx
// app/providers.tsx
'use client';
import { ToolcribProvider } from '#toolcrib';

export function Providers({ children }: { children: React.ReactNode }) {
  const initialParameters = { baseColor: { h: 217, s: 76, v: 96 }, isDarkMode: true };
  return <ToolcribProvider theme={{ initialParameters }}>{children}</ToolcribProvider>;
}
```

```tsx
// app/layout.tsx
import { Providers } from './providers';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
```

React 19 is required.

## Delete the old manual recipe

Earlier releases had you call `computeServerThemeCSS()` in your layout and
render its fields into `<style id={TOOLCRIB_..._STYLE_ID}>` tags in `<head>`.
Delete that code: the provider now renders the same sheets itself, and a
second copy under the same ids duplicates them. `computeServerThemeCSS` is
still exported, for code that needs the theme's CSS as text.

## The server has to know what the client knows

The server HTML carries the theme given by `initialParameters` and
`initialSliceStates`. A theme the client applies later (a user's saved
preference read from `localStorage`) repaints after hydration; to avoid that,
keep the preference somewhere the server can read (a cookie) and pass it as
`initialParameters`. Treat such per-user data as untrusted: a value that
could break out of its declaration is dropped, but validate it anyway.

## Cascade: what wins

- Root variables are declared with `:where(:root)`, which has no specificity,
  so your own `:root { --ai-...: ... }` rule wins, wherever it sits.
- Component sheets load ahead of your app's CSS, so your rule wins a tie.
- Write theme overrides outside any `@layer`: an unlayered rule beats every
  layered one, so a layered override loses to toolcrib's sheets.

## Content-Security-Policy

Pass your request's nonce as `nonce` (`ToolcribProvider`'s `theme.nonce`); every
`<style>` element toolcrib creates carries it. A nonce cannot cover `style`
attributes, and server HTML is full of them, so a server-rendered app under a
nonce-only policy also needs `style-src-attr 'unsafe-inline'`:

```
style-src 'self' 'nonce-<per-request>'; style-src-attr 'unsafe-inline'
```
