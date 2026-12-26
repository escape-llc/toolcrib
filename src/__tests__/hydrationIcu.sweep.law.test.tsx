/**
 * Issue #1351, extends law T109 (Hydration) to every component.
 *
 * Every case of `testUtils/everyComponent.tsx`, under `ToolcribProvider`, server rendered and then hydrated,
 * raises no recoverable error and no hydration `console.error`, whichever of U+202F, U+0020 or U+00A0 the
 * date and number formatters return on the server and on the client (Node and browser ICU data differ).
 *
 * Sources outside the code: React 19 `hydrateRoot` and `renderToString` contract (as T109); the #1351 contract.
 *
 * Seams (test-author):
 *  - The ICU difference is simulated by wrapping `formatToParts` and `format` of `Intl.DateTimeFormat` and
 *    `Intl.NumberFormat`: 'nnbsp' turns every U+0020 into U+202F, 'nbsp' every U+0020 into U+00A0, 'space'
 *    turns every U+202F and U+00A0 into U+0020, 'real' leaves the formatter's own output.
 *  - The server render runs with `window`, `document` and `localStorage` undefined, as on a server.
 *  - One test per case loops the mode pairs, so a failing component is named and the runtime stays bounded.
 */
import type { ReactElement } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { act } from '@testing-library/react';
import { ToolcribProvider } from '../components/ToolcribProvider/ToolcribProvider';
import { CASES } from './testUtils/everyComponent';

type Mode = 'real' | 'nnbsp' | 'space' | 'nbsp';

const NNBSP = '\u202F';
const NBSP = '\u00A0';
const HYDRATION = /hydrat|did not match|didn't match|server rendered|server-rendered|#418/i;

const PAIRS: Array<[Mode, Mode]> = [
  ['real', 'real'],
  ['nnbsp', 'space'],
  ['space', 'nnbsp'],
  ['nbsp', 'space'],
  ['space', 'nbsp'],
];

let mode: Mode = 'real';

function rewrite(s: string): string {
  if (mode === 'real') return s;
  if (mode === 'nnbsp') return s.split(' ').join(NNBSP);
  if (mode === 'nbsp') return s.split(' ').join(NBSP);
  return s.split(NNBSP).join(' ').split(NBSP).join(' ');
}

type Parts = Intl.DateTimeFormatPart[] | Intl.NumberFormatPart[];
const dtfParts = Intl.DateTimeFormat.prototype.formatToParts;
const nfParts = Intl.NumberFormat.prototype.formatToParts;
const dtfFormat = Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype, 'format')!;
const nfFormat = Object.getOwnPropertyDescriptor(Intl.NumberFormat.prototype, 'format')!;

function rewriteParts<T extends Parts>(parts: T): T {
  if (mode === 'real') return parts;
  return parts.map((p) => ({ ...p, value: rewrite(p.value) })) as unknown as T;
}

function install() {
  Intl.DateTimeFormat.prototype.formatToParts = function (this: Intl.DateTimeFormat, ...a) {
    return rewriteParts(dtfParts.apply(this, a));
  };
  Intl.NumberFormat.prototype.formatToParts = function (this: Intl.NumberFormat, ...a) {
    return rewriteParts(nfParts.apply(this, a));
  };
  for (const [proto, desc] of [
    [Intl.DateTimeFormat.prototype, dtfFormat],
    [Intl.NumberFormat.prototype, nfFormat],
  ] as const) {
    Object.defineProperty(proto, 'format', {
      ...desc,
      get(this: object) {
        const fn = (desc.get as () => (v?: unknown) => string).call(this);
        return (v?: unknown) => rewrite(fn(v));
      },
    });
  }
}

function restore() {
  Intl.DateTimeFormat.prototype.formatToParts = dtfParts;
  Intl.NumberFormat.prototype.formatToParts = nfParts;
  Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', dtfFormat);
  Object.defineProperty(Intl.NumberFormat.prototype, 'format', nfFormat);
  mode = 'real';
}

afterEach(() => {
  restore();
  document.body.innerHTML = '';
});

function renderOnServer(ui: ReactElement): string {
  vi.stubGlobal('window', undefined);
  vi.stubGlobal('document', undefined);
  vi.stubGlobal('localStorage', undefined);
  try {
    const html = renderToString(ui);
    if (!html) throw new Error('server render produced no HTML');
    return html;
  } finally {
    vi.unstubAllGlobals();
  }
}

async function complaintsFor(make: () => ReactElement, server: Mode, client: Mode): Promise<string[]> {
  install();
  mode = server;
  const html = renderOnServer(make());
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.appendChild(container);

  mode = client;
  const complaints: string[] = [];
  const consoleError = console.error;
  const spy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    const line = args.map(String).join(' ');
    if (HYDRATION.test(line)) complaints.push(line.slice(0, 400));
    else consoleError(...args);
  });
  let root: ReturnType<typeof hydrateRoot> | undefined;
  try {
    await act(async () => {
      root = hydrateRoot(container, make(), {
        onRecoverableError: (e) => complaints.push(`onRecoverableError: ${String(e).slice(0, 400)}`),
      });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    return complaints;
  } finally {
    spy.mockRestore();
    // A hoisted sheet is recorded as loaded for the whole document; keep the server's sheets for later cases.
    document.head.append(...container.querySelectorAll('style[data-href]'));
    await act(async () => root?.unmount());
    container.remove();
    restore();
  }
}

describe('T109 hydration under differing ICU whitespace, every component (#1351)', () => {
  it('has cases to sweep', () => {
    expect(CASES.length).toBeGreaterThan(0);
  });

  it('the simulation rewrites formatter output (control)', () => {
    install();
    mode = 'nnbsp';
    const parts = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: 'numeric', hourCycle: 'h12' }).formatToParts(
      new Date(2020, 0, 1, 14, 30),
    );
    expect(parts.some((p) => p.value.includes(NNBSP))).toBe(true);
    mode = 'nbsp';
    expect(new Intl.NumberFormat('en-US').format(1234.5)).toBe('1,234.5');
    expect(new Intl.DateTimeFormat('en-US', { dateStyle: 'long' }).format(new Date(2020, 0, 1))).toContain(NBSP);
  });

  it.each(CASES.map((c) => [`${c.component}: ${c.variant}`, c] as const))(
    '%s hydrates cleanly in every ICU mode pair',
    async (_label, c) => {
      const failures: string[] = [];
      for (const [s, cl] of PAIRS) {
        const complaints = await complaintsFor(() => <ToolcribProvider>{c.ui()}</ToolcribProvider>, s, cl);
        if (complaints.length) failures.push(`${s}->${cl}: ${complaints[0]}`);
      }
      expect(failures, 'hydration complaints per server->client mode').toEqual([]);
    },
    60_000,
  );
});
