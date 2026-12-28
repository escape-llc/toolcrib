// Tests for the shared hydration harness (testUtils/hydration.ts), issue #1371.
// Law: T109 (hydration: server render and first client render agree). The harness carries that
// law's detection, so these tests prove it detects a real mismatch, never swallows an unrelated
// console.error, restores everything it touches, and simulates ICU whitespace faithfully.
//
// API under test (designed here, from the contract in the issue):
//   renderOnServer(ui): string
//   hydrateAndCollect(html, element, { settleMs = 50, beforeHydrate(container), inspect(container) }): Promise<string[]>
//   serverRender(el): DocumentFragment
//   HYDRATION: RegExp
//   installIcuWhitespace(mode = 'real'): { set(mode), restore() }
//   withIcuWhitespace(mode, fn(handle)): Promise<T>   (installs, runs, always restores)
// Modes: 'real' | 'nnbsp' | 'nbsp' | 'space'.
//
// Frozen misreadings M1..M6 (issue comment 8153529045) are named in the titles they must fail.
import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  renderOnServer,
  hydrateAndCollect,
  serverRender,
  HYDRATION,
  installIcuWhitespace,
  withIcuWhitespace,
} from './testUtils/hydration';

const NNBSP = '\u202f';
const NBSP = '\u00a0';

/** Runs fn with a recording stand-in as the "previous" console.error; restores the real one. */
async function withPreviousConsole<T>(fn: (calls: unknown[][], previous: typeof console.error) => Promise<T> | T): Promise<T> {
  const real = console.error;
  const calls: unknown[][] = [];
  const previous = (...args: unknown[]) => {
    calls.push(args);
  };
  console.error = previous;
  try {
    return await fn(calls, previous);
  } finally {
    console.error = real;
  }
}

// Differs between server (window stubbed undefined) and client.
function Probe() {
  return <p>{typeof window === 'undefined' ? 'server' : 'client'}</p>;
}
function Same() {
  return <p>same</p>;
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
  document.head.querySelectorAll('style[data-href]').forEach((s) => s.remove());
});

describe('T109 harness H1 renderOnServer', () => {
  it('renders the markup', () => {
    expect(renderOnServer(<Same />)).toContain('same');
  });

  it('stubs window, document and localStorage to undefined while rendering', () => {
    const seen: string[] = [];
    function Spy() {
      seen.push(typeof window, typeof document, typeof localStorage);
      return <p>x</p>;
    }
    renderOnServer(<Spy />);
    expect(seen).toEqual(['undefined', 'undefined', 'undefined']);
  });

  it('restores the three globals afterwards', () => {
    const w = window;
    const d = document;
    const l = localStorage;
    renderOnServer(<Same />);
    expect(window).toBe(w);
    expect(document).toBe(d);
    expect(localStorage).toBe(l);
  });

  it('M2: restores the globals even when the render throws', () => {
    const w = window;
    const d = document;
    const l = localStorage;
    function Boom(): never {
      throw new Error('boom');
    }
    expect(() => renderOnServer(<Boom />)).toThrow('boom');
    expect(typeof window).toBe('object');
    expect(window).toBe(w);
    expect(document).toBe(d);
    expect(localStorage).toBe(l);
  });

  it('M2: leaves a stub the caller installed before the call in place (no unstubAllGlobals)', () => {
    vi.stubGlobal('toolcribCallerStub', 42);
    renderOnServer(<Same />);
    expect((globalThis as Record<string, unknown>).toolcribCallerStub).toBe(42);
  });

  it('throws when the HTML is empty', () => {
    expect(() => renderOnServer(null as never)).toThrow();
    function Empty() {
      return null;
    }
    expect(() => renderOnServer(<Empty />)).toThrow();
  });
});

