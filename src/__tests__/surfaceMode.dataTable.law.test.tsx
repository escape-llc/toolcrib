/**
 * #1293 (follow-up to #1289 / #1292): DataTable interior fills in surface mode.
 *
 * Contract: issue #1293, "Contract (step 0)" (owner ruling 2026-12-11) and "Contract amendment 1" (arbiter; wins
 * on conflict). In surface mode, when the DataTable's frame took a level L:
 *  - base fills (the opaque underlay of pinned body cells, and any cell or placeholder-row fill that was
 *    `--ai-color-surface`) paint level L, carry no domain of their own;
 *  - toned fills (the header row and every pinned header cell, the select-all cell, stripe rows, the pagination
 *    footer) paint `nextLevel(L)` = min(L + 1, 3), each on the painting element with `data-ai-domain="surface-N"`;
 *  - at L = 3 the toned level equals the frame's (the tone disappears; nothing paints above 3 and no new fallback
 *    colour is invented);
 *  - a pinned cell is the row's own fill composited over level L (a striped pinned cell reads L + 1);
 *  - a consumer-set `--ai-table-stripe-bg` is ignored at a level (#1295 changed T70; it still wins with no level,
 *    see stripeRegionLevel.law.test.tsx); `striped: false` still gives no stripes; in surface mode
 *    with a frame level the slice stops emitting the stripe variable (ruling 1), so stripes fall through to the level;
 *  - controls (page-size select, pagination buttons, checkboxes) are out of scope and keep `--ai-color-surface`;
 *  - border mode is byte-identical to main 6d31642 (T65).
 *
 * This file is LAWS.md T69 (base and toned fills, the cap, border mode unchanged).
 *
 * Laws: T62 (the level function: min(depth + 1, 3)), T65 (border mode identical), T60 (a domain sits on the element
 * that paints), T64 (backgrounds still paint when domains are off: the fills are inline, not domain rules), T67
 * (two adjacent painted tones differ unless at the cap). T50/T51 (contrast on the painted levels) is proved for the
 * tokens by their own laws; what this file adds is the attribution law "the domain that governs a cell's text is the
 * level that paints behind it", and the real-browser probe is e2e/datatable-surface-fills.spec.ts.
 *
 * Elements are found by public attributes only (`thead`, `th`, `td`, `tr[aria-rowindex]`, `data-ai-placeholder`,
 * `data-ai-domain`, the page-size select's `aria-label`), never by implementation. A stripe row is a body row with an
 * odd 0-based data index (aria-rowindex 3, 5, ...), the rule today's DataTable already follows.
 *
 * Misreadings caught (frozen on #1293, comment 7639287017):
 *  - M1 levels swapped: the header/stripe/footer test needs level L + 1, the base underlay level L.
 *  - M2 level beats the consumer override: the consumer-variable test.
 *  - M3 invented fallback at the cap: the cap tests (only transparent or surface-3 at L = 3, no hex in a fill).
 *  - M4 border mode also switches: the border-mode byte tests, in all four ways of being in border mode.
 *  - M5 domain on the wrong things: base fills and the table root carry none; every toned painter carries its own.
 *  - M6 clamp the domain but paint level 4: no token above surface-3 anywhere.
 */
import type { CSSProperties, ReactElement } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { DataTable, type Column, type DataTableProps } from '../components/DataTable/DataTable';
import { ThemeProvider } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { levelAt, levelCarriers, nestCards, region, subject, subjectRoot } from './testUtils/surfaceMode';
import {
  bodyRows, domainLevelOf, fillOf, footerOf, isSticky, paintedLevelBehind, paints, readsBareSurface, readsSurfaceContainer,
  bgDecls, tableSection,
} from './testUtils/tableFills';
import './testUtils/surfaceCases';
import { rootVar } from './testUtils/documentStyles';
import { stripColorFallbacks } from './testUtils/slicesBatch9c';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('style');
});

interface Row { id: number; name: string; city: string }
const ROWS: Row[] = [1, 2, 3, 4, 5, 6].map((i) => ({ id: i, name: `Name ${i}`, city: `City ${i}` }));

