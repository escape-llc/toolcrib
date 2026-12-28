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
 *  - The ICU difference is simulated by the shared harness (`testUtils/hydration.ts`): 'nnbsp' turns every U+0020
 *    into U+202F, 'space' turns every U+202F and U+00A0 into U+0020, 'real' leaves the formatter's own output.
 *  - The server render runs with `window`, `document` and `localStorage` undefined, as on a server.
 *  - This stays its own law test and is not folded into the every-component sweep: it also asserts that the
 *    server text equals the hydrated text, and covers a 12-hour field at second granularity.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { Time } from '@internationalized/date';
import type { ReactElement } from 'react';
import { TimeField } from '../components/DatePicker/TimeField';
import { renderOnServer, hydrateAndCollect, withIcuWhitespace, type IcuMode as Mode } from './testUtils/hydration';

afterEach(() => {
  document.body.innerHTML = '';
});

const make = (granularity?: 'second'): ReactElement => (
  <TimeField aria-label="t" value={new Time(14, 30)} locale="en-US" hourCycle={12} granularity={granularity} />
);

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

function run(serverMode: Mode, clientMode: Mode, granularity?: 'second'): Promise<Outcome> {
  return withIcuWhitespace(serverMode, async (icu) => {
    const html = renderOnServer(make(granularity));
    icu.set(clientMode);
    let serverText = '';
    let hydratedText = '';
    const complaints = await hydrateAndCollect(html, make(granularity), {
      beforeHydrate: (container) => {
        serverText = textOf(container);
      },
      inspect: (container) => {
        hydratedText = textOf(container);
      },
    });
    return { complaints, serverText, hydratedText };
  });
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
