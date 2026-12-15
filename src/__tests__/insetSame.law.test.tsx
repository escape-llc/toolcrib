/**
 * #1308 step 6, T83 (same when no container, and border mode), the parts' inline reads (contract items 1 and 3,
 * R-1, R-5) and misreadings V6 and V7.
 *
 * Contract: issue #1308, step 6 final contract (comment 7749780709). Expected values come from the frozen fixture
 * `fixtures/insetPre1308s6.json` (captured at 40235f6, before any change), from the contract's formulas, and from
 * spike 3 (comment 7749763666) for the sidebar's width arithmetic.
 *
 *  - T83: with the toolkit's own first-paint sheet applied, every element of every case in which no part has a
 *    direct nested container resolves to what the fixture records (padding, margin, display, width, every
 *    `data-ai-*`); the only addition in surface mode is the part marker, on the parts. Border mode: identical, no
 *    marker, no inset variable.
 *  - Parts publish `--ai-surface-inset` (inline, surface mode, no `paddingMode`); its value is the part's own
 *    inline padding of today.
 *  - Items 3, R-1, R-5 (read through a hand-written stand-in for the gate, so the inline reads are tested apart
 *    from the sheet): `--ai-surface-pad-inline: 0` zeroes the inline padding, `--ai-surface-pad-end: 0` only the
 *    bottom, and the sidebar's outer width (width plus inline padding) does not change when the gate applies.
 *  - V6: the inline padding is never the `padding` shorthand. V7: the sidebar's width does not shrink.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import baseline from './fixtures/insetPre1308s6.json';
import { BORDER_PLAIN, SURFACE_CASES, captureBorder, declarations, recordsOf, resolveTokens, rootVariables, type ElementRecord, type VarMap } from './testUtils/insetBaseline';
import {
  CARD_PART_PADDING, GAIN_VAR, INSET_VAR, PAD_END_VAR, PAD_INLINE_VAR, PART_ATTR, PART_VALUE, SIDEBAR_PART_PADDING, gatedRecord, insetRules,
} from './testUtils/insetApi';
import { SurfaceProvider } from '../theme/SurfaceContext';
import { AppShell } from '../components/AppShell/AppShell';
import { setTo } from '../theme/patchAlgebra';
import type { CssRule } from './testUtils/documentStyles';

afterEach(() => cleanup());

type Fixture = { surface: Record<string, ElementRecord[]>; border: Record<string, ElementRecord[]> };
const fixture = baseline as unknown as Fixture;
const ROOT: VarMap = rootVariables();

const region = (ui: React.ReactElement, separation: 'surface' | 'border') => <SurfaceProvider separation={separation}>{ui}</SurfaceProvider>;

/** Parts expected to carry the marker in a surface case (Card.Content and AppShell.Sidebar without `paddingMode`). */
function markers(name: string): number {
  if (/^Card\.Content paddingMode \w+$/.test(name) || /^AppShell\.Sidebar paddingMode \w+$/.test(name)) return 0;
  if (/ around a Card$/.test(name)) return 1;
  if (name.startsWith('card ')) {
    if (name === 'card wrapped Card' || name === 'card Card in a VStack' || name === 'card Card in an HStack (no absorb prop)') return 2;
    if (name === 'card Card in a Grid (no absorb prop)') return 3;
    return 1;
  }
  if (name === 'sidebar wrapped Card' || name === 'sidebar Card in a VStack' || name === 'sidebar Card in the main area') return 2;
  return 1;
}