const PINNED_COLS: Column<Row>[] = [
  { key: 'id', title: 'ID', pinned: 'left', width: 80 },
  { key: 'name', title: 'Name', width: 120 },
  { key: 'city', title: 'City', pinned: 'right', width: 120 },
];
const PLAIN_COLS: Column<Row>[] = [
  { key: 'id', title: 'ID' },
  { key: 'name', title: 'Name' },
  { key: 'city', title: 'City' },
];
const PENDING = { getRows: () => new Promise<never>(() => {}) };

type Extra = Pick<DataTableProps<Row>, 'overrides'>;
interface Config { name: string; footer: boolean; rows: boolean; ui: (extra?: Extra) => ReactElement }
const CONFIGS: Config[] = [
  {
    name: 'selectable, pinned left and right, row commands, pagination',
    footer: true,
    rows: true,
    ui: (x) => (
      <DataTable<Row> data={ROWS} columns={PINNED_COLS} defaultPageSize={4} rowKey={(r) => r.id} selectable rowCommands={[{ id: 'open', label: 'Open' }]} {...x} />
    ),
  },
  {
    name: 'plain: no selection, no pinning, pagination',
    footer: true,
    rows: true,
    ui: (x) => <DataTable<Row> data={ROWS} columns={PLAIN_COLS} defaultPageSize={4} rowKey={(r) => r.id} {...x} />,
  },
  {
    name: 'placeholder rows (a pending data source, selectable, pinned, no pagination)',
    footer: false,
    rows: true,
    ui: (x) => (
      <DataTable<Row> data={PENDING as never} columns={PINNED_COLS} rowKey={(r) => r.id} selectable pagination={false} itemHeight={40} containerHeight={300} {...x} />
    ),
  },
];

type Way = 'bare' | 'themed';
interface Mounted { root: HTMLElement; frame: HTMLElement }

function mount(ui: ReactElement, depth: number, way: Way, themeInit?: object): Mounted {
  const tree = region(nestCards(depth, subject(ui)));
  const wrapped =
    way === 'themed' ? <ThemeProvider initialParameters={{ separation: 'surface' } as never} {...(themeInit as object)}>{tree}</ThemeProvider> : tree;
  const { container } = render(wrapped);
  const root = subjectRoot(container);
  const carriers = levelCarriers(root);
  if (carriers.length === 0) throw new Error('no element carries a surface-N domain: the DataTable frame did not take a level');
  return { root, frame: carriers[0] };
}

const tonedOf = (L: number) => Math.min(L + 1, 3);
const tok = (n: number) => `--ai-color-surface-${n}`;

