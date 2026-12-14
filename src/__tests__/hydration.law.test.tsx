/**
 * Step 3 of #1308, law L-hydrate (contract R2).
 *
 * For every case of `testUtils/everyComponent.tsx` under `ToolcribProvider`, and for `ThemeEditor themeManagement`
 * with a saved theme in the client's storage, server rendered and hydrated:
 *  - React raises no `onRecoverableError` and no hydration `console.error`;
 *  - inside the server container, the multiset of (tag, `data-ai-*` names and values, inline `--ai-*` names and
 *    values), over elements that have any, is the same in the server HTML and after hydration, before any user input.
 *    Elements React replaces therefore match by signature.
 *
 * Sources outside the code: React 19 `hydrateRoot` and `renderToString`; step 3 of #1308; owner ruling R2.
 *
 * Seams (test-author):
 *  - The server render runs with `window`, `document` and `localStorage` undefined, as on a server.
 *  - The saved theme is written through the exported `saveThemeToLibrary` after the server render and before
 *    hydration, so only the client has it.
 *  - The tree also runs with `separation: 'surface'`, so that surface domain attributes exist to be compared.
 *  - jsdom has no layout, so T71's measurement exceptions have nothing to except here.
 */
import { useEffect, useState, type ReactElement } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { act, render } from '@testing-library/react';
import { ToolcribProvider } from '../components/ToolcribProvider/ToolcribProvider';
import { ThemeEditor } from '../components/ThemeEditor/ThemeEditor';
import { saveThemeToLibrary, listSavedThemes } from '../theme/themeLibrary';
import { CASES } from './testUtils/everyComponent';

const HYDRATION = /hydrat|did not match|didn't match|server rendered|server-rendered/i;

/** One line per element that has a `data-ai-*` attribute or an inline `--ai-*` declaration. Throws on no elements. */
function signatures(container: Element): string[] {
  const all = [...container.querySelectorAll('*')];
  if (all.length === 0) throw new Error('nothing to compare: the container has no elements');
  const out: string[] = [];
  for (const el of all) {
    const attrs = [...el.attributes]
      .filter((a) => a.name.startsWith('data-ai-'))
      .map((a) => `${a.name}=${JSON.stringify(a.value)}`);
    const style = (el as HTMLElement | SVGElement).style;
    const vars = style
      ? Array.from({ length: style.length }, (_, i) => style.item(i))
          .filter((name) => name.startsWith('--ai-'))
          .map((name) => `${name}: ${style.getPropertyValue(name).trim()}`)
      : [];
    if (attrs.length || vars.length) out.push(`<${el.tagName.toLowerCase()}> ${attrs.sort().join(' ')} {${vars.sort().join('; ')}}`);
  }
  return out.sort();
}

/** The entries of `a` not matched one for one by an entry of `b`. */
function without(a: string[], b: string[]): string[] {
  const left = new Map<string, number>();
  for (const s of b) left.set(s, (left.get(s) ?? 0) + 1);
  return a.filter((s) => {
    const n = left.get(s) ?? 0;
    if (n > 0) left.set(s, n - 1);
    return n === 0;
  });
}

function renderOnServer(ui: ReactElement): string {
  vi.stubGlobal('window', undefined);
  vi.stubGlobal('document', undefined);
  vi.stubGlobal('localStorage', undefined);
  try {
    return renderToString(ui);
  } finally {
    vi.unstubAllGlobals();
  }
}

interface Result {
  server: string[];
  hydrated: string[];
  complaints: string[];
}

/**
 * Server renders `make(true)`, runs `onClient` (what only the client has), hydrates with `make(false)` inside `act`,
 * waits 50 ms, and reads the container before and after. Nothing is clicked, typed or hovered. `inspect` reads the
 * hydrated container before it is unmounted.
 */
