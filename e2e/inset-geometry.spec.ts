/**
 * Issue #1308 step 6, the inset geometry as the browsers decide it (Chromium and WebKit):
 *  - T82: in surface mode a nested container's band spans the full width of its part and its text sits one inset
 *    of the part that holds it from the edge, at any depth (Card: bands 0..400 and text 24..376 at depth 1 to 3;
 *    sidebar: text 12 from the edge, bands full width, text in Cards 24 in), with no horizontal overflow, and the
 *    sidebar's width and Main's position are those of today (R-5, V7).
 *  - T83 (browser pin): border mode is as today (bands 0..400, 24..376, 48..352).
 *  - T85: what the gate does for each case of the contract (first child, last child, wrapped, marked rows, unmarked
 *    row, no container), against the claims the harness's own markup makes. Measured values are spike 3's
 *    (comment 7749763666 on #1308); the corner values are the computed radii.
 *  - R-2: `width: 100%` children of a gated part do not overflow it.
 *  - T86: a portaled overlay opened from a gated part is not absorbed (same panel as from an ungated part).
 *  - T87: server HTML with JavaScript off computes the same as the hydrated page for every element with an id, with
 *    and without a nonce and CSP; the gate is already applied in the server HTML.
 *
 * Sources outside the code: spike 3 measurements (px at a 16 px root, md, scale 1: Card inset 24, sidebar inset 12,
 * sidebar outer width 280); CSS Box Model; CSS Selectors 4 `:has()`; CSP Level 3. The harness is
 * demo/harness/inset, built with Vite and served from this file's own HTTP server (the dev servers are not used).
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NONCE = 'insetn0nce1308';
const CSP = `style-src 'self' 'nonce-${NONCE}'; style-src-attr 'unsafe-inline'`;

const SCENARIOS: readonly string[] = [
  'card3', 'sidebar', 'rows', 'widths', 'portal', 'border',
  ...['none', 'xs', 'sm', 'md', 'lg', 'xl'].flatMap((step) => [`sidebar-${step}`, `sidebar-${step}-plain`]),
];

let renderHarness:(props: { scenario: string; nonce?: string }) => string;
let outDir = '';
let server: http.Server;
let origin = '';

function serve(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname !== '/inset') {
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
  // Only a known scenario reaches the HTML, and as this list's own string, never the request's.
  const requested = url.searchParams.get('scenario') ?? 'card3';
  const scenario = SCENARIOS.find((s) => s === requested);
  if (scenario === undefined) {
    res.statusCode = 404;
    res.end('not found');
    return;
  }
  const nonce = url.searchParams.has('nonce') ? NONCE : undefined;
  res.setHeader('content-type', 'text/html');
  if (nonce) res.setHeader('content-security-policy', CSP);
  res.end(`<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>inset harness</title></head>
<body style="margin:0">
<div id="root" data-scenario="${scenario}" data-nonce="${nonce ?? ''}">${renderHarness({ scenario, nonce })}</div>
<script type="module" src="/client.js"></script>
</body></html>`);
}

test.beforeAll(async ({}, info) => {
  test.setTimeout(180_000);
  outDir = path.join(ROOT, 'node_modules', `.inset-${info.parallelIndex}`);
  const shared = { root: ROOT, configFile: false as const, logLevel: 'error' as const, base: '/' };
  await build({
    ...shared,
    build: {
      outDir: path.join(outDir, 'client'),
      emptyOutDir: true,
      rollupOptions: {
        input: path.join(ROOT, 'demo/harness/inset/entry-client.tsx'),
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
      ssr: path.join(ROOT, 'demo/harness/inset/entry-server.tsx'),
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
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  server?.closeAllConnections();
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
});

interface Opts { js?: boolean; nonce?: boolean; width?: number; height?: number }

async function open(browser: Browser, scenario: string, opts: Opts = {}): Promise<{ page: Page; close: () => Promise<void> }> {
  const { js = true, nonce = false, width = 900, height = 600 } = opts;
  const context = await browser.newContext({ javaScriptEnabled: js, viewport: { width, height } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const response = await page.goto(`${origin}/inset?scenario=${scenario}${nonce ? '&nonce' : ''}`);
  expect(response?.status()).toBe(200);
  if (js) await page.waitForFunction(() => (window as unknown as { __insetReady?: boolean }).__insetReady === true);
  await page.evaluate(async () => {
    // Every finite animation and transition ends (the sidebar transitions width and padding).
    for (let i = 0; i < 100; i++) {
      const running = document.getAnimations().filter((a) => a.playState !== 'finished');
      if (running.length === 0) return;
      running.forEach((a) => { try { a.finish(); } catch { /* infinite */ } });
      await new Promise((r) => requestAnimationFrame(r));
    }
  });
  expect(errors, 'uncaught page errors').toEqual([]);
  return { page, close: () => context.close() };
}

