/**
 * Issue #1303, "no flash of unstyled content by construction". Laws (contract,
 * amendment 1 and amendment 2 on the issue):
 *  - T71 (N1): with JavaScript disabled, every element present in the server
 *    HTML has the same computed style as after hydration (transition-* and
 *    cursor excluded, pseudo-elements included), with a nonce and matching CSP
 *    and without, at two widths, in Chromium, Firefox and WebKit.
 *  - T74 (N4): reversing the order of the toolkit's style elements changes no
 *    computed style.
 *  - T75 (N5): an unlayered consumer `:root { --ai-... }` rule wins before and
 *    after hydration, wherever it sits.
 *  - T76 (N6): with a nonce, every style element the toolkit renders or creates
 *    carries it, and a nonce-only style-src blocks none of them.
 *  - T77: an auto Card squares only the corners its NEAREST layout domain calls
 *    for, at any depth of nested Splitters; with no domain, none.
 *  - L-no-replay (#1308 step 3, ruling R1): an Accordion or Collapsible panel
 *    open on its first render (`defaultOpen`, `isOpen`, `defaultValue`), server
 *    rendered, starts no `ai-accordion-slide-down` or
 *    `ai-collapsible-slide-down` animation at any time before a user action,
 *    server HTML included; opening it by user action afterwards animates.
 *
 * Sources outside the code: CSS Cascade 4 (order only breaks ties); CSS
 * Selectors 4 (`:where()` has zero specificity); CSP Level 3 (`style-src`
 * nonce; `style-src-attr` governs style attributes); React 19 hydration; owner
 * rulings R1-R6 and O1-O3. T77's expected corners are not listed here: they are
 * those of the same leaf under one Splitter with the same nearest orientation
 * and slot (a metamorphic oracle), and a leaf with no domain.
 *
 * The spec builds demo/harness/fouc with Vite (a client bundle and a server
 * bundle), then serves it from its own HTTP server: `renderToString` output,
 * optionally under the CSP header. The configured dev servers are not used.
 */
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NONCE = 'foucn0nce1303';
const CSP = `style-src 'self' 'nonce-${NONCE}'; style-src-attr 'unsafe-inline'`;
const WIDTHS = [375, 1280];
const CONSUMER_VARS = { '--ai-color-primary': 'rgb(1, 2, 3)', '--ai-padding-md': '31px' };

let renderHarness: (props: { scenario: string; nonce?: string }) => string;
let outDir = '';
let server: http.Server;
let origin = '';

