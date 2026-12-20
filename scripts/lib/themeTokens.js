/**
 * `themeSystem.tokens` of ai-docs/component-manifest.json: one `{name, kind,
 * slice, group}` entry per variable a built-in theme slice owns.
 *
 * The facts are computed (the registry's `ownedVars`, each group's `kinds`),
 * so unlike the rest of the manifest they are read from the running objects,
 * not from the syntax tree: Vite's SSR loader executes the TypeScript in
 * place, with no build step.
 */
import path from 'node:path';
import { createServer } from 'vite';
import { ROOT, builtInSliceFiles } from './extract.js';

/**
 * Entries in registration order, then group declaration order, then `vars`
 * order.
 */
export async function generateThemeTokens() {
  const server = await createServer({
    configFile: false,
    envFile: false,
    root: ROOT,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const load = (file) => server.ssrLoadModule(`/${path.relative(ROOT, file).split(path.sep).join('/')}`);
    const themeFile = (name) => load(path.join(ROOT, 'src', 'theme', name));
    const { ensureThemeSlicesRegistered } = await themeFile('registerThemeSlices.ts');
    const { globalThemeSliceRegistry } = await themeFile('slice.ts');
    ensureThemeSlicesRegistered();

    // The registry holds each slice's theme adapter; the kinds are on the grouped slice it came from.
    const grouped = new Map();
    for (const file of builtInSliceFiles()) {
      for (const value of Object.values(await load(file))) {
        if (value?.groups && value.theme) grouped.set(value.id, value);
      }
    }

    return globalThemeSliceRegistry.getAll().flatMap(({ id, ownedVars }) =>
      Object.entries(ownedVars).flatMap(([group, names]) =>
        names.map((name) => {
          const kind = grouped.get(id)?.groups[group]?.kinds[name];
          if (!kind) throw new Error(`generateThemeTokens: no kind for '${name}' of ${id}.${group}`);
          return { name, kind, slice: id, group };
        })
      )
    );
  } finally {
    await server.close();
  }
}
