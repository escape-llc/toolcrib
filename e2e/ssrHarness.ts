import { test } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export type RenderHarness = (props: { scenario: string; nonce?: string }) => string;

export interface SsrHarnessOptions {
  /** Harness directory name: builds `demo/harness/<name>/entry-{client,server}.tsx` into `node_modules/.<name>-<parallelIndex>`. */
  name: string;
  /** The one path the spec's page handler serves; every other path is a static file from the client build, or 404. */
  route: string;
  /** Serves `route`: the spec's scenario whitelist, nonce/CSP logic and HTML template live here. */
  page: (url: URL, res: http.ServerResponse, renderHarness: RenderHarness) => void;
}

/**
 * Builds a demo harness for server rendering (a client bundle and a server
 * bundle with Vite) and serves it from its own HTTP server: the spec's `page`
 * handler at `route`, the client bundle's files otherwise. Call it at the
 * top level of a spec: it registers that file's `beforeAll`/`afterAll` and
 * keeps its state in the returned object, nothing at module level.
 */
export function ssrHarness({ name, route, page }: SsrHarnessOptions): { readonly origin: string } {
  let renderHarness: RenderHarness;
  let outDir = '';
  let server: http.Server;
  let origin = '';

  function serve(req: http.IncomingMessage, res: http.ServerResponse) {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname !== route) {
      const file = path.join(outDir, 'client', path.basename(url.pathname));
      if (!fs.existsSync(file)) {
        res.statusCode = 404;
        res.end('not found');
        return;
      }
      res.setHeader('content-type', 'text/javascript');
      res.end(fs.readFileSync(file));
      return;
    }
    page(url, res, renderHarness);
  }

  test.beforeAll(async ({}, info) => {
    test.setTimeout(180_000);
    // Inside node_modules so the server bundle's bare imports (react, ...) resolve.
    outDir = path.join(ROOT, 'node_modules', `.${name}-${info.parallelIndex}`);
    const shared = { root: ROOT, configFile: false as const, logLevel: 'error' as const, base: '/' };
    await build({
      ...shared,
      build: {
        outDir: path.join(outDir, 'client'),
        emptyOutDir: true,
        rollupOptions: {
          input: path.join(ROOT, `demo/harness/${name}/entry-client.tsx`),
          output: { entryFileNames: 'client.js', chunkFileNames: '[name]-[hash].js', assetFileNames: '[name]-[hash][extname]' },
        },
        assetsDir: '.',
      },
    });
    await build({
      ...shared,
      build: {
        outDir: path.join(outDir, 'server'),
        emptyOutDir: true,
        ssr: path.join(ROOT, `demo/harness/${name}/entry-server.tsx`),
        rollupOptions: { output: { entryFileNames: 'server.mjs' } },
      },
    });
    ({ renderHarness } = await import(pathToFileURL(path.join(outDir, 'server', 'server.mjs')).href));
    server = http.createServer((req, res) => {
      try {
        serve(req, res);
      } catch (e) {
        console.error(e);
        res.statusCode = 500;
        res.end('internal server error');
      }
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  test.afterAll(async () => {
    server?.closeAllConnections();
    await new Promise<void>(resolve => (server ? server.close(() => resolve()) : resolve()));
  });

  return {
    get origin() {
      return origin;
    },
  };
}