/** Every violation of the fill contract in `root` for a frame at level `L`. `stripes` says whether stripe rows are toned or transparent. */
function fillFailures(root: HTMLElement, frame: HTMLElement, L: number, cfg: Config, stripes: 'toned' | 'off' | { custom: string }): string[] {
  const f: string[] = [];
  const T = tonedOf(L);
  const capped = L === 3;

  if (frame.getAttribute('data-ai-domain') !== `surface-${L}`) f.push(`frame is ${frame.getAttribute('data-ai-domain')}, want surface-${L}`);

  // A toned painter: paints level T (at the cap: level 3, or transparent when it need not be opaque) and carries its own domain.
  const toned = (label: string, el: Element, opaque: boolean, allowCustom?: string) => {
    const fl = fillOf(el);
    const got = fl ? (fl.flat ?? `[${fl.overlay} over ${fl.underlay}]`) : '(paints nothing)';
    const okFills = capped ? (opaque ? [tok(3)] : [tok(3), 'transparent']) : [tok(T)];
    if (allowCustom) okFills.push(allowCustom);
    if (!fl || fl.flat === null || !okFills.includes(fl.flat)) f.push(`${label}: paints ${got}, want ${okFills.join(' or ')}`);
    const dom = el.getAttribute('data-ai-domain');
    if (!allowCustom) {
      if (capped ? dom !== null && dom !== 'surface-3' : dom !== `surface-${T}`) f.push(`${label}: domain ${dom}, want ${capped ? 'none or surface-3' : `surface-${T}`}`);
    }
  };

  // header: the row and every pinned cell are toned fills
  const thead = root.querySelector('thead');
  if (!thead) throw new Error('no <thead>');
  if (!capped) toned('thead', thead, false);
  else if (paints(thead)) toned('thead', thead, false);
  const headerEls = [thead, ...Array.from(thead.querySelectorAll('tr, th'))] as HTMLElement[];
  for (const el of headerEls) {
    if (el.tagName === 'TH' && isSticky(el)) toned(`pinned th "${el.textContent?.trim() || 'select-all'}"`, el, true);
    else if (el !== thead && paints(el)) toned(`<${el.tagName.toLowerCase()}> in thead`, el, false);
  }
  const selectAll = thead.querySelector('[aria-label="Select all rows on this page"]');
  if (selectAll) {
    const cell = selectAll.closest('th');
    if (!cell) f.push('select-all checkbox is not in a <th>');
    else toned('select-all cell', cell, true);
  }

  // body rows
  if (cfg.rows) {
    for (const { tr, index, stripe } of bodyRows(root)) {
      const label = `row ${index}${stripe ? ' (stripe)' : ''}`;
      const tone = stripe && stripes !== 'off';
      if (tone && typeof stripes === 'object') {
        const fl = fillOf(tr);
        if (!fl || fl.flat !== stripes.custom) f.push(`${label}: paints ${fl?.flat}, want the consumer's ${stripes.custom}`);
      } else if (tone) toned(label, tr, false);
      else {
        const fl = fillOf(tr);
        if (fl && fl.flat !== 'transparent') f.push(`${label}: a plain row paints ${fl.flat}, want transparent`);
        if (tr.hasAttribute('data-ai-domain')) f.push(`${label}: a base row carries a domain`);
      }
      const wantOverlay: string[] = tone ? (typeof stripes === 'object' ? [stripes.custom] : capped ? [tok(3), 'transparent'] : [tok(T)]) : ['transparent'];
      for (const td of Array.from(tr.querySelectorAll<HTMLElement>('td'))) {
        const cell = `${label} cell ${td.getAttribute('data-ai-grid-col') ?? '?'}`;
        if (isSticky(td)) {
          const fl = fillOf(td);
          if (!fl || fl.flat !== null) f.push(`${cell}: a pinned cell must paint overlay over underlay, got ${JSON.stringify(fl)}`);
          else {
            if (fl.underlay !== tok(L)) f.push(`${cell}: underlay is ${fl.underlay}, want ${tok(L)} (level L)`);
            if (!fl.overlay || !wantOverlay.includes(fl.overlay)) f.push(`${cell}: overlay is ${fl.overlay}, want ${wantOverlay.join(' or ')}`);
          }
          if (!tone && td.hasAttribute('data-ai-domain')) f.push(`${cell}: a base pinned cell carries a domain`);
        } else if (paints(td)) f.push(`${cell}: a plain cell paints ${JSON.stringify(fillOf(td))}, want nothing`);
      }
    }
    for (const el of [root.querySelector('table'), root.querySelector('tbody')]) {
      if (el && el.hasAttribute('data-ai-domain')) f.push(`<${el.tagName.toLowerCase()}> carries a domain (base fills inherit the frame's)`);
    }
  }

  // footer
  if (cfg.footer) toned('pagination footer', footerOf(root), false);

  // text attribution: the domain that governs a cell's text is the level painted behind it
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('thead th, tr[aria-rowindex] td'))) {
    // a consumer's own stripe colour has no level, so there is no domain to attribute on those rows
    const row = el.closest('tr');
    if (typeof stripes === 'object' && row && !row.closest('thead') && (Number(row.getAttribute('aria-rowindex')) - 2) % 2 === 1) continue;
    const behind = paintedLevelBehind(el);
    const dom = domainLevelOf(el);
    if (behind === null || dom !== behind) f.push(`<${el.tagName.toLowerCase()} col ${el.getAttribute('data-ai-grid-col') ?? '?'}>: text domain is surface-${dom}, painted level behind is ${behind}`);
  }

  // hygiene
  for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
    if (readsSurfaceContainer(el)) f.push(`<${el.tagName.toLowerCase()}> still reads --ai-color-surface-container`);
    if (/--ai-color-surface-(?:[4-9]|\d{2,})/.test(el.getAttribute('style') ?? '')) f.push(`<${el.tagName.toLowerCase()}> reads a level above 3`);
    if (/surface-(?:[4-9]|\d{2,})/.test(el.getAttribute('data-ai-domain') ?? '')) f.push(`<${el.tagName.toLowerCase()}> has a domain above surface-3`);
  }
  for (const el of tableSection(root)) {
    if (readsBareSurface(el)) f.push(`<${el.tagName.toLowerCase()}> in the table still reads bare --ai-color-surface`);
    for (const [k, v] of bgDecls(el)) if (/#[0-9a-f]{3,8}\b/i.test(v)) f.push(`<${el.tagName.toLowerCase()}> ${k} carries a hex fallback: ${v}`);
  }
  return f;
}

