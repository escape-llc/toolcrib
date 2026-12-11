/**
 * #1289 (2c, surface mode), law N1 (level function) and the container rules of A2, A4 and Q2, Q3.
 *
 * Contract: issue #1289, "Contract (step 0)", "Owner rulings on the step-0 contract" (Q2, Q3) and "Contract
 * amendment 1" ("a container whose edge drops takes a level; a container that keeps its edge takes none";
 * "Block with a soft subtheme starts an `<s>-bg` domain, takes no level and does not step the depth";
 * "AppShell: header and sidebar each take level 1, their content sees depth 1"; "Fills in surface mode: a
 * container paints its level's `--ai-color-surface-N`").
 *
 *  - N1: for depth d >= 0 a container's level is `min(d + 1, 3)`, its children see depth d + 1, and a provider
 *    resets the depth to 0. Source: owner rulings 2026-12-10 ("page plus three", "levels restart"). Model-based
 *    over every sequence of containers and provider resets up to length 5, plus depth 0..8.
 *  - A container takes the level by carrying `data-ai-domain="surface-<level>"` and painting
 *    `--ai-color-surface-<level>` on the same element (the 2b rule supplies the matching text).
 *  - Q2: inside a bordered parent, the outermost container of a surface region keeps its border and is still
 *    level 1; at page level nothing is kept.
 *  - Q3: Block `surface` and `container` take a level; `primary` and `transparent` do not.
 *
 * Misreadings caught (frozen at step 0b of #1289):
 *  - M1 (separation read from the DOM): a region that is a context only still changes levels inside portals
 *    and inside components (here: the reset and the theme-level mode).
 *  - M5 (Block `primary` takes a level; the region edge read as the provider boundary itself; a border-keeping
 *    Block still taking a level).
 */
import type { ReactElement, ReactNode } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { Card } from '../components/Card/Card';
import { Block } from '../components/Layout/Block';
import { ThemeProvider } from '../theme/themeContext';
import { SurfaceProvider } from '../theme/SurfaceContext';
import { CONTAINERS, appShellMain } from './testUtils/surfaceCases';
import {
  describeLevels, domainOf, dropsEdge, expectCarriers, hasLevel, keepsBorder, levelAt, levelCarriers, nestCards, region, subject, subjectRoot,
} from './testUtils/surfaceMode';

afterEach(() => cleanup());

describe('N1: the level function, over every sequence of containers and resets', () => {
  /** 'C' = a Card, 'R' = a SurfaceProvider (surface) that resets the depth. */
  const SEQUENCES: string[] = [];
  const build = (prefix: string, n: number) => {
    SEQUENCES.push(prefix);
    if (n === 0) return;
    build(`${prefix}C`, n - 1);
    build(`${prefix}R`, n - 1);
  };
  build('', 5);
  const cards = SEQUENCES.filter((s) => s.includes('C'));

  function tree(seq: string, inner: ReactNode): ReactElement {
    if (seq === '') return <>{inner}</>;
    const rest = tree(seq.slice(1), inner);
    return seq[0] === 'C' ? <Card>{rest}</Card> : <SurfaceProvider separation="surface">{rest}</SurfaceProvider>;
  }

  it('every Card takes min(depth + 1, 3), where depth counts the Cards since the last reset', () => {
    expect(cards.length).toBeGreaterThan(40);
    const failures: string[] = [];
    for (const seq of cards) {
      // The sequence is wrapped in one outer region so that a leading Card is at depth 0.
      const { container, unmount } = render(region(tree(seq, <span>leaf</span>)));
      const expected: number[] = [];
      let depth = 0;
      for (const ch of seq) {
        if (ch === 'R') depth = 0;
        else expected.push(levelAt(depth++));
      }
      const carriers = levelCarriers(container);
      const got = carriers.map((c) => Number(domainOf(c)!.slice('surface-'.length)));
      if (JSON.stringify(got) !== JSON.stringify(expected)) failures.push(`${seq}: want ${expected.join(',')} got ${got.join(',')} (${describeLevels(carriers)})`);
      carriers.forEach((c, i) => {
        if (!hasLevel(c, expected[i])) failures.push(`${seq}: card ${i} does not paint --ai-color-surface-${expected[i]} with its domain`);
      });
      unmount();
    }
    expect(failures, failures.slice(0, 8).join('\n')).toEqual([]);
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8])('a Card at depth %i is level min(d + 1, 3) (deeper stays on 3)', (d) => {
    const { container } = render(region(nestCards(d, <Card>subject-card</Card>)));
    const carriers = levelCarriers(container);
    expect(carriers).toHaveLength(d + 1);
    expect(domainOf(carriers[d])).toBe(`surface-${levelAt(d)}`);
    expect(levelAt(d)).toBe(d >= 2 ? 3 : d + 1);
  });

  it('a surface-mode Card does not wrap or add an element: levels come from attributes and paint on the Card itself', () => {
    const { container } = render(region(<Card>x</Card>));
    expect(levelCarriers(container)).toHaveLength(1);
    expect(container.firstElementChild).toBe(levelCarriers(container)[0]);
  });
});

