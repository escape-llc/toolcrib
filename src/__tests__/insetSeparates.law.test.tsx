/**
 * #1308 step 6, T84 (`separates` equals today's line decisions at every site) and misreading V8.
 *
 * Contract (comment 7749780709, item 6, ruling 3 of 7749268207): `separates(above, below, ambient)` in
 * `surfaceDomain.ts` is true iff the two regions show the same tone, `none` showing `ambient`; a line is drawn only
 * where tones match. It is used at the existing decision sites with no behaviour change: the edge each site keeps or
 * drops today is the edge it keeps or drops after, and a depth-3 container still drops its edge (a documented
 * exception table, not a case of the function).
 *
 * Sources: the definition above (a reference implementation written here from it, checked exhaustively); the audit's
 * Q7 list of decision sites (comment 7749199175); today's behaviour of each site as the existing laws state it (T62,
 * T63, T67).
 *
 * API designed here: `separates(above: Painted, below: Painted, ambient: 0 | Level): boolean` (ambient 0 is the page tone), exported by
 * `src/theme/surfaceDomain.ts`.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { Card } from '../components/Card/Card';
import { Accordion } from '../components/Accordion/Accordion';
import * as surfaceDomain from '../theme/surfaceDomain';
import { ambientPaint, containerPaint, levelAtDepth, nextLevel, overlayFooterPaint, overlayPaint, type Painted } from '../theme/surfaceDomain';
import type { Level } from '../theme/contrastDomainName';
import { EDGE_ATTR, dropsEdge, levelCarriers, nestCards, region } from './testUtils/surfaceMode';

afterEach(() => cleanup());

/** Ruling (step 6 questions, 1): the ambient is 0 (page tone, `--ai-color-surface-0`) or a level. */
type Ambient = 0 | Level;
type Separates = (above: Painted, below: Painted, ambient: Ambient) => boolean;
const separates = (surfaceDomain as unknown as { separates?: Separates }).separates;
const needSeparates = (): Separates => {
  if (typeof separates !== 'function') throw new Error('surfaceDomain.separates is not exported');
  return separates;
};

const LEVELS: Level[] = [1, 2, 3];
const AMBIENTS: Ambient[] = [0, 1, 2, 3];
const PAINTED: Painted[] = [
  { kind: 'none' },
  ...LEVELS.flatMap((level) => (['keep', 'drop'] as const).map((edge): Painted => ({ kind: 'level', level, edge }))),
];
/** The definition: the tone a region shows; `none` shows the ambient level. */
const tone = (p: Painted, ambient: Ambient): Ambient => (p.kind === 'none' ? ambient : p.level);
const NONE: Painted = { kind: 'none' };
const level = (n: Level, edge: 'keep' | 'drop' = 'keep'): Painted => ({ kind: 'level', level: n, edge });

describe('T84: separates is "the two regions show the same tone", exhaustively', () => {
  it('equals the reference definition over every pair of Painted and every ambient 0..3 (196 cases)', () => {
    const f = needSeparates();
    let n = 0;
    for (const a of PAINTED) for (const b of PAINTED) for (const amb of AMBIENTS) {
      expect(f(a, b, amb), `${JSON.stringify(a)} ${JSON.stringify(b)} ambient ${amb}`).toBe(tone(a, amb) === tone(b, amb));
      n++;
    }
    expect(n).toBe(196);
  });

  it('is symmetric and reflexive, and the edge field of a Painted never matters', () => {
    const f = needSeparates();
    for (const a of PAINTED) for (const b of PAINTED) for (const amb of AMBIENTS) {
      expect(f(a, b, amb)).toBe(f(b, a, amb));
      expect(f(a, a, amb)).toBe(true);
    }
    for (const l of LEVELS) for (const amb of AMBIENTS) expect(f(level(l, 'keep'), level(l, 'drop'), amb)).toBe(true);
  });

  it('none against none always separates (the Ground rules); none against a level does iff the level is the ambient one', () => {
    const f = needSeparates();
    for (const amb of AMBIENTS) {
      expect(f(NONE, NONE, amb)).toBe(true);
      for (const l of LEVELS) expect(f(NONE, level(l), amb)).toBe(l === amb);
    }
  });

  it('ambient 0 is the page tone: none shows --ai-color-surface-0, so it never matches a level (the depth-0 container keeps no tone line)', () => {
    const f = needSeparates();
    for (const l of LEVELS) {
      expect(f(NONE, level(l), 0), `level ${l}`).toBe(false);
      expect(f(level(l), NONE, 0), `level ${l}`).toBe(false);
    }
    expect(f(NONE, containerPaint('level', 0, false), 0)).toBe(false);
  });
});