const DEPTHS = [0, 1, 2, 3] as const;
const WAYS: Way[] = ['bare', 'themed'];

describe('T62/T65 contract: in surface mode, base fills paint level L and toned fills paint nextLevel(L)', () => {
  it.each(CONFIGS.map((c) => [c.name, c] as const))('%s: frames at depth 0 to 3 (levels 1, 2, 3, 3), with and without a ThemeProvider', (_n, cfg) => {
    const failures: string[] = [];
    for (const way of WAYS) {
      for (const d of DEPTHS) {
        const { root, frame } = mount(cfg.ui(), d, way);
        for (const m of fillFailures(root, frame, levelAt(d), cfg, 'toned')) failures.push(`${way}, depth ${d} (L = ${levelAt(d)}): ${m}`);
        cleanup();
        document.documentElement.removeAttribute('style');
      }
    }
    expect(failures, failures.slice(0, 12).join('\n')).toEqual([]);
  });

  it('is not vacuous: a depth-0 render has a toned header, stripe rows, pinned cells and a footer to check', () => {
    const { root } = mount(CONFIGS[0].ui(), 0, 'bare');
    expect(root.querySelector('thead')).not.toBeNull();
    expect(bodyRows(root).filter((r) => r.stripe).length).toBeGreaterThanOrEqual(2);
    expect(Array.from(root.querySelectorAll('tbody td, tr[aria-rowindex] td')).filter(isSticky).length).toBeGreaterThanOrEqual(4);
    expect(footerOf(root)).toBeTruthy();
  });

  it('the header is a different tone from the body below the cap (T67), and the same level at the cap', () => {
    for (const d of DEPTHS) {
      const { root, frame } = mount(CONFIGS[1].ui(), d, 'bare');
      const L = levelAt(d);
      const head = fillOf(root.querySelector('thead')!);
      const body = frame.getAttribute('data-ai-domain');
      expect(body, `depth ${d}`).toBe(`surface-${L}`);
      if (L < 3) expect(head?.flat, `depth ${d}: header over a level ${L} body`).toBe(tok(L + 1));
      else expect([tok(3), 'transparent']).toContain(head?.flat ?? 'transparent');
      cleanup();
    }
  });
});

describe('cap (M3, M6): at L = 3 nothing paints above level 3 and no fallback colour is invented', () => {
  it.each(CONFIGS.map((c) => [c.name, c] as const))('%s: depth 2 and 3', (_n, cfg) => {
    for (const d of [2, 3]) {
      const { root } = mount(cfg.ui(), d, 'bare');
      const html = root.outerHTML;
      const levels = Array.from(html.matchAll(/--ai-color-surface-(\d+)/g)).map((m) => Number(m[1]));
      expect(Math.max(...levels), `depth ${d}: highest surface level read`).toBe(3);
      expect(html, `depth ${d}`).not.toMatch(/surface-container/);
      for (const th of Array.from(root.querySelectorAll<HTMLElement>('thead th')).filter(isSticky)) {
        expect(fillOf(th)?.flat, `depth ${d}: a pinned header cell stays opaque at the cap`).toBe(tok(3));
      }
      cleanup();
    }
  });
});