describe('T109 harness H2d HYDRATION', () => {
  it.each([
    'Hydration failed because the server rendered text',
    'Text content did not match',
    "Text content didn't match",
    'the server rendered HTML',
    'a server-rendered tree',
    'Minified React error #418; visit',
    'A tree HYDRATED with problems',
  ])('matches %s', (msg) => {
    expect(HYDRATION.test(msg)).toBe(true);
  });

  it('does not match an unrelated message', () => {
    expect(HYDRATION.test('Warning: an update was not wrapped in act')).toBe(false);
  });
});

describe('T109 harness H2 hydrateAndCollect', () => {
  it('control: a clean hydration reports zero complaints', async () => {
    const html = renderOnServer(<Same />);
    expect(await hydrateAndCollect(html, <Same />)).toEqual([]);
  });

  it('a real server/client text mismatch is reported (H2b, onRecoverableError source)', async () => {
    const html = renderOnServer(<Probe />);
    expect(html).toContain('server');
    const complaints = await hydrateAndCollect(html, <Probe />);
    expect(complaints.length).toBeGreaterThan(0);
    expect(complaints.every((c) => typeof c === 'string')).toBe(true);
  });

  it('H2b: a matching console.error during hydration is collected', async () => {
    function Noisy() {
      if (typeof window !== 'undefined') console.error('Warning: a tree hydrated but did not match');
      return <p>same</p>;
    }
    await withPreviousConsole(async (calls) => {
      const complaints = await hydrateAndCollect(renderOnServer(<Noisy />), <Noisy />);
      expect(complaints.some((c) => /did not match/.test(c))).toBe(true);
      expect(calls).toEqual([]);
    });
  });

  it('M1: a non-matching console.error reaches the previous console.error, all arguments intact', async () => {
    const marker = new Error('marker');
    function Unrelated() {
      if (typeof window !== 'undefined') console.error('unrelated problem %s', 'arg', marker);
      return <p>same</p>;
    }
    await withPreviousConsole(async (calls, previous) => {
      const complaints = await hydrateAndCollect(renderOnServer(<Unrelated />), <Unrelated />);
      expect(complaints).toEqual([]);
      expect(calls).toContainEqual(['unrelated problem %s', 'arg', marker]);
      // H2f: the spy is gone afterwards; the previous one is back in place.
      expect(console.error).toBe(previous);
    });
  });

  it('H2a: the container is attached to document.body while hydrating, and removed afterwards', async () => {
    let seenConnected = false;
    let container: HTMLElement | null = null;
    await hydrateAndCollect(renderOnServer(<Same />), <Same />, {
      inspect: (c: HTMLElement) => {
        container = c;
        seenConnected = c.isConnected && document.body.contains(c);
      },
    });
    expect(seenConnected).toBe(true);
    expect(container).not.toBeNull();
    expect((container as unknown as HTMLElement).isConnected).toBe(false);
  });

  it('H2e: inspect sees the hydrated container before it is unmounted', async () => {
    let text = '';
    await hydrateAndCollect(renderOnServer(<Same />), <Same />, {
      inspect: (c: HTMLElement) => {
        text = c.textContent ?? '';
      },
    });
    expect(text).toBe('same');
  });

  it('H2a: settles for 50 ms by default and for the caller value when given', async () => {
    const spy = vi.spyOn(globalThis, 'setTimeout');
    try {
      await hydrateAndCollect(renderOnServer(<Same />), <Same />);
      expect(spy.mock.calls.some((c) => c[1] === 50)).toBe(true);
      spy.mockClear();
      await hydrateAndCollect(renderOnServer(<Same />), <Same />, { settleMs: 20 });
      expect(spy.mock.calls.some((c) => c[1] === 20)).toBe(true);
      expect(spy.mock.calls.some((c) => c[1] === 50)).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });

  it('H2g: beforeHydrate runs after the server HTML is mounted and before hydration', async () => {
    const order: string[] = [];
    let mountedHtml = '';
    function Ordered() {
      if (typeof window !== 'undefined') order.push('client-render');
      return <p>same</p>;
    }
    const html = renderOnServer(<Ordered />);
    await hydrateAndCollect(html, <Ordered />, {
      beforeHydrate: (c: HTMLElement) => {
        order.push('hook');
        mountedHtml = c.innerHTML;
      },
    });
    expect(mountedHtml).toBe(html);
    expect(order[0]).toBe('hook');
    expect(order).toContain('client-render');
  });

  it('H2g: a client-only write in the hook changes what the client renders', async () => {
    function FromStorage() {
      const v = typeof window === 'undefined' ? 'none' : (window.localStorage.getItem('h2g') ?? 'none');
      return <p>{v}</p>;
    }
    const html = renderOnServer(<FromStorage />);
    try {
      const complaints = await hydrateAndCollect(html, <FromStorage />, {
        beforeHydrate: () => window.localStorage.setItem('h2g', 'client-only'),
      });
      expect(complaints.length).toBeGreaterThan(0);
    } finally {
      window.localStorage.removeItem('h2g');
    }
  });

  it('M6: cleanup moves style[data-href] from the container to document.head', async () => {
    await hydrateAndCollect(renderOnServer(<Same />), <Same />, {
      inspect: (c: HTMLElement) => {
        const s = document.createElement('style');
        s.setAttribute('data-href', 'h2f-sheet');
        s.textContent = 'a{}';
        c.appendChild(s);
      },
    });
    const sheet = document.head.querySelector('style[data-href="h2f-sheet"]');
    expect(sheet).not.toBeNull();
    expect(sheet!.parentElement).toBe(document.head);
  });

  it('M6/H2f: cleanup still runs when the callback throws (sheets moved, console restored, container removed)', async () => {
    let container: HTMLElement | null = null;
    await withPreviousConsole(async (_calls, previous) => {
      await expect(
        hydrateAndCollect(renderOnServer(<Same />), <Same />, {
          inspect: (c: HTMLElement) => {
            container = c;
            const s = document.createElement('style');
            s.setAttribute('data-href', 'h2f-throw');
            c.appendChild(s);
            throw new Error('inspect failed');
          },
        }),
      ).rejects.toThrow('inspect failed');
      expect(console.error).toBe(previous);
    });
    expect(document.head.querySelector('style[data-href="h2f-throw"]')).not.toBeNull();
    expect((container as unknown as HTMLElement).isConnected).toBe(false);
    expect(document.body.children.length).toBe(0);
  });

  it('H2f: cleanup still runs when beforeHydrate throws', async () => {
    await withPreviousConsole(async (_calls, previous) => {
      await expect(
        hydrateAndCollect(renderOnServer(<Same />), <Same />, {
          beforeHydrate: () => {
            throw new Error('hook failed');
          },
        }),
      ).rejects.toThrow('hook failed');
      expect(console.error).toBe(previous);
    });
    expect(document.body.children.length).toBe(0);
  });

  it('H2f: cleanup does not throw when the callback already detached the container', async () => {
    await expect(
      hydrateAndCollect(renderOnServer(<Same />), <Same />, { inspect: (c: HTMLElement) => c.remove() }),
    ).resolves.toEqual([]);
  });
});

describe('T109 harness H3 serverRender', () => {
  it('returns the parsed markup as a DocumentFragment', () => {
    const frag = serverRender(<Same />);
    expect(frag.nodeType).toBe(11);
    expect(frag.textContent).toContain('same');
  });

  it('does not stub the globals', () => {
    const seen: string[] = [];
    function Spy() {
      seen.push(typeof window, typeof document);
      return <p>x</p>;
    }
    serverRender(<Spy />);
    expect(seen).toEqual(['object', 'object']);
  });

  it('silences console.error during the render and restores it afterwards', async () => {
    function Chatty() {
      console.error('useLayoutEffect does nothing on the server');
      return <p>x</p>;
    }
    await withPreviousConsole((calls, previous) => {
      serverRender(<Chatty />);
      expect(calls).toEqual([]);
      expect(console.error).toBe(previous);
    });
  });

  it('restores console.error when the render throws', async () => {
    function Boom(): never {
      throw new Error('boom');
    }
    await withPreviousConsole((_calls, previous) => {
      expect(() => serverRender(<Boom />)).toThrow('boom');
      expect(console.error).toBe(previous);
    });
  });
});

describe('T109 harness H4 ICU whitespace simulator', () => {
  const dateOpts: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' };
  const aDate = new Date(0);
  const fmtDate = () => new Intl.DateTimeFormat('en-US', dateOpts);

  function snapshot() {
    return {
      dtfFormat: Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype, 'format'),
      dtfParts: Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype, 'formatToParts'),
      nfFormat: Object.getOwnPropertyDescriptor(Intl.NumberFormat.prototype, 'format'),
      nfParts: Object.getOwnPropertyDescriptor(Intl.NumberFormat.prototype, 'formatToParts'),
    };
  }
  function expectSameDescriptors(a: ReturnType<typeof snapshot>, b: ReturnType<typeof snapshot>) {
    for (const k of Object.keys(a) as (keyof typeof a)[]) {
      expect(b[k]!.get).toBe(a[k]!.get);
      expect(b[k]!.value).toBe(a[k]!.value);
      expect(b[k]!.set).toBe(a[k]!.set);
      expect(b[k]!.writable).toBe(a[k]!.writable);
      expect(b[k]!.enumerable).toBe(a[k]!.enumerable);
      expect(b[k]!.configurable).toBe(a[k]!.configurable);
    }
  }

  it('the premise holds: en-US long dates contain U+0020, fr-FR numbers contain U+202F or U+00A0', () => {
    expect(fmtDate().format(aDate)).toContain(' ');
    const frParts = new Intl.NumberFormat('fr-FR').formatToParts(1234567);
    expect(frParts.some((p) => p.type !== 'literal' && /[\u202f\u00a0]/.test(p.value))).toBe(true);
  });

  it('real: output is unchanged', async () => {
    const before = fmtDate().format(aDate);
    await withIcuWhitespace('real', () => {
      expect(fmtDate().format(aDate)).toBe(before);
    });
  });

  it('nnbsp: every U+0020 becomes U+202F, in format and in every part', async () => {
    const real = fmtDate().format(aDate);
    await withIcuWhitespace('nnbsp', () => {
      const out = fmtDate().format(aDate);
      expect(out).toBe(real.replace(/ /g, NNBSP));
      expect(out).not.toContain(' ');
      const parts = fmtDate().formatToParts(aDate);
      expect(parts.map((p) => p.value).join('')).toBe(out);
    });
  });

  it('nbsp: every U+0020 becomes U+00A0', async () => {
    const real = fmtDate().format(aDate);
    await withIcuWhitespace('nbsp', () => {
      expect(fmtDate().format(aDate)).toBe(real.replace(/ /g, NBSP));
    });
  });

  it('space: every U+202F and U+00A0 becomes U+0020', async () => {
    const real = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(1234567.5);
    expect(/[\u202f\u00a0]/.test(real)).toBe(true);
    await withIcuWhitespace('space', () => {
      const out = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(1234567.5);
      expect(out).toBe(real.replace(/[\u202f\u00a0]/g, ' '));
    });
  });

  it('M3: a non-literal part is rewritten too (NumberFormat group part), not only literals', async () => {
    const realParts = new Intl.NumberFormat('fr-FR').formatToParts(1234567);
    const spaced = realParts.filter((p) => p.type !== 'literal' && /[\u202f\u00a0]/.test(p.value));
    expect(spaced.length).toBeGreaterThan(0); // non-vacuous
    await withIcuWhitespace('space', () => {
      const parts = new Intl.NumberFormat('fr-FR').formatToParts(1234567);
      expect(parts.map((p) => p.type)).toEqual(realParts.map((p) => p.type));
      for (const p of parts) expect(p.value).not.toMatch(/[\u202f\u00a0]/);
      expect(parts.find((p) => p.type === 'group')!.value).toBe(' ');
    });
  });

  it('M3: a direct NumberFormat .format() call is rewritten (the format getter is wrapped)', async () => {
    const real = new Intl.NumberFormat('fr-FR').format(1234567);
    expect(/[\u202f\u00a0]/.test(real)).toBe(true);
    await withIcuWhitespace('space', () => {
      const nf = new Intl.NumberFormat('fr-FR');
      expect(nf.format(1234567)).toBe(real.replace(/[\u202f\u00a0]/g, ' '));
      // detached use of the bound format function, as components do (const { format } = nf)
      const { format } = nf;
      expect(format(1234567)).toBe(real.replace(/[\u202f\u00a0]/g, ' '));
    });
  });

  it('M3: a direct DateTimeFormat .format() call is rewritten', async () => {
    const real = fmtDate().format(aDate);
    await withIcuWhitespace('nbsp', () => {
      expect(fmtDate().format(aDate)).not.toBe(real);
    });
  });

  it('M5: the mode is read when the formatter is called, so a mid-run switch takes effect', async () => {
    const real = fmtDate().format(aDate);
    await withIcuWhitespace('nnbsp', (icu) => {
      const df = fmtDate(); // created while nnbsp was set
      expect(df.format(aDate)).toBe(real.replace(/ /g, NNBSP));
      icu.set('nbsp');
      expect(df.format(aDate)).toBe(real.replace(/ /g, NBSP));
      icu.set('real');
      expect(df.format(aDate)).toBe(real);
    });
  });

  it('M5: server and client render under different modes and the mismatch is reported; the same mode is clean', async () => {
    function Day() {
      return <p>{fmtDate().format(aDate)}</p>;
    }
    const icu = installIcuWhitespace('nnbsp');
    try {
      const html = renderOnServer(<Day />);
      icu.set('space');
      const mismatched = await hydrateAndCollect(html, <Day />);
      expect(mismatched.length).toBeGreaterThan(0);
      icu.set('nnbsp');
      expect(await hydrateAndCollect(html, <Day />)).toEqual([]);
    } finally {
      icu.restore();
    }
  });

  it('M4: restore puts back the original descriptors and functions by reference', () => {
    const before = snapshot();
    const icu = installIcuWhitespace('nnbsp');
    expect(Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype, 'formatToParts')!.value).not.toBe(before.dtfParts!.value);
    icu.set('space');
    icu.set('nbsp');
    icu.restore();
    expectSameDescriptors(before, snapshot());
    expect(typeof Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype, 'format')!.get).toBe('function');
    expect(typeof Object.getOwnPropertyDescriptor(Intl.NumberFormat.prototype, 'format')!.get).toBe('function');
  });

  it('M4: installing twice does not stack; one restore returns the originals', () => {
    const before = snapshot();
    const first = installIcuWhitespace('nnbsp');
    const second = installIcuWhitespace('space');
    // Not stacked: whatever the second install did, one restore brings the originals back.
    second.restore();
    expectSameDescriptors(before, snapshot());
    first.restore(); // a second restore is harmless
    expectSameDescriptors(before, snapshot());
  });

  it('M4: installing twice does not apply the rewrite twice (a double wrap would still be idempotent, so check originals after switching)', async () => {
    const real = fmtDate().format(aDate);
    const first = installIcuWhitespace('nnbsp');
    const second = installIcuWhitespace('nnbsp');
    try {
      second.set('real');
      expect(fmtDate().format(aDate)).toBe(real);
    } finally {
      second.restore();
      first.restore();
    }
  });

  it('M4: restores by reference after a throw inside withIcuWhitespace', async () => {
    const before = snapshot();
    await expect(
      withIcuWhitespace('nnbsp', () => {
        throw new Error('inside');
      }),
    ).rejects.toThrow('inside');
    expectSameDescriptors(before, snapshot());
  });

  it('restores by reference after a normal withIcuWhitespace', async () => {
    const before = snapshot();
    await withIcuWhitespace('space', () => undefined);
    expectSameDescriptors(before, snapshot());
  });
});