function serve(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname !== '/fouc') {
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
  const q = url.searchParams;
  const asked = q.get('scenario');
  const scenario = asked === 'layout' || asked === 'surface' || asked === 'replay' ? asked : 'all';
  const nonce = q.has('nonce') ? NONCE : undefined;
  const mode = q.get('mode') === 'client' ? 'client' : 'ssr';
  const nonceAttr = nonce ? ` nonce="${nonce}"` : '';
  const consumer = q.get('consumer');
  const override = `<style id="consumer-override"${nonceAttr}>:root { ${Object.entries(CONSUMER_VARS)
    .map(([k, v]) => `${k}: ${v};`)
    .join(' ')} }</style>`;
  res.setHeader('content-type', 'text/html');
  if (q.has('nonce')) res.setHeader('content-security-policy', CSP);
  res.end(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>fouc harness</title>
${consumer === 'head' ? override : ''}
</head>
<body>
<div id="root" data-scenario="${scenario}" data-mode="${mode}" data-nonce="${nonce ?? ''}">${mode === 'ssr' ? renderHarness({ scenario, nonce }) : ''}</div>
${consumer === 'end' ? override : ''}
<script type="module" src="/client.js"></script>
</body>
</html>`);
}

test.beforeAll(async ({}, info) => {
  test.setTimeout(180_000);
  // Inside node_modules so the server bundle's bare imports (react, ...) resolve.
  outDir = path.join(ROOT, 'node_modules', `.fouc-${info.parallelIndex}`);
  const shared = { root: ROOT, configFile: false as const, logLevel: 'error' as const, base: '/' };
  await build({
    ...shared,
    build: {
      outDir: path.join(outDir, 'client'),
      emptyOutDir: true,
      rollupOptions: {
        input: path.join(ROOT, 'demo/harness/fouc/entry-client.tsx'),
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
      ssr: path.join(ROOT, 'demo/harness/fouc/entry-server.tsx'),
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

interface Opened {
  context: BrowserContext;
  page: Page;
}

async function open(browser: Browser, query: string, opts: { js: boolean; width: number }): Promise<Opened> {
  const context = await browser.newContext({ javaScriptEnabled: opts.js, viewport: { width: opts.width, height: 900 } });
  const page = await context.newPage();
  // A failed hydration re-renders the tree on the client, which would make a
  // server/hydrated comparison meaningless: any uncaught page error fails.
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const response = await page.goto(`${origin}/fouc?${query}`);
  expect(response?.status()).toBe(200);
  if (opts.js) await page.waitForFunction(() => window.__foucReady === true);
  await settle(page);
  expect(errors, 'uncaught page errors (hydration included)').toEqual([]);
  return { context, page };
}

/**
 * Jumps every finite animation and transition to its end, and drops infinite
 * ones, until none is left: a finished color transition on a parent can start
 * another on each child that inherits it.
 */
async function settle(page: Page) {
  const left = await page.evaluate(() => {
    let running = 0;
    for (let pass = 0; pass < 100; pass++) {
      void document.body.offsetHeight;
      const animations = document.getAnimations().filter(a => a.playState !== 'finished');
      running = animations.length;
      if (!running) break;
      for (const a of animations) {
        try {
          a.finish();
        } catch {
          a.cancel();
        }
      }
    }
    return running;
  });
  expect(left, 'animations still running after 100 passes').toBe(0);
}

type Snapshot = Record<string, { where: string; style: Record<string, string> }>;

interface SnapshotOptions {
  /** 'server': elements under #root, keyed by server position. 'all': every element of the body. */
  scope: 'server' | 'all';
  /** Keep transition-* and cursor (N4 compares everything). */
  full: boolean;
  /**
   * Property names to read beside those the browser enumerates. The laws are
   * about computed values, and which names a browser lists can differ between
   * two reads of the same values.
   */
  names?: string[];
}

/**
 * Items the contract puts out of scope, by selector: the scroll thumb, sized and
 * placed by script from measurements. The scrollbar itself is compared.
 */
const OUT_OF_SCOPE: string[] = ['.ai-scrollarea-scrollbar > *'];

/**
 * Single properties out of scope, by selector: the scroll viewport's edge fade
 * is a mask whose stops follow the measured overflow, which the server cannot know.
 */
const OUT_OF_SCOPE_PROPERTIES: Array<[selector: string, property: RegExp]> = [['.base-ui-disable-scrollbar', /mask-image/]];

function snapshot(page: Page, options: SnapshotOptions): Promise<Snapshot> {
  return page.evaluate(
    ({ scope, full, names, outOfScope, outOfScopeProperties }) => {
      type Stamped = Element & { __foucIndex?: number };
      const skipTags = new Set(['STYLE', 'SCRIPT', 'TEMPLATE', 'LINK', 'META', 'NOSCRIPT']);
      const all = [...document.querySelectorAll(scope === 'server' ? '#root *' : 'body, body *')] as Stamped[];
      // With scripts off nothing stamped the nodes: position in the server HTML is the key.
      const stamped = all.some(el => el.__foucIndex !== undefined);
      const excluded = (el: Element) => outOfScope.some(s => el.closest(s) !== null);
      const where = (el: Element) => {
        const parts: string[] = [];
        for (let n: Element | null = el; n && n !== document.body && parts.length < 4; n = n.parentElement) {
          const testid = n.getAttribute('data-ai-testid');
          const cls = typeof n.className === 'string' ? n.className.trim().split(/\s+/)[0] : '';
          parts.unshift(`${n.tagName.toLowerCase()}${cls ? `.${cls}` : ''}${testid ? `[${testid}]` : ''}`);
        }
        return `${parts.join(' > ')} "${(el.textContent ?? '').trim().slice(0, 24)}"`;
      };
      const read = (el: Element, pseudo: string | null) => {
        const cs = getComputedStyle(el, pseudo);
        const out: Record<string, string> = {};
        for (const p of new Set([...Array.from({ length: cs.length }, (_, i) => cs[i]), ...names])) {
          if (!full && (/^(-webkit-|-moz-)?transition/.test(p) || p === 'cursor')) continue;
          if (p.startsWith('--') && !p.startsWith('--ai-')) continue;
          if (outOfScopeProperties.some(([s, pattern]) => el.matches(s) && new RegExp(pattern).test(p))) continue;
          out[p] = cs.getPropertyValue(p);
        }
        return out;
      };
      const result: Record<string, { where: string; style: Record<string, string> }> = {};
      all.forEach((el, position) => {
        if (skipTags.has(el.tagName) || excluded(el)) return;
        const key = stamped ? el.__foucIndex : position;
        if (key === undefined) return; // added after hydration
        result[`${key}`] = { where: where(el), style: read(el, null) };
        for (const pseudo of ['::before', '::after']) {
          const content = getComputedStyle(el, pseudo).content;
          if (content && content !== 'none' && content !== 'normal') {
            result[`${key}${pseudo}`] = { where: `${where(el)}${pseudo}`, style: read(el, pseudo) };
          }
        }
      });
      return result;
    },
    {
      scope: options.scope,
      full: options.full,
      names: options.names ?? [],
      outOfScope: OUT_OF_SCOPE,
      outOfScopeProperties: OUT_OF_SCOPE_PROPERTIES.map(([s, r]) => [s, r.source] as [string, string]),
    }
  );
}

/** One line per differing element, naming the first few differing properties. */
function differences(before: Snapshot, after: Snapshot): string[] {
  const out: string[] = [];
  for (const [key, a] of Object.entries(before)) {
    const b = after[key];
    if (!b) {
      out.push(`${a.where}: gone`);
      continue;
    }
    const names = new Set([...Object.keys(a.style), ...Object.keys(b.style)]);
    const diff = [...names].filter(n => a.style[n] !== b.style[n]);
    if (diff.length) {
      const shown = diff.slice(0, 4).map(n => `${n}: ${a.style[n] ?? '(unset)'} -> ${b.style[n] ?? '(unset)'}`);
      out.push(`${a.where}: ${diff.length} properties; ${shown.join('; ')}`);
    }
  }
  return out;
}

const summarize = (diffs: string[]) => `${diffs.length} element(s) differ:\n${diffs.slice(0, 40).join('\n')}`;

const VARIANTS = [
  { name: 'no nonce, no CSP', query: 'scenario=all' },
  { name: 'nonce under a matching CSP', query: 'scenario=all&nonce' },
];

test.describe('T71: the server HTML is styled as the hydrated page is', () => {
  for (const variant of VARIANTS) {
    for (const width of WIDTHS) {
      test(`${variant.name}, width ${width}`, async ({ browser }) => {
        const off = await open(browser, variant.query, { js: false, width });
        const server_ = await snapshot(off.page, { scope: 'server', full: false });
        await off.context.close();
        const on = await open(browser, variant.query, { js: true, width });
        const hydrated = await snapshot(on.page, { scope: 'server', full: false });
        await on.context.close();
        expect(Object.keys(server_).length, 'compared server elements').toBeGreaterThan(100);
        const diffs = differences(server_, hydrated);
        expect(diffs, summarize(diffs)).toEqual([]);
      });
    }
  }
});

/**
 * The same law where the dropped-edge sheet and the `[data-ai-domain]` rules
 * have something to style: surface separation, nested Cards, subtheme Alert and
 * Badge.
 */
test.describe('T71: surface mode and contrast domains are styled in the server HTML', () => {
  for (const variant of VARIANTS) {
    for (const width of WIDTHS) {
      test(`${variant.name}, width ${width}`, async ({ browser }) => {
        const query = variant.query.replace('scenario=all', 'scenario=surface');
        const off = await open(browser, query, { js: false, width });
        const server_ = await snapshot(off.page, { scope: 'server', full: false });
        await off.context.close();
        const on = await open(browser, query, { js: true, width });
        const hydrated = await snapshot(on.page, { scope: 'server', full: false });
        // Guards against an empty comparison: the rules under test need targets.
        const targets = await on.page.evaluate(() => ({
          dropped: document.querySelectorAll('#root [data-ai-edge="drop"]').length,
          surfaces: new Set([...document.querySelectorAll('#root [data-ai-domain^="surface-"]')].map(e => e.getAttribute('data-ai-domain'))).size,
          subthemes: new Set([...document.querySelectorAll('#root [data-ai-domain$="-bg"]')].map(e => e.getAttribute('data-ai-domain'))).size,
        }));
        await on.context.close();
        expect(targets.dropped, 'elements with a dropped edge').toBeGreaterThanOrEqual(3);
        expect(targets.surfaces, 'distinct surface levels').toBeGreaterThanOrEqual(2);
        expect(targets.subthemes, 'distinct subtheme domains').toBeGreaterThanOrEqual(3);
        const diffs = differences(server_, hydrated);
        expect(diffs, summarize(diffs)).toEqual([]);
      });
    }
  }
});

const TOOLKIT_STYLES ='style[id^="toolcrib-"], style[data-precedence="toolcrib"], style[data-href*="toolcrib-"]';

/** Reverses the toolkit's style elements among the places they occupy. Returns how many there are. */
function reverseToolkitStyles(page: Page): Promise<number> {
  return page.evaluate(selector => {
    const styles = [...document.querySelectorAll(selector)];
    const marks = styles.map(s => {
      const mark = document.createComment('style');
      s.replaceWith(mark);
      return mark;
    });
    marks.forEach((mark, i) => mark.replaceWith(styles[styles.length - 1 - i]));
    return styles.length;
  }, TOOLKIT_STYLES);
}

async function stampAll(page: Page) {
  await page.evaluate(() => {
    document.querySelectorAll('body, body *').forEach((el, i) => {
      (el as Element & { __foucIndex?: number }).__foucIndex = i;
    });
  });
}

async function fireToast(page: Page) {
  await page.locator('[data-ai-testid="fire-toast"]').click();
  await page.locator('.ai-toast-root').first().waitFor({ state: 'visible' });
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await settle(page);
}

test.describe('T74: no rule depends on the order of the toolkit style elements', () => {
  for (const [name, query] of [
    ['client render (one element per sheet)', 'scenario=all&mode=client'],
    ['hydrated server render', 'scenario=all'],
  ] as const) {
    test(`reversing them changes no computed style: ${name}`, async ({ browser }) => {
      const { context, page } = await open(browser, query, { js: true, width: 1280 });
      await fireToast(page);
      await stampAll(page);
      // Both sides are read by the union of the names either one enumerates, so
      // the order is reversed once to collect them and once more to restore it.
      const reverse = async () => {
        const moved = await reverseToolkitStyles(page);
        await settle(page);
        return moved;
      };
      const listed = async () => Object.values(await snapshot(page, { scope: 'all', full: true })).flatMap(e => Object.keys(e.style));
      const inOrder = await listed();
      const count = await reverse();
      const names = [...new Set([...inOrder, ...(await listed())])];
      const after = await snapshot(page, { scope: 'all', full: true, names });
      await reverse();
      const before = await snapshot(page, { scope: 'all', full: true, names });
      await context.close();
      expect(count, 'toolkit style elements found').toBeGreaterThanOrEqual(12);
      expect(Object.keys(before).length).toBeGreaterThan(100);
      const diffs = differences(before, after);
      expect(diffs, summarize(diffs)).toEqual([]);
    });
  }

  // Contract C5: the tie between the toast's transition and the focus ring's is
  // removed "keeping today's winner: toast transition". The toast root's
  // transition-property was read on the branch point of this change.
  for (const order of ['as delivered', 'reversed'] as const) {
    test(`the toast transition beats the focus ring, sheets ${order}`, async ({ browser }) => {
      const { context, page } = await open(browser, 'scenario=all&mode=client', { js: true, width: 1280 });
      await fireToast(page);
      if (order === 'reversed') {
        expect(await reverseToolkitStyles(page)).toBeGreaterThanOrEqual(2);
      }
      const root = page.locator('.ai-toast-root').first();
      const property = await root.evaluate(el => getComputedStyle(el).transitionProperty);
      await context.close();
      expect(property.split(',').map(s => s.trim())).toEqual(['outline-color', 'transform']);
    });
  }
});

test.describe('T75: an unlayered consumer :root rule wins, before and after hydration', () => {
  const read = (page: Page) =>
    page.evaluate(
      names => Object.fromEntries(names.map(n => [n, getComputedStyle(document.documentElement).getPropertyValue(n).trim()])),
      Object.keys(CONSUMER_VARS)
    );

  for (const place of ['head', 'end'] as const) {
    for (const width of WIDTHS) {
      test(`consumer rule at the ${place === 'head' ? 'start of the document (head)' : 'end of the body'}, width ${width}`, async ({ browser }) => {
        const query = `scenario=all&consumer=${place}`;
        const off = await open(browser, query, { js: false, width });
        expect(await read(off.page), 'server HTML').toEqual(CONSUMER_VARS);
        await off.context.close();
        const on = await open(browser, query, { js: true, width });
        expect(await read(on.page), 'after hydration').toEqual(CONSUMER_VARS);
        await on.context.close();
      });
    }
  }

  test('the override changes what a component paints (positive control)', async ({ browser }) => {
    const off = await open(browser, 'scenario=all&consumer=end', { js: true, width: 1280 });
    const bg = await off.page
      .getByRole('button', { name: 'Primary', exact: true })
      .evaluate(el => getComputedStyle(el).backgroundColor);
    await off.context.close();
    expect(bg).toBe('rgb(1, 2, 3)');
  });
});

test.describe('T76: every toolkit style element carries the nonce and is applied', () => {
  interface Info {
    name: string;
    nonce: string;
    rules: number;
  }
  /** Every style element except Base UI's own (out of scope). */
  const styles = (page: Page) =>
    page.evaluate((): Info[] =>
      [...document.querySelectorAll('style')]
        .filter(s => !(s.getAttribute('data-href') ?? '').startsWith('base-ui'))
        .filter(s => (s.textContent ?? '').trim() !== '')
        .map(s => ({
          name: s.id || s.getAttribute('data-href') || (s.textContent ?? '').slice(0, 60),
          nonce: s.nonce ?? '',
          rules: s.sheet ? s.sheet.cssRules.length : 0,
        }))
    );

  for (const js of [false, true]) {
    test(js ? 'after hydration and a toast' : 'in the server HTML, scripts off', async ({ browser }) => {
      const { context, page } = await open(browser, 'scenario=all&nonce', { js, width: 1280 });
      if (js) await fireToast(page);
      const found = await styles(page);
      await context.close();
      expect(found.length, 'style elements found').toBeGreaterThanOrEqual(12);
      expect(found.filter(s => s.nonce !== NONCE).map(s => s.name), 'without the nonce').toEqual([]);
      expect(found.filter(s => s.rules === 0).map(s => s.name), 'blocked by the CSP or empty').toEqual([]);
    });
  }
});

test.describe('T77: auto corners come from the nearest layout domain only', () => {
  const corners = (page: Page, testid: string) =>
    page.locator(`[data-ai-testid="${testid}"]`).evaluate(el => {
      const cs = getComputedStyle(el);
      return [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius];
    });
  const ORIENTATIONS = ['horizontal', 'vertical'] as const;
  const SLOTS = ['first', 'second'] as const;

  // Cards only: a Content has no radius or border of its own, so a corner it
  // squares cannot be observed.
  test('with no domain no corner is squared, and one domain squares some', async ({ browser }) => {
    const { context, page } = await open(browser, 'scenario=layout', { js: true, width: 1280 });
    const none = await corners(page, 'card-none');
    const singles: Record<string, string[]> = {};
    for (const o of ORIENTATIONS) for (const s of SLOTS) singles[`${o}-${s}`] = await corners(page, `card-single-${o}-${s}`);
    await context.close();
    expect(none.every(r => r !== '0px'), `a card outside any domain is round: ${none}`).toBe(true);
    for (const [name, c] of Object.entries(singles)) {
      expect(c.filter(r => r === '0px').length, `${name} squares some corners: ${c}`).toBeGreaterThan(0);
      expect(c.filter(r => r !== '0px').length, `${name} keeps some corners: ${c}`).toBeGreaterThan(0);
    }
  });

  test('nested two and three deep, the corners are those of the nearest domain alone', async ({ browser }) => {
    const { context, page } = await open(browser, 'scenario=layout', { js: true, width: 1280 });
    const wrong: string[] = [];
    let checked = 0;
    for (const inner of ORIENTATIONS) {
      for (const slot of SLOTS) {
        const want = (await corners(page, `card-single-${inner}-${slot}`)).join(' ');
        const nested = ORIENTATIONS.flatMap(outer => SLOTS.map(outerSlot => `card-nest-${outer}-${outerSlot}-${inner}-${slot}`));
        nested.push(`card-deep-${inner}-${slot}`);
        for (const id of nested) {
          const got = (await corners(page, id)).join(' ');
          checked++;
          if (got !== want) wrong.push(`${id}: ${got}, nearest domain alone gives ${want}`);
        }
      }
    }
    await context.close();
    expect(checked).toBe(20);
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
});

test.describe('L-no-replay: a panel open on its first render does not animate open', () => {
  /** Harness.tsx's replay panels, with the open animation each may only play after a user action. */
  const PANELS = [
    { name: 'accordion-default', animation: 'ai-accordion-slide-down' },
    { name: 'accordion-multiple-expand', animation: 'ai-accordion-slide-down' },
    { name: 'collapsible-default', animation: 'ai-collapsible-slide-down' },
    { name: 'collapsible-controlled', animation: 'ai-collapsible-slide-down' },
  ];

  interface Replays {
    /** `<panel> <animation> <how it was seen>`, one per distinct observation. */
    seen: string[];
    frames: number;
  }

  /** Runs before every script of the page: `animationstart` in capture, and `getAnimations()` once a frame. */
  function watchOpenAnimations(names: string[]) {
    const replays = { seen: [] as string[], frames: 0 };
    (window as unknown as { __replays: typeof replays }).__replays = replays;
    const note = (target: Element | null, name: string, how: string) => {
      if (!names.includes(name)) return;
      const entry = `${target?.closest('[data-replay]')?.getAttribute('data-replay') ?? '(elsewhere)'} ${name} ${how}`;
      if (!replays.seen.includes(entry)) replays.seen.push(entry);
    };
    document.addEventListener('animationstart', e => note(e.target as Element, e.animationName, 'animationstart'), true);
    const frame = () => {
      replays.frames++;
      for (const a of document.getAnimations()) {
        if (a instanceof CSSAnimation) note((a.effect as KeyframeEffect).target, a.animationName, 'getAnimations');
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  const replays = (page: Page) => page.evaluate(() => (window as unknown as { __replays: Replays }).__replays);

  async function framesPass(page: Page, count: number) {
    const from = (await replays(page)).frames;
    await page.waitForFunction(to => (window as unknown as { __replays: Replays }).__replays.frames >= to, from + count);
  }

  for (const variant of VARIANTS) {
    test(`${variant.name}: none in the server HTML, none at hydration, one after a user opens it`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'no-preference' });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(watchOpenAnimations, PANELS.map(p => p.animation));
      // The client bundle is held back, so the server HTML is on screen by itself first.
      let release: () => void = () => {};
      const held = new Promise<void>(resolve => (release = resolve));
      await page.route('**/client.js', async route => {
        await held;
        await route.continue();
      });

      await page.goto(`${origin}/fouc?${variant.query.replace('scenario=all', 'scenario=replay')}`, { waitUntil: 'commit' });
      for (const panel of PANELS) {
        await expect(page.locator(`[data-replay="${panel.name}"]`).getByText('Body', { exact: true }), `${panel.name} is open`).toBeVisible();
      }
      await framesPass(page, 20);
      expect(await page.evaluate(() => window.__foucReady), 'the client has not run yet').toBeUndefined();
      expect((await replays(page)).seen, 'open animations in the server HTML').toEqual([]);

      release();
      await page.waitForFunction(() => window.__foucReady === true);
      await framesPass(page, 30);
      expect(errors, 'uncaught page errors (hydration included)').toEqual([]);
      expect((await replays(page)).seen, 'open animations at or after hydration').toEqual([]);

      // Opening by user action animates as before (and shows the two observers do see it).
      for (const panel of PANELS) {
        const root = page.locator(`[data-replay="${panel.name}"]`);
        const button = root.getByRole('button');
        await button.click();
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(root.getByText('Body', { exact: true }), `${panel.name} is closed`).toBeHidden();
        await button.click();
        await expect
          .poll(async () => (await replays(page)).seen, { message: `${panel.name} animates when the user opens it` })
          .toContain(`${panel.name} ${panel.animation} animationstart`);
      }
      await context.close();
    });
  }
});