describe('stripes: striped false, the consumer variable and the slice', () => {
  it.each(CONFIGS.map((c) => [c.name, c] as const))('%s: overrides striped false leaves no stripes at any level, header and footer stay toned', (_n, cfg) => {
    const failures: string[] = [];
    for (const way of WAYS) {
      for (const d of [0, 1, 2]) {
        const { root, frame } = mount(cfg.ui({ overrides: { stripes: setTo({ on: false }) } }), d, way);
        for (const m of fillFailures(root, frame, levelAt(d), cfg, 'off')) failures.push(`${way}, depth ${d}: ${m}`);
        cleanup();
        document.documentElement.removeAttribute('style');
      }
    }
    expect(failures, failures.slice(0, 12).join('\n')).toEqual([]);
  });

  it.each(CONFIGS.map((c) => [c.name, c] as const))('%s: a consumer --ai-table-stripe-bg is ignored at a level (M2, T70 as changed by #1295), at level 1 and at the cap', (_n, cfg) => {
    const custom = 'rgb(10, 20, 30)';
    const failures: string[] = [];
    for (const way of WAYS) {
      for (const d of [0, 3]) {
        const ui = <div style={{ '--ai-table-stripe-bg': custom } as CSSProperties}>{cfg.ui()}</div>;
        const { root, frame } = mount(ui, d, way);
        for (const m of fillFailures(root, frame, levelAt(d), cfg, 'toned')) failures.push(`${way}, depth ${d}: ${m}`);
        cleanup();
        document.documentElement.removeAttribute('style');
      }
    }
    expect(failures, failures.slice(0, 12).join('\n')).toEqual([]);
  });

  it('an override of another field (density) does not bring the stripe variable back as the old container tone', () => {
    const { root, frame } = mount(CONFIGS[0].ui({ overrides: { density: setTo({ step: 'sm' }) } }), 1, 'themed');
    expect(fillFailures(root, frame, 2, CONFIGS[0], 'toned')).toEqual([]);
  });

  it('client slice emission: a surface-mode ThemeProvider writes no --ai-table-stripe-bg; border mode writes the container tone as before', () => {
    render(<ThemeProvider initialParameters={{ separation: 'surface' } as never}><div /></ThemeProvider>);
    expect(rootVar('--ai-table-stripe-bg')).toBe('');
    cleanup();
    document.documentElement.removeAttribute('style');
    render(<ThemeProvider initialParameters={{ separation: 'border' } as never}><div /></ThemeProvider>);
    expect(rootVar('--ai-table-stripe-bg')).toBe('var(--ai-color-surface-container)');
  });

  it('server slice emission mirrors the client: no --ai-table-stripe-bg in surface mode, unchanged in border mode', () => {
    const surface = computeServerThemeCSS({ separation: 'surface' } as never).rootVariablesCSS;
    const border = computeServerThemeCSS({ separation: 'border' } as never).rootVariablesCSS;
    const bare = computeServerThemeCSS().rootVariablesCSS;
    expect(surface).not.toMatch(/--ai-table-stripe-bg/);
    expect(border).toMatch(/--ai-table-stripe-bg: var\(--ai-color-surface-container\);/);
    expect(bare).toBe(border);
  });

  it('striped false in the theme slice state still emits transparent in surface mode (client and server), so stripes stay off', () => {
    render(<ThemeProvider initialParameters={{ separation: 'surface' } as never} initialSliceStates={{ table: { stripes: setTo({ on: false }) } }}><div /></ThemeProvider>);
    expect(rootVar('--ai-table-stripe-bg')).toBe('transparent');
    cleanup();
    expect(computeServerThemeCSS({ separation: 'surface' } as never, { table: { stripes: setTo({ on: false }) } }).rootVariablesCSS).toMatch(/--ai-table-stripe-bg: transparent;/);
  });

  it.each(CONFIGS.map((c) => [c.name, c] as const))('%s: with the theme slice striped false and surface mode, no stripe row is toned', (_n, cfg) => {
    const { root, frame } = mount(cfg.ui(), 1, 'themed', { initialSliceStates: { table: { stripes: setTo({ on: false }) } } });
    expect(fillFailures(root, frame, 2, cfg, 'off')).toEqual([]);
  });
});