async function serverThenHydrate(
  make: (server: boolean) => ReactElement,
  onClient?: () => void,
  inspect?: (container: Element) => void,
): Promise<Result> {
  const html = renderOnServer(make(true));
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.appendChild(container);
  const server = signatures(container);
  onClient?.();

  const complaints: string[] = [];
  const consoleError = console.error;
  const spy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    const line = args.map(String).join(' ');
    // Anything that is not about hydration still reaches the suite's own console gate.
    if (HYDRATION.test(line)) complaints.push(line.slice(0, 600));
    else consoleError(...args);
  });
  let root: ReturnType<typeof hydrateRoot> | undefined;
  let hydrated: string[];
  try {
    await act(async () => {
      root = hydrateRoot(container, make(false), {
        onRecoverableError: (e) => complaints.push(`onRecoverableError: ${String(e).slice(0, 600)}`),
      });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    hydrated = signatures(container);
    inspect?.(container);
  } finally {
    spy.mockRestore();
    // React records a hoisted sheet as loaded for the whole document and never inserts it again, so the server's
    // sheets must outlive the container: without this, later cases run with component sheets missing.
    document.head.append(...container.querySelectorAll('style[data-href]'));
    await act(async () => root?.unmount());
    container.remove();
  }
  return { server, hydrated, complaints };
}

function expectSame({ server, hydrated, complaints }: Result) {
  expect(complaints, 'React hydration complaints').toEqual([]);
  expect(
    { onlyInServerHTML: without(server, hydrated), onlyAfterHydration: without(hydrated, server) },
    'data-ai-* attributes and inline --ai-* declarations',
  ).toEqual({ onlyInServerHTML: [], onlyAfterHydration: [] });
}

afterEach(() => {
  localStorage.clear();
  document.body.innerHTML = '';
});

describe('L-hydrate: controls', () => {
  it('a server/client text mismatch is reported', async () => {
    const { complaints } = await serverThenHydrate((server) => <p>{server ? 'Server' : 'Client'}</p>);
    expect(complaints.join('\n')).toMatch(HYDRATION);
  });

  it('an attribute and a variable that appear after mount, without any complaint, are seen', async () => {
    function AfterMount() {
      const [mounted, setMounted] = useState(false);
      useEffect(() => setMounted(true), []);
      return <div {...(mounted ? { 'data-ai-domain': 'late', style: { '--ai-late': '1px' } as never } : {})}>x</div>;
    }
    const { server, hydrated, complaints } = await serverThenHydrate(() => <AfterMount />);
    expect(complaints).toEqual([]);
    expect(server).toEqual([]);
    expect(hydrated).toEqual(['<div> data-ai-domain="late" {--ai-late: 1px}']);
  });
});

const seen = { elements: 0, domains: 0, variables: 0, cases: 0 };

describe.each([['default separation', undefined], ['surface separation', 'surface']] as const)(
  'L-hydrate: every component, %s',
  (_name, separation) => {
    const theme = separation ? { initialParameters: { separation } } : undefined;

    it.each(CASES.map((c) => [`${c.component}: ${c.variant}`, c] as const))('%s', async (_label, c) => {
      const result = await serverThenHydrate(() => <ToolcribProvider theme={theme}>{c.ui()}</ToolcribProvider>);
      seen.cases++;
      seen.elements += result.server.length;
      seen.domains += result.server.filter((s) => s.includes('data-ai-domain=')).length;
      seen.variables += result.server.filter((s) => !s.endsWith('{}')).length;
      expectSame(result);
    });
  },
);

/**
 * The saved theme is content the server cannot know, so its own elements may appear after hydration. What they are is
 * taken from outside the hydration path: what the saved theme adds to a client-only render of the same tree.
 */
describe('L-hydrate: ThemeEditor with a saved theme in the client storage', () => {
  const NAME = 'Saved on this client';
  const editor = () => (
    <ToolcribProvider>
      <ThemeEditor themeManagement />
    </ToolcribProvider>
  );
  const save = () => {
    saveThemeToLibrary(NAME, { schemaVersion: 1, parameters: { baseColor: { h: 10, s: 60, v: 50 } } });
    expect(listSavedThemes()).toHaveLength(1);
  };

  async function clientRender(): Promise<string[]> {
    const { container, unmount } = render(editor());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    const out = signatures(container);
    unmount();
    return out;
  }

  it('hydrates without a complaint, keeps every server attribute and variable, and adds only the saved theme', async () => {
    const empty = await clientRender();
    save();
    const added = without(await clientRender(), empty);
    localStorage.clear();

    let listed = false;
    const { server, hydrated, complaints } = await serverThenHydrate(editor, save, (container) => {
      listed = container.textContent!.includes(NAME);
    });
    expect(complaints, 'React hydration complaints').toEqual([]);
    expect(listed, 'the saved theme is listed, as before').toBe(true);
    expect(server.length, 'server elements compared').toBeGreaterThan(0);
    expect(without(server, hydrated), 'only in the server HTML').toEqual([]);
    expect(without(without(hydrated, server), added), 'appeared after hydration and is not the saved theme').toEqual([]);
  });
});

describe('L-hydrate: the comparison is not empty', () => {
  it('compared elements with attributes, surface domains and inline variables', () => {
    expect(seen.cases).toBe(CASES.length * 2);
    expect(seen.elements).toBeGreaterThan(200);
    expect(seen.domains).toBeGreaterThan(0);
    expect(seen.variables).toBeGreaterThan(0);
  });
});
