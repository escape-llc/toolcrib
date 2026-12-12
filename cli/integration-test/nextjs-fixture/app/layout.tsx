import { Text } from '#toolcrib';
import { Providers } from './providers';
// app/demo.css is not committed -- copied in from the repo's own demo/
// by run-nextjs-fixture.mjs before this gets built. See this directory's
// README for why.
import './demo.css';

// A default (Server Component) root layout -- this is deliberately NOT
// marked 'use client', the same shape as the real reproduction that found
// the original 'use client' gap (see AGENTS.md). Its own import from
// #toolcrib is what puts the barrel in the server graph. The theme needs no
// step here: <ToolcribProvider> renders its CSS into the server HTML. See
// ai-docs/examples/ssr-theme-injection.md.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          {children}
          <noscript>
            <Text>This demo needs JavaScript.</Text>
          </noscript>
        </Providers>
      </body>
    </html>
  );
}
