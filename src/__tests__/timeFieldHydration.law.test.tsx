/**
 * Issue #1305, extends law T109 (Hydration) to TimeField.
 *
 * A 12-hour `TimeField` renders the same DOM text on the server and on first client render, whatever space
 * character the formatter returns before the AM/PM segment (U+202F on newer ICU, U+0020 on older ICU and in
 * browsers). Server HTML that differs from the first client render is React error #418.
 *
 * Sources outside the code: React 19 `hydrateRoot` and `renderToString` contract (same as T109); the issue #1305
 * contract comment.
 *
 * Seams (test-author):
 *  - The ICU difference is simulated by wrapping `Intl.DateTimeFormat.prototype.formatToParts` and rewriting the
 *    `literal` parts: 'nnbsp' turns every U+0020 into U+202F, 'space' turns every U+202F into U+0020, 'real'
 *    leaves the formatter's own output.
 *  - The server render runs with `window`, `document` and `localStorage` undefined, as on a server.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { act } from '@testing-library/react';
import { Time } from '@internationalized/date';
import type { ReactElement } from 'react';
import { TimeField } from '../components/DatePicker/TimeField';

type Mode = 'real' | 'nnbsp' | 'space';

const NNBSP = '\u202F';
const HYDRATION = /hydrat|did not match|didn't match|server rendered|server-rendered|#418/i;

const original = Intl.DateTimeFormat.prototype.formatToParts;
let mode: Mode = 'real';

function simulate(next: Mode) {
  mode = next;
  Intl.DateTimeFormat.prototype.formatToParts = function (this: Intl.DateTimeFormat, ...args) {
    const parts = original.apply(this, args);
    if (mode === 'real') return parts;
    return parts.map((p) =>
      p.type !== 'literal'
        ? p
        : { ...p, value: mode === 'nnbsp' ? p.value.split(' ').join(NNBSP) : p.value.split(NNBSP).join(' ') },
    );
  };
}

afterEach(() => {
  Intl.DateTimeFormat.prototype.formatToParts = original;
  mode = 'real';
  document.body.innerHTML = '';
});

const make = (granularity?: 'second'): ReactElement => (
  <TimeField aria-label="t" value={new Time(14, 30)} locale="en-US" hourCycle={12} granularity={granularity} />
);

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

/** Text of the field as the user would read it; throws when there is none. */
function textOf(container: Element): string {
  const text = container.textContent ?? '';
  if (text.trim() === '') throw new Error('the field rendered no text');
  return text;
}

interface Outcome {
  complaints: string[];
  serverText: string;
  hydratedText: string;
}

async function run(serverMode: Mode, clientMode: Mode, granularity?: 'second'): Promise<Outcome> {
  simulate(serverMode);
  const html = renderOnServer(make(granularity));
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.appendChild(container);
  const serverText = textOf(container);

  simulate(clientMode);
  const complaints: string[] = [];
  const consoleError = console.error;
  const spy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    const line = args.map(String).join(' ');
    if (HYDRATION.test(line)) complaints.push(line.slice(0, 600));
    else consoleError(...args);
  });
  let root: ReturnType<typeof hydrateRoot> | undefined;
  try {
    await act(async () => {
      root = hydrateRoot(container, make(granularity), {
        onRecoverableError: (e) => complaints.push(`onRecoverableError: ${String(e).slice(0, 600)}`),
      });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    return { complaints, serverText, hydratedText: textOf(container) };
  } finally {
    spy.mockRestore();
    await act(async () => root?.unmount());
    container.remove();
  }
}

const CASES: Array<[string, Mode, Mode]> = [
  ['server and client both use the formatter real output', 'real', 'real'],
  ['server formats U+202F, client formats U+0020', 'nnbsp', 'space'],
  ['server formats U+0020, client formats U+202F', 'space', 'nnbsp'],
];

describe('T109 TimeField hydration (#1305)', () => {
  for (const [granLabel, granularity] of [
    ['minute', undefined],
    ['second', 'second'],
  ] as const) {
    describe(`12-hour, granularity ${granLabel}`, () => {
      for (const [name, s, c] of CASES) {
        it(`${name}: no hydration error`, async () => {
          const { complaints } = await run(s, c, granularity);
          expect(complaints, 'React hydration complaints').toEqual([]);
        });
      }

      it('renders the same DOM text whichever space character the server formatter returns', async () => {
        const a = await run('nnbsp', 'nnbsp', granularity);
        const b = await run('space', 'space', granularity);
        expect(a.serverText).toBe(b.serverText);
        expect(a.hydratedText).toBe(b.hydratedText);
      });

      it('hydrated text equals server text when the two phases disagree', async () => {
        const r = await run('nnbsp', 'space', granularity);
        expect(r.hydratedText).toBe(r.serverText);
      });
    });
  }
});
