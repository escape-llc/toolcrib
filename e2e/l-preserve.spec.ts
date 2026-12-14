/**
 * #1308 step 2c, law L-preserve (contract v2, comment 7700418395; amendment A1, comment 7700587908).
 *
 * Computed values are the same as at 55eaa82, at rest, hovered, keyboard-focused and pressed, for the background
 * and text colour, the outline longhands, the four corner radii, `transform`, the transition property and
 * duration and `z-index`; for elements that had `all: 'unset'`, for every computed property (custom properties
 * aside). Surfaces: the demo with toasts, dialogs, popovers, menus and listboxes opened, and the fixture page
 * `demo/harness/preserve.html`.
 *
 * A one-time local migration check, not part of the permanent suite (arbiter ruling on #1308 step 2c): it is
 * skipped unless `L_PRESERVE=1`. Baselines exist for win32 only.
 *
 *   $env:L_PRESERVE='1'; npx playwright test e2e/l-preserve.spec.ts --project=chromium --project=webkit
 *
 * Oracle: `fixtures/l-preserve/<browser>-<platform>.<surface>.json`, captured in the browser from 55eaa82 before
 * any `src/` change (with `UPDATE_L_PRESERVE=1` as well). NEVER regenerate it from a tree that changed `src/`.
 *
 * A selector that matches nothing, a missing element, or an extra one is a failure.
 */
import { test, expect, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gotoTab, gotoRoute, systemRoute } from './nav';

const UPDATE = !!process.env.UPDATE_L_PRESERVE;
const DIR = join(import.meta.dirname, 'fixtures', 'l-preserve');

test.use({ viewport: { width: 1280, height: 900 } });
test.skip(process.env.L_PRESERVE !== '1', 'one-time local migration check for #1308: set L_PRESERVE=1');

const LISTED = [
  'background-color',
  'color',
  'outline-color',
  'outline-style',
  'outline-width',
  'outline-offset',
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius',
  'transform',
  'transition-property',
  'transition-duration',
  'z-index',
];

type Styles = Record<string, string>;
const STATES = ['rest', 'hover', 'focus', 'active'] as const;
type State = (typeof STATES)[number];
interface Sampled {
  /** It carried inline `all: unset` when the baseline was captured: every property is compared. */
  all: boolean;
  states: Record<State, Styles>;
}
type Snapshot = Record<string, Sampled>;

// ---- baseline file format: rest is stored against a common map, every other state against rest -------------------

interface Stored {
  common: Styles;
  elements: Record<string, { all?: true; rest: Styles; hover: Styles; focus: Styles; active: Styles }>;
}

const minus = (styles: Styles, base: Styles): Styles => Object.fromEntries(Object.entries(styles).filter(([k, v]) => base[k] !== v));

function encode(snapshot: Snapshot): string {
  const common = Object.values(snapshot).find((s) => s.all)?.states.rest ?? {};
  const out: Stored = { common, elements: {} };
  for (const [key, s] of Object.entries(snapshot)) {
    out.elements[key] = {
      ...(s.all ? { all: true as const } : {}),
      rest: s.all ? minus(s.states.rest, common) : s.states.rest,
      hover: minus(s.states.hover, s.states.rest),
      focus: minus(s.states.focus, s.states.rest),
      active: minus(s.states.active, s.states.rest),
    };
  }
  const lines = Object.entries(out.elements).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  return `{"common": ${JSON.stringify(common)},\n"elements": {\n${lines.join(',\n')}\n}}\n`;
}

function decode(text: string): Snapshot {
  const stored = JSON.parse(text) as Stored;
  return Object.fromEntries(
    Object.entries(stored.elements).map(([key, e]) => {
      const rest = e.all ? { ...stored.common, ...e.rest } : e.rest;
      const states = { rest, hover: { ...rest, ...e.hover }, focus: { ...rest, ...e.focus }, active: { ...rest, ...e.active } };
      return [key, { all: !!e.all, states }];
    })
  );
}

// ---- sampling -----------------------------------------------------------------------------------------------

/** Jumps every finite animation and transition to its end, twice, so values are settled and not mid-flight. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let i = 0; i < 2; i++) {
      for (const a of document.getAnimations()) {
        try {
          a.finish();
        } catch {
          /* infinite: nothing to finish */
        }
      }
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
    }
  });
}

interface Target {
  id: number;
  key: string;
  all: boolean;
}