function expectSame(actual: ElementRecord[], expected: ElementRecord[], addition: 'none' | 'marker', at: string): number {
  expect(actual.length, `${at}: element count`).toBe(expected.length);
  let added = 0;
  actual.forEach((a, i) => {
    const e = expected[i];
    const where = `${at} #${i} <${e.tag}>`;
    expect({ tag: a.tag, role: a.role, padding: a.padding, margin: a.margin, display: a.display, width: a.width }, where).toEqual({
      tag: e.tag, role: e.role, padding: e.padding, margin: e.margin, display: e.display, width: e.width,
    });
    for (const [k, v] of Object.entries(e.attrs)) expect(a.attrs[k], `${where}: ${k}`).toBe(v);
    const extra = Object.entries(a.attrs).filter(([k]) => !(k in e.attrs));
    if (addition === 'none') expect(extra, `${where}: new attributes`).toEqual([]);
    else {
      expect(extra.every(([k, v]) => k === PART_ATTR && v === PART_VALUE), `${where}: new attributes ${JSON.stringify(extra)}`).toBe(true);
      added += extra.length;
    }
  });
  return added;
}

/** Every element of `container` as it computes with the toolkit's sheet applied. */
const withSheet = (container: Element, rules: CssRule[]): ElementRecord[] => {
  const els = Array.from(container.querySelectorAll('*'));
  if (els.length === 0) throw new Error('no element rendered');
  return els.map((el) => gatedRecord(el, ROOT, rules));
};

describe('T83: a surface part with no direct nested container is what it is today', () => {
  const rules = insetRules();

  it.each(SURFACE_CASES.map(([name, ui]) => [name, ui] as const))('%s: the fixture, with the first-paint sheet applied; only the part marker is new', (name, ui) => {
    const { container } = render(region(ui(), 'surface'));
    const added = expectSame(withSheet(container, rules), fixture.surface[name], 'marker', name);
    expect(added, `${name}: part markers`).toBe(markers(name));
  });

  it('a Card part carries the marker in surface mode (a positive witness that the markers are counted)', () => {
    const { container } = render(region(SURFACE_CASES.find(([n]) => n === 'card text')![1](), 'surface'));
    expect(container.querySelectorAll(`[${PART_ATTR}="${PART_VALUE}"]`)).toHaveLength(1);
  });

  it('the sheet has gate rules at all (the sheet text is not empty of them)', () => {
    expect(rules.length).toBeGreaterThan(0);
  });
});

describe('T83: border mode is identical to today and has no marker and no inset variable', () => {
  it('every border-mode case of the capture equals the fixture, attributes included', async () => {
    const got = await captureBorder();
    const keys = Object.keys(fixture.border);
    expect(Object.keys(got)).toEqual(keys);
    for (const key of keys) expectSame(got[key], fixture.border[key], 'none', key);
  });

  it.each(BORDER_PLAIN.map(([n, ui]) => [n, ui] as const))('%s: no marker, no row marker and no --ai-surface-* variable, with or without a border region', (_name, ui) => {
    for (const wrap of [(x: React.ReactElement) => x, (x: React.ReactElement) => region(x, 'border')]) {
      const { container } = render(wrap(ui()));
      expect(container.querySelector(`[${PART_ATTR}], [data-ai-row]`)).toBeNull();
      for (const el of Array.from(container.querySelectorAll('*'))) expect(el.getAttribute('style') ?? '').not.toMatch(/--ai-surface-(inset|pad|gain)\s*:/);
      cleanup();
    }
  });
});

