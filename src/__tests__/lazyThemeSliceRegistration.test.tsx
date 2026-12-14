import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { rootVar } from './testUtils/documentStyles';

// #1033: importing the barrel's theme modules must not populate the global
// slice registry (a module-scope side effect no bundler can drop); every
// reader populates it on demand, with identical results.
describe('theme slice registration is lazy and idempotent (#1033)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('importing the registration module, serverThemeCSS and themeContext registers nothing', async () => {
    const { globalThemeSliceRegistry } = await import('../theme/slice');
    await import('../theme/registerThemeSlices');
    await import('../theme/serverThemeCSS');
    await import('../theme/themeContext');
    expect(globalThemeSliceRegistry.getAll()).toHaveLength(0);
  });

  it('ensureThemeSlicesRegistered registers every built-in slice once', async () => {
    const { globalThemeSliceRegistry } = await import('../theme/slice');
    const { ensureThemeSlicesRegistered } = await import('../theme/registerThemeSlices');
    ensureThemeSlicesRegistered();
    const ids = globalThemeSliceRegistry.getAll().map(s => s.id);
    expect(ids.length).toBeGreaterThan(30);
    ensureThemeSlicesRegistered();
    expect(globalThemeSliceRegistry.getAll().map(s => s.id)).toEqual(ids);
  });

  it('computeServerThemeCSS populates the registry itself and matches ThemeProvider:root variables', async () => {
    const { globalThemeSliceRegistry } = await import('../theme/slice');
    const { computeServerThemeCSS } = await import('../theme/serverThemeCSS');
    expect(globalThemeSliceRegistry.getAll()).toHaveLength(0);
    const server = computeServerThemeCSS();
    expect(globalThemeSliceRegistry.getAll().length).toBeGreaterThan(30);
    expect(server.rootVariablesCSS).toContain('--ai-');

    const { ThemeProvider } = await import('../theme/themeContext');
    document.documentElement.removeAttribute('style');
    render(<ThemeProvider><div /></ThemeProvider>);
    // Every variable the server computed is applied identically by the provider. The base rule only: the `@media`
    // blocks after it (#1308 A10) apply at other viewports.
    const decls = server.rootVariablesCSS.split('@media')[0].match(/(--ai-[\w-]+):\s*([^;]+);/g) ?? [];
    expect(decls.length).toBeGreaterThan(50);
    for (const d of decls) {
      const [, name, value] = d.match(/(--ai-[\w-]+):\s*([^;]+);/)!;
      expect(rootVar(name), name).toBe(value.trim());
    }
  });

  it('an app slice registered at module scope (before the built-ins) still comes last and wins on a shared id or variable', async () => {
    const { globalThemeSliceRegistry } = await import('../theme/slice');
    const { ensureThemeSlicesRegistered } = await import('../theme/registerThemeSlices');
    const appSlice = {
      id: 'app-priority', name: 'Priority', category: 'Data Display' as const,
      defaultState: {}, getCSSVariables: () => ({ '--ai-padding-md': 'APP' }),
    };
    const replacement = {
      id: 'card', name: 'Card (app)', category: 'Containers' as const,
      defaultState: {}, getCSSVariables: () => ({}),
    };
    globalThemeSliceRegistry.register(appSlice);
    globalThemeSliceRegistry.register(replacement);
    ensureThemeSlicesRegistered();

    const ids = globalThemeSliceRegistry.getAll().map(s => s.id);
    expect(ids.slice(-2)).toEqual(['app-priority', 'card']);
    expect(globalThemeSliceRegistry.get('card')).toBe(replacement);
    const vars = globalThemeSliceRegistry.computeAllVariables({}, {} as never);
    expect(vars['--ai-padding-md']).toBe('APP');
  });

  it('ThemeProvider alone (no server call, nothing registered up front) registers the slices', async () => {
    const { globalThemeSliceRegistry } = await import('../theme/slice');
    const { ThemeProvider } = await import('../theme/themeContext');
    expect(globalThemeSliceRegistry.getAll()).toHaveLength(0);
    render(<ThemeProvider><div /></ThemeProvider>);
    expect(globalThemeSliceRegistry.getAll().length).toBeGreaterThan(30);
  });
});