/** Tags the elements to sample and names each by its surface cell, tag and position. */
async function collect(page: Page, scope: string, selector: string): Promise<Target[]> {
  return page.evaluate(
    ([scopeSelector, sel]) => {
      const counts = new Map<string, number>();
      const out: Array<{ id: number; key: string; all: boolean }> = [];
      let id = 0;
      const seen = new Set<Element>();
      for (const root of Array.from(document.querySelectorAll(scopeSelector))) {
        const name = root.getAttribute('data-lp') ?? scopeSelector;
        const matched = [...(root.matches(sel) ? [root] : []), ...Array.from(root.querySelectorAll(sel))];
        for (const el of matched) {
          if (seen.has(el)) continue;
          seen.add(el);
          const base = `${name} | ${el.tagName.toLowerCase()}`;
          const n = counts.get(base) ?? 0;
          counts.set(base, n + 1);
          el.setAttribute('data-lp-id', String(id));
          // `all: unset` expands to every longhand; no component sets caret-color itself.
          out.push({ id, key: `${base} ${n}`, all: (el as HTMLElement).style.getPropertyValue('caret-color') === 'unset' });
          id++;
        }
      }
      return out;
    },
    [scope, selector] as const
  );
}

/** Reads until two reads 80ms apart agree: a popup positions, and paint reaches the engine, some frames late. */
async function read(page: Page, id: number, all: boolean): Promise<Styles> {
  let last = await readOnce(page, id, all);
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(80);
    const next = await readOnce(page, id, all);
    if (JSON.stringify(next) === JSON.stringify(last)) return next;
    last = next;
  }
  return last;
}

async function readOnce(page: Page, id: number, all: boolean): Promise<Styles> {
  await settle(page);
  return page.evaluate(
    ([elementId, everything, listed]) => {
      const el = document.querySelector(`[data-lp-id="${elementId}"]`);
      if (!el) return { gone: 'yes' };
      const cs = getComputedStyle(el);
      const names = everything ? Array.from(cs).filter((n) => !n.startsWith('--')) : (listed as string[]);
      const out: Record<string, string> = {};
      for (const n of [...new Set([...names, ...(listed as string[])])].sort()) out[n] = cs.getPropertyValue(n);
      return out;
    },
    [id, all, LISTED] as const
  );
}

/** Releases the mouse without a click, a swipe or a selection reaching the page. */
async function release(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { lpStop?: (e: Event) => void };
    w.lpStop = (e) => {
      e.stopImmediatePropagation();
      e.preventDefault();
    };
    for (const type of ['click', 'mouseup', 'pointerup', 'pointermove', 'mousemove']) window.addEventListener(type, w.lpStop, true);
  });
  await page.mouse.move(1, 1);
  await page.mouse.up();
  await page.evaluate(() => {
    const w = window as unknown as { lpStop: (e: Event) => void };
    for (const type of ['click', 'mouseup', 'pointerup', 'pointermove', 'mousemove']) window.removeEventListener(type, w.lpStop, true);
  });
}

async function sample(page: Page, target: Target, all: boolean): Promise<Record<State, Styles>> {
  const { id } = target;
  const centre = () =>
    page.evaluate(async (elementId) => {
      const el = document.querySelector(`[data-lp-id="${elementId}"]`);
      if (!el) return null;
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      // The engine hit-tests the pointer against the last painted frame.
      for (let i = 0; i < 3; i++) await new Promise<void>((r) => requestAnimationFrame(() => r()));
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    }, id);
  // Focus goes back to where it was, not to nowhere: blurring would close an open menu or listbox.
  const stash = () =>
    page.evaluate(() => {
      (window as unknown as { lpFocus: Element | null }).lpFocus = document.activeElement;
    });
  const restore = () =>
    page.evaluate(() => {
      const was = (window as unknown as { lpFocus: HTMLElement | null }).lpFocus;
      const now = document.activeElement as HTMLElement | null;
      if (now === was) return;
      if (was && was !== document.body && was.isConnected) was.focus({ preventScroll: true });
      else now?.blur?.();
    });

  await page.mouse.move(1, 1);
  await stash();
  const at = await centre();
  const rest = await read(page, id, all);

  if (at) await page.mouse.move(at.x, at.y);
  const hover = await read(page, id, all);
  await page.mouse.move(1, 1);
  await restore();

  await page.keyboard.press('Shift');
  const focused = await page.evaluate((elementId) => {
    const el = document.querySelector<HTMLElement>(`[data-lp-id="${elementId}"]`);
    el?.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
    return !!el && document.activeElement === el && el.matches(':focus-visible');
  }, id);
  const focus = { ...(await read(page, id, all)), 'lp-focus-visible': String(focused) };
  await restore();

  const again = await centre();
  let active = rest;
  if (again) {
    await page.mouse.move(again.x, again.y);
    await page.mouse.down();
    active = await read(page, id, all);
    await release(page);
    await restore();
  }
  return { rest, hover, focus: focus, active };
}