describe('items 1 and 3: a part publishes its inset, and reads the gate variables', () => {
  const part = (c: Element) => c.querySelector<HTMLElement>(`[${PART_ATTR}="${PART_VALUE}"]`)!;

  it('Card.Content publishes --ai-surface-inset equal to its inline padding of today (1.5rem at md, scale 1)', () => {
    const { container } = render(region(SURFACE_CASES.find(([n]) => n === 'card text')![1](), 'surface'));
    const raw = part(container).style.getPropertyValue(INSET_VAR);
    expect(raw, 'the part publishes it inline').not.toBe('');
    expect(resolveTokens(raw, ROOT)).toEqual([CARD_PART_PADDING[1]]);
  });

  it('the sidebar publishes it (0.75rem expanded, 0 collapsed)', () => {
    const open = render(region(SURFACE_CASES.find(([n]) => n === 'sidebar text')![1](), 'surface'));
    expect(resolveTokens(open.container.querySelector<HTMLElement>('aside')!.style.getPropertyValue(INSET_VAR), ROOT)).toEqual([SIDEBAR_PART_PADDING[1]]);
    cleanup();
    const closed = render(region(SURFACE_CASES.find(([n]) => n === 'sidebar Sidebar nav, collapsed')![1](), 'surface'));
    expect(resolveTokens(closed.container.querySelector<HTMLElement>('aside')!.style.getPropertyValue(INSET_VAR), ROOT)).toEqual(['0']);
  });

  it('every part republishes its own, so a nested part never reads an ancestor\'s (Card in Card.Content)', () => {
    const { container } = render(region(<>{SURFACE_CASES.find(([n]) => n === 'card Card in a Grid (no absorb prop)')![1]()}</>, 'surface'));
    const parts = Array.from(container.querySelectorAll<HTMLElement>(`[${PART_ATTR}]`));
    expect(parts).toHaveLength(3);
    for (const p of parts) expect(p.style.getPropertyValue(INSET_VAR)).not.toBe('');
  });

  it('a paddingMode part has no marker and no inset variable, while the same part without it has both', () => {
    const plain = render(region(SURFACE_CASES.find(([n]) => n === 'card text')![1](), 'surface'));
    expect(plain.container.querySelectorAll(`[${PART_ATTR}]`)).toHaveLength(1);
    cleanup();
    for (const mode of ['xs', 'sm', 'md', 'lg', 'xl']) {
      for (const name of [`Card.Content paddingMode ${mode}`, `AppShell.Sidebar paddingMode ${mode}`]) {
        const { container } = render(region(SURFACE_CASES.find(([n]) => n === name)![1](), 'surface'));
        expect(container.querySelector(`[${PART_ATTR}]`), name).toBeNull();
        expect(container.innerHTML, name).not.toContain(INSET_VAR);
        cleanup();
      }
    }
  });

  // The gate's variables, written by hand as the contract defines their effect, so the inline reads are tested apart from the sheet.
  const standIn = (declarationsOf: Array<[string, string]>): CssRule[] => [{ context: [], selector: `[${PART_ATTR}="${PART_VALUE}"]`, declarations: declarationsOf }];

  it('--ai-surface-pad-inline: 0 zeroes the inline padding and nothing else (both parts)', () => {
    for (const name of ['card text', 'sidebar text']) {
      const { container } = render(region(SURFACE_CASES.find(([n]) => n === name)![1](), 'surface'));
      const el = part(container);
      const own = name === 'card text' ? CARD_PART_PADDING : SIDEBAR_PART_PADDING;
      const r = gatedRecord(el, ROOT, standIn([[PAD_INLINE_VAR, '0px']]));
      expect(r.padding, name).toEqual([own[0], '0', own[2], '0']);
      cleanup();
    }
  });

  it('R-1: --ai-surface-pad-end: 0 zeroes only the bottom padding (both parts)', () => {
    for (const name of ['card text', 'sidebar text']) {
      const { container } = render(region(SURFACE_CASES.find(([n]) => n === name)![1](), 'surface'));
      const own = name === 'card text' ? CARD_PART_PADDING : SIDEBAR_PART_PADDING;
      const r = gatedRecord(part(container), ROOT, standIn([[PAD_END_VAR, '0px']]));
      expect(r.padding, name).toEqual([own[0], own[1], '0', own[3]]);
      cleanup();
    }
  });

  it('V7, R-5: with the gate\'s variables set, the sidebar\'s outer width (width plus inline padding) is the one of today, expanded and collapsed', () => {
    for (const name of ['sidebar text', 'sidebar Sidebar nav, collapsed']) {
      const before = fixture.surface[name].find((r) => r.tag === 'aside')!;
      const outer = (w: string, p: string[]) => Number(w) + Number(p[1]) + Number(p[3]);
      const { container } = render(region(SURFACE_CASES.find(([n]) => n === name)![1](), 'surface'));
      const gated = gatedRecord(part(container), ROOT, standIn([[PAD_INLINE_VAR, '0px'], [GAIN_VAR, `var(${INSET_VAR})`]]));
      expect(gated.padding[1], name).toBe('0');
      expect(outer(gated.width, gated.padding), `${name}: outer width`).toBeCloseTo(outer(before.width, before.padding), 6);
      // And the content area grew by exactly the padding that left (the spike's finding), so a shrinking sidebar (V7) fails.
      expect(Number(gated.width), name).toBeCloseTo(Number(before.width) + Number(before.padding[1]) + Number(before.padding[3]), 6);
      cleanup();
    }
  });

  it('R-5 at every density, `none` included: the gated sidebar has a valid width and the outer width of the same sidebar ungated', () => {
    // At density `none` the inset is a bare 0 (a number, not a length): a `calc(width + gain)` with it is invalid and the
    // width would fall to auto, so the width must stay a number here and the outer width must not move.
    for (const step of ['none', 'xs', 'sm', 'md', 'lg', 'xl'] as const) {
      const { container } = render(region(
        <AppShell layout="sidebar-left" overrides={{ density: setTo({ step }) }}>
          <AppShell.Header>h</AppShell.Header>
          <AppShell.Sidebar>side</AppShell.Sidebar>
          <AppShell.Main>m</AppShell.Main>
        </AppShell>, 'surface'));
      const outer = (r: ElementRecord) => Number(r.width) + Number(r.padding[1]) + Number(r.padding[3]);
      const plain = gatedRecord(part(container), ROOT, []);
      const gated = gatedRecord(part(container), ROOT, standIn([[PAD_INLINE_VAR, '0px'], [GAIN_VAR, `var(${INSET_VAR})`]]));
      expect(Number.isFinite(Number(gated.width)), `${step}: gated width "${gated.width}" is a number`).toBe(true);
      expect(outer(gated), `${step}: outer width`).toBeCloseTo(outer(plain), 6);
      cleanup();
    }
  });
});

