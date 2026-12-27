import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test, expect, type Page } from '@playwright/test';
import { DataTable, type Column } from '../src/components/DataTable/DataTable';
import { Card } from '../src/components/Card/Card';
import { SurfaceProvider } from '../src/theme/SurfaceContext';
import { computeServerThemeCSS } from '../src/theme/serverThemeCSS';

// Issue #1293 (DataTable interior fills in surface mode), laws T50/T51 (text contrast on a domain's painted level)
// and T64 (backgrounds still paint, the engine decides), measured in Chromium and WebKit.
//
// The unit suite (src/__tests__/surfaceMode.dataTable.law.test.tsx) proves WHICH level each fill paints and which
// `data-ai-domain` sits on which element. It cannot show what an engine does with it, which is what this file
// probes, as the step 1 brief asks (amendment 1, ruling 8, "unverified"): a DataTable cell's text takes its colour
// from `var(--ai-color-text)`; does that resolve against the nearest domain element (a stripe `<tr>`, the
// `<thead>`, the footer), so the text clears 4.5:1 on the level painted behind it?
//
// The page is built from the real component (`renderToStaticMarkup`, array data, so rows are in the first frame)
// and the stylesheet the library ships (`computeServerThemeCSS`: `:root` variables, the domain rules). Nothing is
// mocked. Text is measured as painted: the element's computed `color` against the first non-transparent computed
// `background-color` at or above it (pinned cells paint a gradient layer and are measured through their `<th>`
// row only, the sticky header cells, which paint a flat colour).
//
// Expected: every measured text clears 4.5:1 (WCAG 2.2 SC 1.4.3, the bar T50 sets for `text` and `text-muted`), in
// light and dark, at the three surface contrasts, at frame levels 1, 2 and 3. Below the cap a stripe row's
// background differs from a plain row's; at the cap it does not (the tone disappears).

interface Row { id: number; name: string; city: string }
const ROWS: Row[] = [1, 2, 3, 4, 5, 6].map((i) => ({ id: i, name: `Name ${i}`, city: `City ${i}` }));
const COLS: Column<Row>[] = [
  { key: 'id', title: 'ID', pinned: 'left', width: 80 },
  { key: 'name', title: 'Name', width: 120 },
  { key: 'city', title: 'City', width: 120 },
];

function tableHtml(depth: number): string {
  let tree: ReactNode = createElement(DataTable<Row>, { data: ROWS, columns: COLS, defaultPageSize: 4, rowKey: (r: Row) => r.id, selectable: true });
  for (let i = 0; i < depth; i++) tree = createElement(Card, null, tree);
  return renderToStaticMarkup(createElement(SurfaceProvider, { separation: 'surface' }, tree));
}

async function load(page: Page, depth: number, dark: boolean, contrast: 'sm' | 'md' | 'lg') {
  const css = computeServerThemeCSS({ separation: 'surface', isDarkMode: dark, surfaceContrast: contrast } as never);
  const html = `<!doctype html><html><head><style>${css.rootVariablesCSS}\n${css.contrastDomainsCSS}\n${css.edgeCSS}\n${css.typographyCSS}</style></head><body style="margin:0"><div style="width: 900px">${tableHtml(depth)}</div></body></html>`;
  await page.setContent(html);
}

interface Measure { what: string; ratio: number; bg: string }

