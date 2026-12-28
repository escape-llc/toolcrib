// Shared hydration harness (issue #1371, law T109). Test infrastructure: never vendored.
//
//   renderOnServer(ui)            renderToString with window/document/localStorage undefined
//   hydrateAndCollect(html, el)   mount server HTML, hydrate, return every hydration complaint
//   serverRender(el)              renderToString parsed into a DocumentFragment (globals untouched)
//   installIcuWhitespace(mode)    simulate differing ICU whitespace in Intl date/number formatters
import type { ReactElement } from 'react';
import { vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { act } from '@testing-library/react';
import { parseHTML } from './documentStyles';

/** Union of the hydration complaint patterns; `#418` is React's minified text-mismatch error code. */
export const HYDRATION = /hydrat|did not match|didn't match|server rendered|server-rendered|#418/i;

const SERVER_GLOBALS = ['window', 'document', 'localStorage'] as const;

/** Server-renders with window, document and localStorage undefined; restores exactly those three. */
export function renderOnServer(ui: ReactElement): string {
  const saved = SERVER_GLOBALS.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
  try {
    for (const k of SERVER_GLOBALS) {
      Object.defineProperty(globalThis, k, { value: undefined, configurable: true, writable: true, enumerable: true });
    }
    const html = renderToString(ui);
    if (html === '') throw new Error('server render produced no HTML');
    return html;
  } finally {
    for (const [k, d] of saved) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete (globalThis as Record<string, unknown>)[k];
    }
  }
}

export interface HydrateOptions {
  /** Wait after hydration, in ms. Default 50. */
  settleMs?: number;
  /** Synchronous; runs after the server HTML is mounted and before hydrateRoot. */
  beforeHydrate?: (container: HTMLElement) => void;
  /** Runs after settling, before unmount, with the hydrated container. */
  inspect?: (container: HTMLElement) => void | Promise<void>;
}

/** Hydrates server HTML with `element` and returns every hydration complaint (empty means clean). */
export async function hydrateAndCollect(html: string, element: ReactElement, options: HydrateOptions = {}): Promise<string[]> {
  const { settleMs = 50, beforeHydrate, inspect } = options;
  const complaints: string[] = [];
  const previous = console.error;
  const spy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    const line = args.map(String).join(' ');
    if (HYDRATION.test(line)) complaints.push(line.slice(0, 400));
    else previous(...args);
  });
  const container = document.createElement('div');
  let root: ReturnType<typeof hydrateRoot> | undefined;
  try {
    container.innerHTML = html;
    document.body.appendChild(container);
    beforeHydrate?.(container);
    await act(async () => {
      root = hydrateRoot(container, element, {
        onRecoverableError: (e) => complaints.push(`onRecoverableError: ${String(e).slice(0, 400)}`),
      });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, settleMs));
    });
    await inspect?.(container);
    return complaints;
  } finally {
    spy.mockRestore();
    // A hoisted sheet is recorded as loaded for the whole document; keep the server's sheets for later cases.
    document.head.append(...container.querySelectorAll('style[data-href]'));
    await act(async () => root?.unmount());
    container.remove();
  }
}

/** Server-renders `el` and parses it; console.error is silenced (SSR layout-effect notices are not failures). */
export function serverRender(el: ReactElement): DocumentFragment {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    return parseHTML(renderToString(el));
  } finally {
    spy.mockRestore();
  }
}

export type IcuMode = 'real' | 'nnbsp' | 'nbsp' | 'space';

const NNBSP = '\u202f';
const NBSP = '\u00a0';

export interface IcuHandle {
  set(mode: IcuMode): void;
  restore(): void;
}

interface IcuState {
  mode: IcuMode;
  dtfParts: typeof Intl.DateTimeFormat.prototype.formatToParts;
  nfParts: typeof Intl.NumberFormat.prototype.formatToParts;
  dtfFormat: PropertyDescriptor;
  nfFormat: PropertyDescriptor;
}

let icu: IcuState | undefined;

function rewrite(s: string): string {
  switch (icu?.mode) {
    case 'nnbsp':
      return s.split(' ').join(NNBSP);
    case 'nbsp':
      return s.split(' ').join(NBSP);
    case 'space':
      return s.split(NNBSP).join(' ').split(NBSP).join(' ');
    default:
      return s;
  }
}

function rewriteParts<T extends { value: string }>(parts: T[]): T[] {
  return icu?.mode === 'real' ? parts : parts.map((p) => ({ ...p, value: rewrite(p.value) }));
}

function uninstall(): void {
  if (!icu) return;
  Intl.DateTimeFormat.prototype.formatToParts = icu.dtfParts;
  Intl.NumberFormat.prototype.formatToParts = icu.nfParts;
  Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', icu.dtfFormat);
  Object.defineProperty(Intl.NumberFormat.prototype, 'format', icu.nfFormat);
  icu = undefined;
}

/**
 * Wraps the Intl formatters so their whitespace follows `mode`, read when a formatter is called.
 * A second install shares the first's wrappers; any restore returns the originals.
 */
export function installIcuWhitespace(mode: IcuMode = 'real'): IcuHandle {
  if (!icu) {
    const state: IcuState = {
      mode,
      dtfParts: Intl.DateTimeFormat.prototype.formatToParts,
      nfParts: Intl.NumberFormat.prototype.formatToParts,
      dtfFormat: Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype, 'format')!,
      nfFormat: Object.getOwnPropertyDescriptor(Intl.NumberFormat.prototype, 'format')!,
    };
    icu = state;
    Intl.DateTimeFormat.prototype.formatToParts = function (this: Intl.DateTimeFormat, ...a) {
      return rewriteParts(state.dtfParts.apply(this, a));
    };
    Intl.NumberFormat.prototype.formatToParts = function (this: Intl.NumberFormat, ...a) {
      return rewriteParts(state.nfParts.apply(this, a));
    };
    for (const [proto, desc] of [
      [Intl.DateTimeFormat.prototype, state.dtfFormat],
      [Intl.NumberFormat.prototype, state.nfFormat],
    ] as const) {
      Object.defineProperty(proto, 'format', {
        ...desc,
        get(this: object) {
          const fn = (desc.get as () => (v?: unknown) => string).call(this);
          return (v?: unknown) => rewrite(fn(v));
        },
      });
    }
  } else {
    icu.mode = mode;
  }
  return {
    set(next) {
      if (icu) icu.mode = next;
    },
    restore: uninstall,
  };
}

/** Installs, runs `fn`, and always restores the original formatters. */
export async function withIcuWhitespace<T>(mode: IcuMode, fn: (handle: IcuHandle) => T | Promise<T>): Promise<T> {
  const handle = installIcuWhitespace(mode);
  try {
    return await fn(handle);
  } finally {
    handle.restore();
  }
}