const box = (page: Page, id: string) =>
  page.evaluate((i) => {
    const r = document.getElementById(i)!.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width };
  }, id);
const css = (page: Page, id: string, prop: string) =>
  page.evaluate(([i, p]) => getComputedStyle(document.getElementById(i)!).getPropertyValue(p), [id, prop] as const);
const px = async (page: Page, id: string, prop: string) => parseFloat(await css(page, id, prop));
const near = (a: number, b: number, why: string) => expect(Math.abs(a - b), `${why}: ${a} vs ${b}`).toBeLessThanOrEqual(1);
const noOverflow = (page: Page, ids: string[]) =>
  page.evaluate((list) => {
    const bad = list.filter((i) => document.getElementById(i)!.scrollWidth > document.getElementById(i)!.clientWidth);
    return { bad, page: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  }, ids);

test.describe('T82: bands span the part, text sits one inset in, at any depth', () => {
  test('Card in Card in Card (surface): bands 0..400, text 24..376 at depth 1 to 3; no overflow; the leaf part keeps its padding', async ({ browser }) => {
    const { page, close } = await open(browser, 'card3');
    const stage = await box(page, 'stage');
    for (const id of ['c1', 'c2', 'c3']) {
      const b = await box(page, id);
      near(b.left - stage.left, 0, `${id} left`);
      near(b.right - stage.left, 400, `${id} right`);
    }
    for (const id of ['t1', 't2', 't3']) {
      const t = await box(page, id);
      near(t.left - stage.left, 24, `${id} left`);
      near(t.right - stage.left, 376, `${id} right`);
    }
    // The parts that hold a container give up their inline padding; the leaf keeps it (inherits: false).
    expect(await px(page, 'p1', 'padding-left')).toBe(0);
    expect(await px(page, 'p2', 'padding-right')).toBe(0);
    expect(await px(page, 'p3', 'padding-left')).toBe(24);
    expect(await px(page, 'p3', 'padding-right')).toBe(24);
    // The first child never reaches the top.
    expect(await px(page, 'p1', 'padding-top')).toBe(20);
    expect(await noOverflow(page, ['p1', 'p2', 'p3', 'stage'])).toEqual({ bad: [], page: 0 });
    await close();
  });

  test('sidebar (surface): text 12 in, bands full width, text in Cards 24 in, width 280 and Main at 280 as today', async ({ browser }) => {
    const { page, close } = await open(browser, 'sidebar');
    const aside = await box(page, 'aside');
    near(aside.left, 0, 'aside left');
    near(aside.width, 280, 'aside outer width (R-5, V7)');
    near((await box(page, 'main')).left, 280, 'Main starts where it does today');
    const client = await page.evaluate(() => document.getElementById('aside')!.clientWidth);
    near((await box(page, 'sbt')).left, 12, 'text in the sidebar itself is one sidebar inset in');
    for (const id of ['s1', 's2', 's3']) {
      const b = await box(page, id);
      near(b.left, aside.left, `${id} left`);
      near(b.right, aside.left + client, `${id} right (the scrollbar column excluded)`);
    }
    for (const [text, band] of [['st1', 's1'], ['st2', 's2'], ['st3', 's3']]) {
      near((await box(page, text)).left - (await box(page, band)).left, 24, `${text} one Card inset in`);
      near((await box(page, band)).right - (await box(page, text)).right, 24, `${text} right`);
    }
    expect(await px(page, 'aside', 'padding-left')).toBe(0);
    expect(await px(page, 'aside', 'padding-right')).toBe(0);
    expect(await px(page, 'aside', 'padding-top')).toBe(16);
    expect(await page.evaluate(() => { const a = document.getElementById('aside')!; return a.scrollWidth - a.clientWidth; })).toBe(0);
    await close();
  });
});

test.describe('R-5 at every density: the sidebar width and Main position do not change when the gate applies, `none` included', () => {
  for (const step of ['none', 'xs', 'sm', 'md', 'lg', 'xl']) {
    test(`density ${step}: a sidebar holding a container is as wide as one that does not, and Main starts at the same place`, async ({ browser }) => {
      const gated = await open(browser, `sidebar-${step}`);
      const g = { aside: await box(gated.page, 'aside'), main: await box(gated.page, 'main') };
      await gated.close();
      const plain = await open(browser, `sidebar-${step}-plain`);
      const p = { aside: await box(plain.page, 'aside'), main: await box(plain.page, 'main') };
      await plain.close();
      expect(p.aside.width, 'the plain sidebar has a width').toBeGreaterThan(0);
      near(g.aside.width, p.aside.width, `${step}: sidebar outer width`);
      near(g.main.left, p.main.left, `${step}: Main position`);
    });
  }
});

test.describe('T83 (browser pin): border mode is as it is today', () => {
  test('the same tree in border mode: each Card sits inside its parent by the parent\'s border plus its part\'s padding (CSS box model), the text likewise', async ({ browser }) => {
    const { page, close } = await open(browser, 'border');
    const stage = await box(page, 'stage');
    near((await box(page, 'c1')).left - stage.left, 0, 'c1 left');
    near((await box(page, 'c1')).right - stage.left, 400, 'c1 right');
    let offset = 0;
    for (const n of [1, 2, 3]) {
      offset += (await px(page, `c${n}`, 'border-left-width')) + (await px(page, `p${n}`, 'padding-left'));
      const text = await box(page, `t${n}`);
      near(text.left - stage.left, offset, `t${n} left`);
      if (n < 3) near((await box(page, `c${n + 1}`)).left - stage.left, offset, `c${n + 1} left`);
    }
    expect(await px(page, 'p3', 'padding-left')).toBe(24);
    expect(await page.evaluate(() => document.querySelector('[data-ai-inset]'))).toBeNull();
    await close();
  });
});

test.describe('T85: the gate against the claims of the markup', () => {
  test('first child: inline padding 0, bottom padding kept; last child: bottom padding 0; corners of an absorbed container 0', async ({ browser }) => {
    const { page, close } = await open(browser, 'rows');
    expect(await px(page, 'rp-first', 'padding-left')).toBe(0);
    expect(await px(page, 'rp-first', 'padding-bottom')).toBe(20);
    near((await box(page, 'rt-first')).left - (await box(page, 'stage')).left, 24, 'text after a container keeps its inset');
    expect(await px(page, 'rp-last', 'padding-left')).toBe(0);
    expect(await px(page, 'rp-last', 'padding-bottom')).toBe(0);
    for (const id of ['rc-first', 'rc-last']) {
      for (const corner of ['top-left', 'top-right', 'bottom-right', 'bottom-left']) expect(await css(page, id, `border-${corner}-radius`), `${id} ${corner}`).toBe('0px');
    }
    await close();
  });

  test('V2: a wrapped container is not absorbed: part padding kept, band inset, corners kept', async ({ browser }) => {
    const { page, close } = await open(browser, 'rows');
    expect(await px(page, 'rp-wrap', 'padding-left')).toBe(24);
    expect(await px(page, 'rp-wrap', 'padding-bottom')).toBe(20);
    const stage = await box(page, 'stage');
    near((await box(page, 'rc-wrap')).left - stage.left, 24, 'wrapped band');
    expect(await px(page, 'rc-wrap', 'border-top-left-radius')).toBeGreaterThan(0);
    await close();
  });

  test('V1: no container at all: not gated', async ({ browser }) => {
    const { page, close } = await open(browser, 'rows');
    expect(await px(page, 'rp-none', 'padding-left')).toBe(24);
    near((await box(page, 'rt-none')).left - (await box(page, 'stage')).left, 24, 'text');
    await close();
  });

  test('R-4: a marked Grid and a marked HStack of auto Cards: cells split the full width, gap 0, corners 0', async ({ browser }) => {
    const { page, close } = await open(browser, 'rows');
    const stage = await box(page, 'stage');
    for (const [a, b] of [['g1', 'g2'], ['h1', 'h2']]) {
      near((await box(page, a)).left - stage.left, 0, `${a} left`);
      near((await box(page, a)).right - stage.left, 200, `${a} right`);
      near((await box(page, b)).left - stage.left, 200, `${b} left`);
      near((await box(page, b)).right - stage.left, 400, `${b} right`);
      for (const id of [a, b]) expect(await px(page, id, 'border-top-left-radius'), `${id} corner`).toBe(0);
    }
    expect(await css(page, 'row-grid', 'column-gap')).toMatch(/^0(px)?$/);
    // Text above a marked row stays inset.
    near((await box(page, 'rt-grid')).left - stage.left, 24, 'text above the row');
    await close();
  });

  test('V4: an unmarked Grid of Cards is an ordinary child: not absorbed, gap kept, corners kept', async ({ browser }) => {
    const { page, close } = await open(browser, 'rows');
    const stage = await box(page, 'stage');
    expect(await px(page, 'rp-plain', 'padding-left')).toBe(24);
    near((await box(page, 'u1')).left - stage.left, 24, 'u1 left');
    near((await box(page, 'u2')).right - stage.left, 376, 'u2 right');
    expect(await px(page, 'u1', 'border-top-left-radius')).toBeGreaterThan(0);
    expect(parseFloat(await css(page, 'row-plain', 'column-gap'))).toBeGreaterThan(0);
    await close();
  });
});

test.describe('R-2: width:100% children of a gated part stay inside it', () => {
  test('VStack, Grid, Content and a plain div sit 24..376, a 600 px child is clamped, the nested Card is full width, nothing overflows', async ({ browser }) => {
    const { page, close } = await open(browser, 'widths');
    const stage = await box(page, 'stage');
    for (const id of ['w-vstack', 'w-grid', 'w-content', 'w-div', 'w-fixed']) {
      const b = await box(page, id);
      near(b.left - stage.left, 24, `${id} left`);
      near(b.right - stage.left, 376, `${id} right`);
    }
    near((await box(page, 'w-nested')).left - stage.left, 0, 'nested Card');
    near((await box(page, 'w-nested')).right - stage.left, 400, 'nested Card right');
    expect(await noOverflow(page, ['wp', 'stage'])).toEqual({ bad: [], page: 0 });
    await close();
  });
});

test.describe('T86: a portaled overlay opened from a gated part is not absorbed', () => {
  test('the panel opened from a gated part has the radius, margin and width of the one opened from an ungated part', async ({ browser }) => {
    const { page, close } = await open(browser, 'portal');
    const panelOf = async (trigger: string, content: string) => {
      await page.click(`#${trigger}`);
      await page.waitForSelector(`#${content}`);
      // The panel animates in: measure it at rest, not mid-animation.
      await page.evaluate(async () => {
        for (let i = 0; i < 100; i++) {
          const running = document.getAnimations().filter((a) => a.playState !== 'finished');
          if (running.length === 0) return;
          running.forEach((a) => { try { a.finish(); } catch { /* infinite */ } });
          await new Promise((r) => requestAnimationFrame(r));
        }
      });
      const info = await page.evaluate((c) => {
        let el: HTMLElement | null = document.getElementById(c);
        while (el && !el.getAttribute('data-ai-domain')) el = el.parentElement;
        const s = getComputedStyle(el!);
        return { radius: s.borderTopLeftRadius, marginL: s.marginLeft, marginR: s.marginRight, padL: s.paddingLeft, width: el!.getBoundingClientRect().width, inside: !!el!.closest('[data-ai-inset]') };
      }, content);
      await page.keyboard.press('Escape');
      await page.waitForSelector(`#${content}`, { state: 'detached' });
      return info;
    };
    const gated = await panelOf('open-gated', 'pop-gated');
    const plain = await panelOf('open-plain', 'pop-plain');
    expect(gated.inside).toBe(false);
    expect(gated.width, 'the panel opened').toBeGreaterThan(0);
    expect(gated).toEqual(plain);
    // And it is not stretched or inset by a gate: its own margin is 0.
    expect(gated.marginL).toBe('0px');
    await close();
  });
});

const SNAPSHOT_SCENARIOS: Array<[string, Opts]> = [['card3', {}], ['rows', {}], ['widths', {}], ['sidebar', {}], ['card3', { width: 375 }]];

async function snapshot(page: Page): Promise<Record<string, string>> {
  return page.evaluate(() => {
    const out: Record<string, string> = {};
    for (const el of Array.from(document.querySelectorAll('[id]'))) {
      // The toast portal and its sheet exist only on the client (nothing renders them on the server): not part of the comparison.
      if (el.id.startsWith('toolcrib-') || el.tagName === 'STYLE' || el.closest('[data-ai-testid^="toast"]') || el.querySelector('[data-ai-testid^="toast"]')) continue;
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      out[el.id] = [
        r.left.toFixed(1), r.right.toFixed(1), r.top.toFixed(1), r.bottom.toFixed(1),
        s.paddingLeft, s.paddingRight, s.paddingTop, s.paddingBottom, s.marginLeft, s.marginRight, s.maxWidth, s.columnGap,
        s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius,
      ].join(' ');
    }
    return out;
  });
}

test.describe('T87: the gate is in server HTML and computes the same before and after hydration', () => {
  for (const nonce of [false, true]) {
    for (const [scenario, opts] of SNAPSHOT_SCENARIOS) {
      test(`${scenario} @${opts.width ?? 900}${nonce ? ' with a nonce and CSP' : ''}: JavaScript off equals hydrated, element by element`, async ({ browser }) => {
        const off = await open(browser, scenario, { ...opts, js: false, nonce });
        const server = await snapshot(off.page);
        // The gate really applies in the server HTML (a positive witness, so equality cannot be two ungated pages).
        const gatedFirst = scenario === 'card3' ? await px(off.page, 'p1', 'padding-left') : scenario === 'sidebar' ? await px(off.page, 'aside', 'padding-left') : scenario === 'rows' ? await px(off.page, 'rp-first', 'padding-left') : await px(off.page, 'wp', 'padding-left');
        expect(gatedFirst, 'the part holding a container has no inline padding in server HTML').toBe(0);
        await off.close();
        const on = await open(browser, scenario, { ...opts, js: true, nonce });
        const hydrated = await snapshot(on.page);
        await on.close();
        expect(Object.keys(server).length).toBeGreaterThan(3);
        expect(hydrated).toEqual(server);
      });
    }
  }
});