/** Contrast of every measured text against the colour painted behind it, and the effective background of a stripe vs a plain row. */
function measureInPage() {
  const rgb = (c: string): [number, number, number, number] => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.fillStyle = '#000000';
    ctx.fillStyle = c;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3]];
  };
  // Runs inside the page, so it cannot import the kit's toLinear (src/__tests__/testUtils/cssEval.ts).
  const lum = ([r, g, b]: number[]) => {
    const f = (v: number) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a: number[], b: number[]) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const behind = (el: Element): string => {
    for (let e: Element | null = el; e; e = e.parentElement) {
      const bg = getComputedStyle(e).backgroundColor;
      if (rgb(bg)[3] !== 0 && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg;
    }
    return 'rgb(255, 255, 255)';
  };
  const out: Array<{ what: string; ratio: number; bg: string }> = [];
  const measure = (what: string, el: Element) => {
    const bg = behind(el);
    out.push({ what, ratio: ratio(rgb(getComputedStyle(el).color), rgb(bg)), bg });
  };
  const rows = Array.from(document.querySelectorAll('tr[aria-rowindex]')).filter((r) => !r.closest('thead'));
  for (const th of Array.from(document.querySelectorAll('thead th'))) {
    if (th.textContent?.trim()) measure(`header "${th.textContent.trim()}"`, th);
  }
  rows.forEach((tr, i) => {
    const idx = Number(tr.getAttribute('aria-rowindex')) - 2;
    // columns 2 and 3 are the unpinned data cells: they paint nothing and show the row's fill
    for (const td of Array.from(tr.querySelectorAll('td[data-ai-grid-col="2"], td[data-ai-grid-col="3"]'))) measure(`row ${idx}${idx % 2 === 1 ? ' (stripe)' : ''} "${td.textContent?.trim()}"`, td);
    void i;
  });
  const status = document.querySelector('[role="status"]');
  if (status) measure('footer status text', status);
  const plain = rows.find((tr) => (Number(tr.getAttribute('aria-rowindex')) - 2) % 2 === 0)!.querySelector('td[data-ai-grid-col="2"]')!;
  const stripe = rows.find((tr) => (Number(tr.getAttribute('aria-rowindex')) - 2) % 2 === 1)!.querySelector('td[data-ai-grid-col="2"]')!;
  // the DataTable's own frame: the nearest domain element around the table (the Cards around it come first in the document)
  const frame = document.querySelector('table')!.closest('[data-ai-domain^="surface-"]')!;
  const thead = document.querySelector('thead')!;
  return {
    measures: out,
    plainBg: behind(plain),
    stripeBg: behind(stripe),
    headerBg: behind(thead),
    frameBg: getComputedStyle(frame).backgroundColor,
    frameDomain: frame.getAttribute('data-ai-domain'),
  };
}

for (const dark of [false, true]) {
  for (const contrast of ['sm', 'md', 'lg'] as const) {
    test.describe(`${dark ? 'dark' : 'light'}, surface contrast ${contrast}`, () => {
      for (const depth of [0, 1, 2]) {
        const L = Math.min(depth + 1, 3);
        test(`frame level ${L} (depth ${depth}): header, body and footer text clear 4.5:1 on the level painted behind them`, async ({ page }) => {
          await load(page, depth, dark, contrast);
          const m = await page.evaluate(measureInPage);
          expect(m.frameDomain, 'the frame took the level the contract gives its depth').toBe(`surface-${L}`);
          expect(m.measures.length, 'header, rows and footer were measured').toBeGreaterThanOrEqual(10);
          const low = m.measures.filter((x: Measure) => x.ratio < 4.5).map((x: Measure) => `${x.what}: ${x.ratio.toFixed(2)} on ${x.bg}`);
          expect(low, low.join('\n')).toEqual([]);
        });

        test(`frame level ${L} (depth ${depth}): ${L < 3 ? 'a stripe row and the header read a different tone from a plain row' : 'the tone disappears at the cap: stripe, plain row and frame are the same colour'}`, async ({ page }) => {
          await load(page, depth, dark, contrast);
          const m = await page.evaluate(measureInPage);
          if (L < 3) {
            expect(m.stripeBg, 'stripe row vs plain row').not.toBe(m.plainBg);
            expect(m.headerBg, 'header vs plain row').not.toBe(m.plainBg);
          } else {
            expect(m.stripeBg, 'stripe row at the cap').toBe(m.plainBg);
            expect(m.plainBg, 'plain row shows the frame').toBe(m.frameBg);
          }
        });
      }
    });
  }
}