/** `fresh`, when given, rebuilds the surface before each element and returns that element's new tag. */
async function sampleSurface(
  page: Page,
  out: Snapshot,
  baseline: Snapshot | null,
  surface: string,
  scope: string,
  selector: string,
  fresh?: () => Promise<Target[]>
): Promise<void> {
  await settle(page);
  const targets = await collect(page, scope, selector);
  expect(targets.length, `${scope} ${selector} matches something`).toBeGreaterThan(0);
  for (const [i, first] of targets.entries()) {
    const t = fresh ? (await fresh())[i] : first;
    expect(t.key, 'the same element after a rebuild').toBe(first.key);
    const key = `${surface} :: ${t.key}`;
    const all = baseline ? (baseline[key]?.all ?? false) : t.all;
    out[key] = { all, states: await sample(page, t, all) };
    for (const state of STATES) expect(out[key].states[state].gone, `${key} [${state}] still in the document`).toBeUndefined();
  }
}

// ---- comparison ---------------------------------------------------------------------------------------------

function compare(browser: string, surface: string, got: Snapshot): void {
  const file = join(DIR, `${browser}-${process.platform}.${surface}.json`);
  if (UPDATE) {
    mkdirSync(DIR, { recursive: true });
    writeFileSync(file, encode(got), 'utf8');
    return;
  }
  expect(existsSync(file), `no baseline ${file}: capture it from 55eaa82 (see this file's header)`).toBe(true);
  const want = decode(readFileSync(file, 'utf8'));
  expect(Object.keys(got).sort(), 'the sampled elements').toEqual(Object.keys(want).sort());
  const differences: string[] = [];
  for (const [key, w] of Object.entries(want)) {
    for (const state of STATES) {
      const a = w.states[state];
      const b = got[key].states[state];
      for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (a[name] !== b[name]) differences.push(`${key} [${state}] ${name}: ${a[name]} -> ${b[name]}`);
      }
    }
  }
  expect(differences.slice(0, 40), `${differences.length} computed values differ from 55eaa82`).toEqual([]);
}

/** The states must really differ somewhere, or the sampling is not reaching them. */
function witnesses(got: Snapshot): void {
  const changed = (state: State, name: string) => Object.values(got).filter((s) => s.states[state][name] !== s.states.rest[name]).length;
  expect(changed('hover', 'background-color'), 'hover paints something').toBeGreaterThan(0);
  expect(changed('focus', 'outline-color'), 'keyboard focus rings something').toBeGreaterThan(0);
  expect(changed('active', 'transform'), 'press scales something').toBeGreaterThan(0);
}

// ---- the fixture page ---------------------------------------------------------------------------------------

/** A page that crashed or lost its tree must not pass as a smaller snapshot. */
let pageErrors: string[];
test.beforeEach(({ page }) => {
  pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
});
test.afterEach(() => expect(pageErrors, 'page errors').toEqual([]));

const FIXTURE_SELECTOR = [
  '.ai-btn',
  '.ai-tab-trigger',
  '.ai-focus-ring',
  '.toolcrib-group > *',
  '[data-ai-layout-slot] > *',
  '[data-ai-layout-slot] > * > :first-child',
  '[data-ai-layout-slot] > * > :last-child',
  '.lp-anchor',
].join(', ');

/** Outside a group or pane, also every control with no ring or paint class: triggers, former `all: unset` ones. */
const ALONE_SELECTOR = [
  FIXTURE_SELECTOR,
  'button',
  'a[href]',
  ...['button', 'checkbox', 'switch', 'radio', 'tab', 'option', 'listbox', 'treeitem'].map((r) => `[role="${r}"]`),
].join(', ');

for (const part of ['group', 'panes', 'alone'] as const) {
  test(`L-preserve: fixture page, ${part}`, async ({ page, browserName }) => {
    test.setTimeout(900_000);
    const file = join(DIR, `${browserName}-${process.platform}.${part}.json`);
    const baseline = !UPDATE && existsSync(file) ? decode(readFileSync(file, 'utf8')) : null;
    await page.goto(`/demo/harness/preserve.html?part=${part}`);
    await page.waitForFunction(() => !!window.lpCells);
    await page.evaluate(() => document.fonts.ready);

    const cells = await page.evaluate(() => window.lpCells!);
    expect(cells.length).toBeGreaterThan(20);
    const got: Snapshot = {};
    const selector = part === 'alone' ? ALONE_SELECTOR : FIXTURE_SELECTOR;
    for (const cell of cells) {
      const show = async () => {
        await page.mouse.move(1, 1);
        await page.evaluate((name) => window.lpShow!(name), cell);
        await page.locator(`[data-lp="${cell}"]`).waitFor({ state: 'attached' });
        // A measured component (Breadcrumb's collapse) renders again some frames later: wait until the
        // elements to sample stop changing.
        const keys = async () => (await collect(page, '[data-lp]', selector)).map((t) => t.key).join();
        let last = await keys();
        for (let i = 0; i < 12; i++) {
          await page.waitForTimeout(150);
          await settle(page);
          const next = await keys();
          if (next === last) break;
          last = next;
        }
      };
      await show();
      await sampleSurface(page, got, baseline, part, '[data-lp]', selector, async () => {
        await show();
        return collect(page, '[data-lp]', selector);
      });
    }
    const sampledCells = new Set(Object.keys(got).map((k) => k.split(' :: ')[1].split(' | ')[0]));
    expect(cells.filter((c) => !sampledCells.has(c)), 'cells with no sampled element').toEqual([]);
    if (part === 'alone') {
      expect(Object.values(got).filter((s) => s.all).length, 'elements that had all: unset').toBeGreaterThan(20);
      witnesses(got);
    }
    compare(browserName, part, got);
  });
}