describe('where the mode comes from', () => {
  it('a ThemeProvider with separation surface starts levels with no SurfaceProvider at all', () => {
    const { container } = render(
      <ThemeProvider initialParameters={{ separation: 'surface' } as never}>
        <Card><Card>inner</Card></Card>
      </ThemeProvider>,
    );
    expect(levelCarriers(container).map((c) => domainOf(c))).toEqual(['surface-1', 'surface-2']);
  });

  it('a SurfaceProvider border region inside a surface theme turns levels off, and a surface region inside a border theme turns them on', () => {
    const off = render(
      <ThemeProvider initialParameters={{ separation: 'surface' } as never}>
        <SurfaceProvider separation="border"><Card>x</Card></SurfaceProvider>
      </ThemeProvider>,
    );
    expect(levelCarriers(off.container)).toHaveLength(0);
    off.unmount();
    const on = render(
      <ThemeProvider initialParameters={{ separation: 'border' } as never}>
        <SurfaceProvider separation="surface"><Card>x</Card></SurfaceProvider>
      </ThemeProvider>,
    );
    expect(levelCarriers(on.container).map((c) => domainOf(c))).toEqual(['surface-1']);
  });

  it('without a separation prop a SurfaceProvider keeps the theme mode but restarts the levels', () => {
    const { container } = render(
      <ThemeProvider initialParameters={{ separation: 'surface' } as never}>
        <Card><Card><SurfaceProvider><Card>x</Card></SurfaceProvider></Card></Card>
      </ThemeProvider>,
    );
    expect(levelCarriers(container).map((c) => domainOf(c))).toEqual(['surface-1', 'surface-2', 'surface-1']);
  });
});

