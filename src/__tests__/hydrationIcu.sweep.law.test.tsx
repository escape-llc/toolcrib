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
 *  - The ICU difference is simulated by the shared harness (`testUtils/hydration.ts`), which wraps `formatToParts`
 *    and `format` of `Intl.DateTimeFormat` and `Intl.NumberFormat`: 'nnbsp' turns every U+0020 into U+202F, 'nbsp'
 *    every U+0020 into U+00A0, 'space' turns every U+202F and U+00A0 into U+0020, 'real' leaves the formatter's
 *    own output.
 *  - The server render runs with `window`, `document` and `localStorage` undefined, as on a server.
 *  - One test per case loops the mode pairs, so a failing component is named and the runtime stays bounded.
 */
import type { ReactElement } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { ToolcribProvider } from '../components/ToolcribProvider/ToolcribProvider';
import { CASES } from './testUtils/everyComponent';
import { renderOnServer, hydrateAndCollect, withIcuWhitespace, type IcuMode as Mode } from './testUtils/hydration';

const NNBSP = '\u202F';
const NBSP = '\u00A0';

const PAIRS: Array<[Mode, Mode]> = [
  ['real', 'real'],
  ['nnbsp', 'space'],
  ['space', 'nnbsp'],
  ['nbsp', 'space'],
  ['space', 'nbsp'],
];

afterEach(() => {
  document.body.innerHTML = '';
});

function complaintsFor(make: () => ReactElement, server: Mode, client: Mode): Promise<string[]> {
  return withIcuWhitespace(server, (icu) => {
    const html = renderOnServer(make());
    icu.set(client);
    return hydrateAndCollect(html, make(), { settleMs: 20 });
  });
}

describe('T109 hydration under differing ICU whitespace, every component (#1351)', () => {
  it('has cases to sweep', () => {
    expect(CASES.length).toBeGreaterThan(0);
  });

  it('the simulation rewrites formatter output (control)', () =>
    withIcuWhitespace('nnbsp', (icu) => {
      const parts = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: 'numeric', hourCycle: 'h12' }).formatToParts(
        new Date(2020, 0, 1, 14, 30),
      );
      expect(parts.some((p) => p.value.includes(NNBSP))).toBe(true);
      icu.set('nbsp');
      expect(new Intl.NumberFormat('en-US').format(1234.5)).toBe('1,234.5');
      expect(new Intl.DateTimeFormat('en-US', { dateStyle: 'long' }).format(new Date(2020, 0, 1))).toContain(NBSP);
    }));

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