describe('controls are not interior fills: they keep --ai-color-surface (out of scope)', () => {
  it('the page-size select and the pagination buttons still read the bare token in surface mode, at every depth', () => {
    for (const d of DEPTHS) {
      const { root } = mount(CONFIGS[0].ui(), d, 'bare');
      for (const sel of ['select[aria-label="Rows per page"]', 'button[aria-label="Next page"]', 'button[aria-label="Previous page"]']) {
        const el = root.querySelector(sel);
        expect(el, `${sel} exists`).not.toBeNull();
        expect(readsBareSurface(el!), `depth ${d}: ${sel}`).toBe(true);
      }
      cleanup();
    }
  });
});

describe('empty table: the header is toned and the empty state adds no stale fill', () => {
  it.each([0, 1, 2])('depth %i', (d) => {
    const cfg: Config = { name: 'empty', footer: true, rows: false, ui: () => <DataTable<Row> data={[]} columns={PLAIN_COLS} defaultPageSize={4} rowKey={(r) => r.id} /> };
    const { root, frame } = mount(cfg.ui(), d, 'bare');
    expect(fillFailures(root, frame, levelAt(d), cfg, 'toned')).toEqual([]);
  });
});

describe('T65 border mode (M4): byte-identical to main 6d31642 in every way of being in border mode', () => {
  const ways: Array<[string, (ui: ReactElement) => ReactElement]> = [
    ['no provider', (ui) => ui],
    ['ThemeProvider at the default', (ui) => <ThemeProvider>{ui}</ThemeProvider>],
    ['ThemeProvider separation border', (ui) => <ThemeProvider initialParameters={{ separation: 'border' } as never}>{ui}</ThemeProvider>],
    ['SurfaceProvider separation border', (ui) => region(ui, 'border')],
  ];

  it.each(ways.map(([n, w]) => [n, w] as const))('%s: today\'s tokens, no domain, no level, in every config', (_n, wrap) => {
    const failures: string[] = [];
    for (const cfg of CONFIGS) {
      const { container } = render(wrap(subject(cfg.ui())));
      const root = subjectRoot(container);
      if (root.querySelector('[data-ai-domain], [data-ai-edge]')) failures.push(`${cfg.name}: a domain or edge attribute appeared in border mode`);
      const thead = root.querySelector('thead')!;
      // #1308 step 7, batch 9c: literal colour fallbacks are stripped from what is read
      const read = (el: Element) => stripColorFallbacks(el.getAttribute('style') ?? '');
      if (!read(thead).includes('background: var(--ai-color-surface-container)')) failures.push(`${cfg.name}: thead background changed: ${thead.getAttribute('style')}`);
      for (const th of Array.from(thead.querySelectorAll<HTMLElement>('th')).filter(isSticky)) {
        if (!read(th).includes('background: var(--ai-color-surface-container)')) failures.push(`${cfg.name}: a pinned th background changed: ${th.getAttribute('style')}`);
      }
      for (const { tr, index, stripe } of bodyRows(root)) {
        const style = read(tr);
        const want = stripe ? 'background-color: var(--ai-table-stripe-bg, var(--ai-color-surface-container))' : 'background-color: transparent';
        if (!style.includes(want)) failures.push(`${cfg.name}: row ${index} style lost "${want}": ${style}`);
        for (const td of Array.from(tr.querySelectorAll<HTMLElement>('td')).filter(isSticky)) {
          const ts = read(td);
          const over = stripe ? 'var(--ai-table-stripe-bg, var(--ai-color-surface-container))' : 'transparent';
          const wantCell = `background: linear-gradient(${over}, ${over}), var(--ai-color-surface)`;
          if (!ts.includes(wantCell)) failures.push(`${cfg.name}: row ${index} pinned cell lost "${wantCell}": ${ts}`);
        }
      }
      if (cfg.footer) {
        const fs = read(footerOf(root));
        if (!fs.includes('background: var(--ai-color-surface-container)')) failures.push(`${cfg.name}: footer background changed: ${fs}`);
      }
      cleanup();
      document.documentElement.removeAttribute('style');
    }
    expect(failures, failures.slice(0, 8).join('\n')).toEqual([]);
  });

  it('a ThemeProvider in border mode still writes the container-tone stripe variable at :root', () => {
    render(<ThemeProvider><div /></ThemeProvider>);
    expect(rootVar('--ai-table-stripe-bg')).toBe('var(--ai-color-surface-container)');
  });
});