describe('every container of the list takes its level and gives its content the next', () => {
  it.each(CONTAINERS.map((c) => [c.name, c] as const))('%s: level min(d + 1, 3) at depth 0..3, painting its level, then its content is one deeper', (_name, c) => {
    const failures: string[] = [];
    for (const d of [0, 1, 2, 3]) {
      const { container, unmount } = render(region(nestCards(d, subject(c.ui()))));
      const own = c.painter(subjectRoot(container));
      if (!hasLevel(own, levelAt(d))) failures.push(`depth ${d}: ${c.name}'s own element is ${domainOf(own)}, want surface-${levelAt(d)} painted with its token`);
      if (!c.name.startsWith('Block') && !dropsEdge(own)) failures.push(`depth ${d}: ${c.name} does not drop its edge`);
      unmount();
      if (!c.contentSlot) continue;
      const inner = render(region(nestCards(d, subject(c.ui(<Card>inner-card</Card>)))));
      // Descendants follow their ancestors in document order, so the last carrier whose text is the inner card's is the inner card.
      const innerCard = levelCarriers(subjectRoot(inner.container)).filter((el) => el.textContent === 'inner-card').pop();
      if (!innerCard || !hasLevel(innerCard, levelAt(d + 1))) failures.push(`depth ${d}: a Card inside ${c.name} is ${innerCard ? domainOf(innerCard) : 'missing'}, want surface-${levelAt(d + 1)}`);
      inner.unmount();
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });

  it('AppShell.Main is page level: a Card in Main is level 1, while a Card in the header or sidebar is level 2 (amendment 1)', () => {
    const { container } = render(region(appShellMain(<Card>in-main</Card>)));
    const main = container.querySelector('main')!;
    expect(levelCarriers(main).map((c) => domainOf(c))).toEqual(['surface-1']);
    const header = CONTAINERS.find((c) => c.name === 'AppShell.Header')!;
    const side = CONTAINERS.find((c) => c.name === 'AppShell.Sidebar')!;
    for (const c of [header, side]) {
      const r = render(region(c.ui(<Card>in-shell</Card>)));
      expect(hasLevel(c.painter(r.container), 1), c.name).toBe(true);
      // The tree holds the header and the sidebar, siblings that each take level 1 (contract A2 and amendment 1:
      // "header and sidebar each take level 1, their content sees depth 1"), and the Card, one level deeper.
      // Descendants follow their ancestors in document order, so the last carrier with the card's text is the card.
      const carriers = levelCarriers(r.container);
      expect(carriers.map((el) => domainOf(el)).sort(), c.name).toEqual(['surface-1', 'surface-1', 'surface-2']);
      const card = carriers.filter((el) => el.textContent === 'in-shell').pop()!;
      expect(domainOf(card), c.name).toBe('surface-2');
      expect(card, c.name).not.toBe(c.painter(r.container));
      r.unmount();
    }
    expect(domainOf(container.querySelector('main')!)).toBeNull();
  });
});

describe('Q3 and amendment 1: which Blocks are containers', () => {
  it.each(['surface', 'container'] as const)('Block background=%s takes a level, paints it, and steps the depth', (background) => {
    const { container } = render(region(<Block background={background}><Card>inner</Card></Block>));
    const [block, card] = expectCarriers(container, 2);
    expect(hasLevel(block, 1)).toBe(true);
    expect(hasLevel(card, 2)).toBe(true);
  });

  it.each(['primary', 'transparent'] as const)('Block background=%s takes no level and does not step the depth', (background) => {
    const { container } = render(region(<Block background={background}><Card>inner</Card></Block>));
    expect(levelCarriers(container).map((c) => domainOf(c))).toEqual(['surface-1']);
    expect(container.firstElementChild!.hasAttribute('data-ai-domain')).toBe(false);
  });

  it('a Block with a soft subtheme starts its <s>-bg domain, takes no level and does not step the depth', () => {
    const { container } = render(region(<Block background="surface" subtheme="error"><Card>inner</Card></Block>));
    const block = container.firstElementChild!;
    expect(domainOf(block)).toBe('error-bg');
    expect(levelCarriers(container).map((c) => domainOf(c))).toEqual(['surface-1']);
  });

  it('a Block with an explicit border keeps its border, takes no level and does not step the depth (an explicit choice beats surface mode)', () => {
    const { container } = render(region(<Block background="surface" border><Card>inner</Card></Block>));
    const block = container.firstElementChild!;
    expect(domainOf(block)).toBeNull();
    expect(keepsBorder(block)).toBe(true);
    expect(levelCarriers(container).map((c) => domainOf(c))).toEqual(['surface-1']);
  });
});

describe('A4/Q2: the region boundary', () => {
  it('levels restart at a region, and the region carries no attribute of its own', () => {
    const { container } = render(
      region(<Card><Card><SurfaceProvider separation="surface"><Card>restarted</Card></SurfaceProvider></Card></Card>),
    );
    expect(levelCarriers(container).map((c) => domainOf(c))).toEqual(['surface-1', 'surface-2', 'surface-1']);
  });

  it('inside a bordered parent the outermost container of the region keeps its border and is level 1; its content drops edges from level 2', () => {
    const { container } = render(
      <Card>
        <SurfaceProvider separation="surface"><Card><Card>deeper</Card></Card></SurfaceProvider>
      </Card>,
    );
    const outer = container.firstElementChild as HTMLElement;
    expect(domainOf(outer)).toBeNull(); // the bordered parent is border mode
    expect(keepsBorder(outer)).toBe(true);
    const [first, second] = expectCarriers(container, 2);
    expect(hasLevel(first, 1)).toBe(true);
    expect(keepsBorder(first), 'the region\'s own edge keeps its border').toBe(true);
    expect(dropsEdge(first)).toBe(false);
    expect(hasLevel(second, 2)).toBe(true);
    expect(dropsEdge(second)).toBe(true);
  });

  it('at page level there is no bordered parent, so nothing is kept: the first container drops its edge', () => {
    const { container } = render(region(<Card>first</Card>));
    const [first] = expectCarriers(container, 1);
    expect(hasLevel(first, 1)).toBe(true);
    expect(dropsEdge(first)).toBe(true);
  });

  it('M5: the provider boundary is not itself the kept edge: a second region restarts inside the first and its first container keeps nothing', () => {
    // Inside a SURFACE parent (not a bordered one) a nested region's first container drops its edge like any other.
    const { container } = render(
      region(<Card><SurfaceProvider separation="surface"><Card>nested-region</Card></SurfaceProvider></Card>),
    );
    const [outer, nested] = expectCarriers(container, 2);
    expect(dropsEdge(outer)).toBe(true);
    expect(hasLevel(nested, 1)).toBe(true);
    expect(dropsEdge(nested)).toBe(true);
  });
});