describe('V6: the part\'s inline padding is longhands, never the shorthand, in both modes', () => {
  it.each(['surface', 'border'] as const)('%s: Card.Content and the sidebar write padding-block and padding-inline and no padding', (mode) => {
    for (const name of ['card text', 'sidebar text']) {
      const { container } = render(region(SURFACE_CASES.find(([n]) => n === name)![1](), mode));
      const own = name === 'card text' ? CARD_PART_PADDING : SIDEBAR_PART_PADDING;
      const parts = recordsOf(container, ROOT)
        .map((r, i) => [r, Array.from(container.querySelectorAll('*'))[i]] as const)
        .filter(([r]) => r.padding[1] === own[1] && r.padding[0] === own[0]);
      expect(parts, `${mode} ${name}: the part`).toHaveLength(1);
      const names = declarations(parts[0][1].getAttribute('style') ?? '').map(([n]) => n);
      expect(names, `${mode} ${name}`).toContain('padding-block');
      expect(names, `${mode} ${name}`).toContain('padding-inline');
      expect(names, `${mode} ${name}`).not.toContain('padding');
      cleanup();
    }
  });

  it('surface mode: the inline padding reads --ai-surface-pad-inline and the bottom reads --ai-surface-pad-end', () => {
    const { container } = render(region(SURFACE_CASES.find(([n]) => n === 'card text')![1](), 'surface'));
    const style = container.querySelector(`[${PART_ATTR}]`)!.getAttribute('style') ?? '';
    const d = Object.fromEntries(declarations(style));
    expect(d['padding-inline']).toMatch(/var\(\s*--ai-surface-pad-inline\s*,/);
    expect(d['padding-block']).toMatch(/var\(\s*--ai-surface-pad-end\s*,/);
  });
});
