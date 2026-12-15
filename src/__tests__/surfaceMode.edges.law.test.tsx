/**
 * #1289 (2c, surface mode), laws N6 and N7 (attribute half) and Z04, plus the divider rows of A5 and Q4, Q5.
 *
 * Contract: issue #1289, "Contract (step 0)" A5, the owner rulings Q4 and Q5, and "Contract amendment 1":
 *  - "Dropped edge: in surface mode the component sets `data-ai-edge="drop"` on the painting element and writes
 *    its border width inline as `var(--ai-edge-width, <border-mode value>)`."
 *  - Kept edges, per the #1252 table: inputs, buttons, checkboxes, radios, toggles, sliders; Separator, Toolbar
 *    separator, table row and column lines, chart axes; `<Block border>`; subtheme-colored edges.
 *  - Q4 narrowed to: an explicit border choice is an instance prop or `overrides`; "a value equal to its
 *    default is not a request"; a theme-level slice value never counts. Explicit: the container keeps its
 *    border and takes no level.
 *  - Q5 and amendment 1: a header keeps its rule when it shares the body's tone; the footer paints level + 1
 *    (capped at 3); where its tone differs its rule is dropped, and at the cap (equal tone) its rule stays at
 *    `hairline`.
 *  - Z04: `hairline` resolves to the keyword `thin`, never a number such as `0.0625rem`. Lines surface mode
 *    decides for itself use it. Source: CSS Backgrounds and Borders 3 section 4.3 (`thin` is a keyword); owner
 *    ruling #1228.
 *  - N7: `data-ai-edge="drop"` appears only in surface mode and never on a kept edge. Here: in surface mode it
 *    appears only with a width written through `--ai-edge-width`, only with the value `drop`, and on none of
 *    the kept edges.
 *
 * Misreadings caught (frozen at step 0b of #1289):
 *  - M3 (dropped edge as an unconditional inline `0`): `dropsEdge` requires the `var(--ai-edge-width, ...)`
 *    form, so a fixed `0` fails.
 *  - M5 (divider rows always drop; an `overrides` that restates a default counts as explicit).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { Card } from '../components/Card/Card';
import { setTo } from '../theme/patchAlgebra';
import { Accordion } from '../components/Accordion/Accordion';
import { Block } from '../components/Layout/Block';
import { Separator } from '../components/Separator/Separator';
import { CONTAINERS, CONTROLS } from './testUtils/surfaceCases';
import { paintsToken } from './testUtils/domainAttribution';
import { EDGE_ATTR, dropsEdge, expectCarriers, hasLevel, keepsBorder, levelCarriers, levelToken, nestCards, region, domainOf } from './testUtils/surfaceMode';

afterEach(() => cleanup());

const allElements = (root: Element) => [root, ...Array.from(root.querySelectorAll('*'))] as HTMLElement[];

describe('N7: data-ai-edge="drop" always comes with a width written through --ai-edge-width, and never on a kept edge', () => {
  it('in surface mode, over every container, every element with the attribute writes its width through the variable, and the attribute only ever says drop', () => {
    const failures: string[] = [];
    let drops = 0;
    for (const c of CONTAINERS) {
      const { container, unmount } = render(region(c.ui()));
      for (const el of allElements(container)) {
        const attr = el.getAttribute(EDGE_ATTR);
        const usesVar = /--ai-edge-width/.test(el.getAttribute('style') ?? '');
        if (attr !== null && attr !== 'drop') failures.push(`${c.name}: ${EDGE_ATTR}=${attr}`);
        if (attr === 'drop' && !usesVar) failures.push(`${c.name}: <${el.tagName.toLowerCase()}> ${EDGE_ATTR}=drop but no width written through the variable (an unconditional inline 0 would not return under forced colors)`);
        if (attr === 'drop') drops++;
      }
      unmount();
    }
    expect(drops, 'at least the non-Block containers drop an edge').toBeGreaterThanOrEqual(6);
    expect(failures, failures.join('\n')).toEqual([]);
  });

  it('kept edges: controls, Separator and an explicit <Block border> carry no data-ai-edge in surface mode', () => {
    const failures: string[] = [];
    for (const c of CONTROLS) {
      const { container, unmount } = render(region(c.ui()));
      const els = allElements(container);
      if (!els.some((el) => /border/.test(el.getAttribute('style') ?? ''))) failures.push(`${c.name}: renders no border at all (no positive witness)`);
      for (const el of els) if (el.hasAttribute(EDGE_ATTR)) failures.push(`${c.name}: a control's edge was dropped`);
      unmount();
    }
    const kept = render(region(<><Separator /><Block border>b</Block><Block border background="container">c</Block></>));
    for (const el of allElements(kept.container)) {
      if (el.hasAttribute(EDGE_ATTR)) failures.push(`${el.tagName.toLowerCase()}: a kept edge was dropped`);
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });
});

describe('A5/Q4: explicit choices beat surface mode, a default restated is not a choice', () => {
  it('a Card whose overrides restate every slice default still drops its edge and takes its level', () => {
    const { container } = render(region(<Card overrides={{ spacing: setTo({ step: 'md' }), headerPaint: setTo({ paint: 'none' }), headerEdge: setTo({ line: 'solid', width: 'hairline' }) }}>x</Card>));
    const [card] = expectCarriers(container, 1);
    expect(hasLevel(card, 1)).toBe(true);
    expect(dropsEdge(card)).toBe(true);
  });

  it('Q4 positive (step 2 ruling 2): an Accordion whose overrides set a border width other than the default keeps its border and takes no level', () => {
    const items = [{ value: 'a', title: 'Title A', content: 'body' }];
    const witness = render(region(<Accordion items={items} defaultValue="a" />));
    expect(levelCarriers(witness.container), 'witness: without the override surface mode gives the Accordion a level').toHaveLength(1);
    witness.unmount();
    const { container } = render(region(<Accordion items={items} defaultValue="a" overrides={{ frame: setTo({ variant: 'cards', edge: { line: 'solid', width: 'md' } }) }} />));
    const root = container.firstElementChild as HTMLElement;
    expect(levelCarriers(root)).toEqual([]);
    expect(root.querySelectorAll(`[${EDGE_ATTR}]`)).toHaveLength(0);
    expect(keepsBorder(root) || /border:/.test(root.getAttribute('style') ?? ''), 'the root still draws its border').toBe(true);
  });

  it('Q4 negative on Accordion: overrides that restate the slice default (borderWidth hairline) are not a request', () => {
    const items = [{ value: 'a', title: 'Title A', content: 'body' }];
    const { container } = render(region(<Accordion items={items} defaultValue="a" overrides={{ frame: setTo({ variant: 'cards', edge: { line: 'solid', width: 'hairline' } }) }} />));
    const [acc] = expectCarriers(container, 1);
    expect(hasLevel(acc, 1)).toBe(true);
    expect(dropsEdge(acc)).toBe(true);
  });

  it('<Block border> is an explicit request for a line: it keeps it and takes no level, whatever its background', () => {
    for (const background of ['surface', 'container', 'primary', 'transparent'] as const) {
      const { container, unmount } = render(region(<Block background={background} border>x</Block>));
      const block = container.firstElementChild!;
      expect(keepsBorder(block), background).toBe(true);
      expect(domainOf(block), background).toBeNull();
      unmount();
    }
  });
});

describe('Q5, amendment 1, Z04: the Card divider rows', () => {
  const card = () => render(region(<Card><Card.Header>HEAD</Card.Header><Card.Content>BODY</Card.Content><Card.Footer>FOOT</Card.Footer></Card>));
  const cardAt = (d: number) =>
    render(region(nestCards(d, <Card><Card.Header>HEAD</Card.Header><Card.Content>BODY</Card.Content><Card.Footer>FOOT</Card.Footer></Card>)));

  it('the header shares the body\'s tone, so it keeps its rule and has no drop of its own', () => {
    card();
    const header = screen.getByText('HEAD');
    expect(header.hasAttribute(EDGE_ATTR)).toBe(false);
    expect(header.getAttribute('style') ?? '').toMatch(/border-bottom:/);
    expect(header.hasAttribute('data-ai-domain')).toBe(false);
  });

  it.each([0, 1])('at depth %i the footer paints the next level, so its tone differs and its rule is dropped', (d) => {
    cardAt(d);
    const footer = screen.getByText('FOOT');
    expect(paintsToken(footer, levelToken(d + 2)), `footer paints ${levelToken(d + 2)}`).toBe(true);
    expect(domainOf(footer)).toBe(`surface-${d + 2}`);
    expect(dropsEdge(footer)).toBe(true);
  });

  it.each([2, 3, 5])('Z04, at depth %i (the cap) the footer\'s tone equals the body\'s, so its rule stays, at hairline: the keyword thin', (d) => {
    cardAt(d);
    const footer = screen.getByText('FOOT');
    expect(paintsToken(footer, levelToken(3))).toBe(true);
    expect(footer.hasAttribute(EDGE_ATTR)).toBe(false);
    const style = footer.getAttribute('style') ?? '';
    expect(style).toMatch(/border-top(?:-width)?:[^;]*\bthin\b/);
    expect(style).not.toMatch(/0\.0625rem/);
    expect(style).not.toMatch(/calc\([^)]*thin/);
  });

  it('a dropped footer rule falls back to the border-mode width when the variable is unset (the var() fallback keeps it)', () => {
    cardAt(0);
    const style = screen.getByText('FOOT').getAttribute('style') ?? '';
    const m = /var\(\s*--ai-edge-width\s*,\s*([^)]+)\)/.exec(style);
    expect(m, 'footer writes var(--ai-edge-width, <fallback>)').not.toBeNull();
    expect(m![1].trim()).toBe('thin');
  });
});