describe('T84: every decision site keeps or drops the edge it does today', () => {
  it('Card.Footer: kept exactly where the footer shows the card\'s own tone (the cap), at every depth', () => {
    const f = needSeparates();
    for (let depth = 0; depth <= 5; depth++) {
      const cardLevel = levelAtDepth(depth);
      const { container } = render(region(nestCards(depth, <Card><Card.Content>body</Card.Content><Card.Footer>FOOT</Card.Footer></Card>), 'surface'));
      const footer = levelCarriers(container).find((el) => el.textContent === 'FOOT');
      expect(footer, `depth ${depth}: the footer carries a level`).toBeDefined();
      const footerLevel = Number(footer!.getAttribute('data-ai-domain')!.slice('surface-'.length)) as Level;
      expect(footerLevel, `depth ${depth}`).toBe(nextLevel(cardLevel));
      const draws = f(NONE, level(footerLevel), cardLevel);
      expect(footer!.getAttribute(EDGE_ATTR) === 'drop', `depth ${depth}: drops the edge`).toBe(!draws);
      cleanup();
    }
  });

  it('the overlay footers: a level-3 footer on a level-2 panel never shows the panel\'s tone, so the edge is dropped', () => {
    const f = needSeparates();
    for (let depth = 0; depth <= 6; depth++) {
      const panel = overlayPaint('surface', false);
      const footer = overlayFooterPaint('surface', 2);
      expect(f(panel, footer, 2), `depth ${depth}`).toBe(false);
      expect(surfaceDomain.paintedDropsEdge(footer)).toBe(true);
    }
    expect(overlayFooterPaint('border', 2)).toEqual(NONE);
  });

  it('container edges: today every container drops its edge at every depth; where separates would say "same tone" (depth >= 3) the documented exception table keeps the drop (V8)', () => {
    const f = needSeparates();
    for (let depth = 0; depth <= 8; depth++) {
      const own = containerPaint('level', depth, false);
      expect(surfaceDomain.paintedDropsEdge(own), `depth ${depth}`).toBe(true);
      if (depth >= 1) {
        const above = ambientPaint({ separation: 'surface', depth, bordered: false, keepFirst: false });
        // Same tone above and below exactly where the level has hit the cap: this is the case ruling 3 overrides.
        expect(f(above, own, 1), `depth ${depth}`).toBe(depth >= 3);
      }
    }
  });

  it('V8: rendered, a container at depth 3 and deeper still drops its edge (separates does not change it)', () => {
    for (let depth = 0; depth <= 5; depth++) {
      const { container } = render(region(nestCards(depth, <Card>subject-card</Card>), 'surface'));
      const cards = levelCarriers(container);
      expect(cards.length, `depth ${depth}`).toBe(depth + 1);
      for (const c of cards) expect(dropsEdge(c), `depth ${depth}: ${c.getAttribute('data-ai-domain')}`).toBe(true);
      cleanup();
    }
  });

  it('the Ground rules stay: Card.Header and an Accordion panel paint nothing, so separates holds and their line is kept at every depth', () => {
    const f = needSeparates();
    for (const amb of AMBIENTS) expect(f(NONE, NONE, amb)).toBe(true);
    for (let depth = 0; depth <= 3; depth++) {
      const card = render(region(nestCards(depth, <Card><Card.Header>HEAD</Card.Header><Card.Content>x</Card.Content></Card>), 'surface'));
      const header = Array.from(card.container.querySelectorAll<HTMLElement>('*')).find((el) => el.textContent === 'HEAD' && el.children.length === 0)!;
      expect(header.hasAttribute(EDGE_ATTR), `header depth ${depth}`).toBe(false);
      expect(header.getAttribute('style') ?? '', `header depth ${depth}`).toMatch(/border-bottom/);
      cleanup();
      const acc = render(region(nestCards(depth, <Accordion items={[{ value: 'a', title: 'T', content: 'PANEL' }]} defaultValue="a" />), 'surface'));
      const panel = Array.from(acc.container.querySelectorAll<HTMLElement>('*')).find((el) => el.textContent === 'PANEL' && el.children.length === 0)!;
      const row = panel.closest<HTMLElement>('[style*="border-top"]');
      expect(row, `accordion panel depth ${depth}: keeps its top line`).not.toBeNull();
      expect(row!.hasAttribute(EDGE_ATTR)).toBe(false);
      cleanup();
    }
  });

  it('keepFirst: the first container of a bordered region keeps its edge (kept by keepFirst, an exception, not by tone: separates(none, own, 0) is false)', () => {
    const f = needSeparates();
    const own = containerPaint('level', 0, true);
    expect(own).toEqual({ kind: 'level', level: 1, edge: 'keep' });
    expect(surfaceDomain.paintedDropsEdge(own)).toBe(false);
    expect(f(NONE, own, 0)).toBe(false);
    expect(surfaceDomain.paintedDropsEdge(containerPaint('level', 0, false))).toBe(true);
  });
});
