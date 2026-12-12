'use client';

import type { ReactNode } from 'react';
import { ToolcribProvider } from '#toolcrib';

const initialParameters = {
  marginMode: { base: 'sm' as const, lg: 'md' as const },
};

// The client half of ai-docs/examples/ssr-theme-injection.md's documented
// pattern: <ToolcribProvider> around the tree, rendered on the server and
// hydrated with the same initialParameters.
export function Providers({ children }: { children: ReactNode }) {
  return <ToolcribProvider theme={{ initialParameters }}>{children}</ToolcribProvider>;
}