// ---- the demo, with its overlays open -----------------------------------------------------------------------

const RINGED = '.ai-btn, .ai-tab-trigger, .ai-focus-ring';

const DEMO: Array<[string, (page: Page) => Promise<void>, string, string]> = [
  [
    'toasts',
    async (page) => {
      await gotoTab(page, 'Catalog');
      await gotoRoute(page, systemRoute('toasts'), '#cat-sys-toasts');
      await page.getByRole('button', { name: 'Fire Sticky Toast w/ Action' }).click();
      await page.locator('.ai-toast-root').first().waitFor();
    },
    '.ai-toast-root',
    `.ai-toast-root, ${RINGED}`,
  ],
  [
    'modal',
    async (page) => {
      await gotoTab(page, 'Catalog', 'Modal');
      await page.getByRole('button', { name: 'Open Modal Dialog' }).click();
      await page.locator('[data-ai-testid="modal-container"]').waitFor();
    },
    '[data-ai-testid="modal-container"]',
    RINGED,
  ],
  [
    'alert-dialog',
    async (page) => {
      await gotoTab(page, 'Catalog', 'AlertDialog');
      await page.getByText('Blocking Confirmation').locator('..').getByRole('button', { name: /Delete Record/ }).click();
      await page.locator('[data-ai-testid="alertdialog-container"]').waitFor();
    },
    '[data-ai-testid="alertdialog-container"]',
    RINGED,
  ],
  [
    'drawer',
    async (page) => {
      await gotoTab(page, 'Catalog', 'Drawer');
      await page.getByRole('button', { name: 'Open Drawer' }).click();
      await page.getByRole('dialog').waitFor();
    },
    '[role="dialog"]',
    RINGED,
  ],
  [
    'popup',
    async (page) => {
      await gotoTab(page, 'Catalog', 'Popup');
      await page.getByRole('button', { name: 'Toggle Popup Menu' }).click();
      await page.locator('.ai-popup-content').waitFor();
    },
    '.ai-popup-content',
    `.ai-popup-content, ${RINGED}`,
  ],
  [
    'dropdown-menu',
    async (page) => {
      await gotoTab(page, 'Catalog', 'DropdownMenu');
      await page.getByRole('button', { name: 'User Actions Menu' }).click();
      await page.getByRole('menu').waitFor();
    },
    '[role="menu"]',
    '[role="menu"], [role="menuitem"]',
  ],
  [
    'context-menu',
    async (page) => {
      await gotoTab(page, 'Catalog', 'ContextMenu');
      await page.getByText('Right-click this area').click({ button: 'right' });
      await page.getByRole('menu').waitFor();
    },
    '[role="menu"]',
    '[role="menu"], [role="menuitem"]',
  ],
  [
    'combobox-listbox',
    async (page) => {
      await gotoTab(page, 'Catalog', 'Combobox');
      await page.getByRole('combobox', { name: 'Skills' }).click();
      await page.getByRole('listbox').waitFor();
    },
    '[role="listbox"]',
    '[role="listbox"], [role="option"]',
  ],
  [
    'select-listbox',
    async (page) => {
      await gotoTab(page, 'Forms & Zod Engine');
      await page.getByRole('combobox', { name: 'Role Level' }).click();
      await page.getByRole('listbox').waitFor();
    },
    '[role="listbox"]',
    '[role="listbox"], [role="option"]',
  ],
];

test('L-preserve: demo, with toasts, dialogs, popovers, menus and listboxes open', async ({ page, browserName }) => {
  test.setTimeout(900_000);
  const file = join(DIR, `${browserName}-${process.platform}.demo.json`);
  const baseline = !UPDATE && existsSync(file) ? decode(readFileSync(file, 'utf8')) : null;
  const got: Snapshot = {};
  for (const [surface, open, scope, selector] of DEMO) {
    await page.goto('/');
    await open(page);
    await sampleSurface(page, got, baseline, surface, scope, selector);
  }
  compare(browserName, 'demo', got);
});
