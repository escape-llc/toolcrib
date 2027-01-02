/**
 * #1308 step 6, T85 (agreement of the gate and the React tree), T86 (never-absorb set), and misreadings V1 to V5.
 *
 * Contract (comment 7749780709, items 2, 4, 7, 8 and R-1 to R-4): the first-paint gate is
 * `part-marker > [data-ai-domain^="surface-"]`. A part with a direct nested container (or a row marked `absorb`)
 * is gated: its inline padding goes to 0, ordinary children get `margin-inline: var(--ai-surface-inset)` and
 * `max-width: calc(100% - 2 * var(--ai-surface-inset))`, container children margin 0; a part whose LAST child is
 * such a container also zeroes its bottom padding; every absorbed container (a direct child, or the child of a
 * marked row that is itself a direct child) has all four corners 0. Never absorbing: a container that is wrapped,
 * a `paddingMode` part, a part in border mode (a region inside a bordered parent sits in one), an unmarked row.
 *
 * The structural claim is computed from the React tree that is rendered (a model written here from the contract:
 * which nodes are parts, which are direct children, which are marked rows); the CSS match is what the toolkit's own
 * first-paint sheet makes of the rendered DOM (jsdom's selector engine evaluates `:has(> ...)`; the browsers decide
 * the same in `e2e/inset-geometry.spec.ts`). Own values (a part's padding, a Card's radii) come from the fixture
 * of 40235f6 and from a lone Card.
 *
 * Misreadings: V1 (gate keyed on mode only), V2 (a descendant selector), V3 (last-child rule keyed on any container
 * child), V4 (row marker by auto-detection), V5 (corners squared in border mode); each has a named example.
 */
import { Fragment, type ReactElement, type ReactNode } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import * as fc from 'fast-check';
import { Card } from '../components/Card/Card';
import { AppShell } from '../components/AppShell/AppShell';
import { Alert } from '../components/Alert/Alert';
import { VStack, HStack } from '../components/Layout/Stack';
import { Grid } from '../components/Layout/Grid';
import { SurfaceProvider } from '../theme/SurfaceContext';
import { declarations, resolveTokens, rootVariables, type VarMap } from './testUtils/insetBaseline';
import { CARD_PART_PADDING, INSET_VAR, PART_ATTR, ROW_ATTR, SIDEBAR_PART_PADDING, gatedRecord, insetRules, matchedDeclarations } from './testUtils/insetApi';
import type { CssRule } from './testUtils/documentStyles';

afterEach(() => cleanup());

const ROOT: VarMap = rootVariables();
const cfg = { seed: 20261215, numRuns: 120 } as const;

// ---- the trees ------------------------------------------------------------------------------------------------------

type Node =
  | { k: 'div' | 'alert' }
  | { k: 'wrap' | 'vstack' | 'region'; kids: Node[] }
  | { k: 'card'; pm: boolean; kids: Node[] }
  | { k: 'row'; tag: 'grid' | 'hstack'; absorb: boolean; kids: Node[] };
interface Root { part: 'card' | 'sidebar'; pm: boolean; kids: Node[] }

const arbNode: fc.Arbitrary<Node> = fc.letrec<{ node: Node; kids: Node[] }>((tie) => ({
  kids: fc.array(tie('node'), { maxLength: 3 }),
  node: fc.oneof(
    { maxDepth: 3, depthSize: 'small' },
    fc.constantFrom<Node>({ k: 'div' }, { k: 'alert' }),
    fc.record({ k: fc.constantFrom('wrap' as const, 'vstack' as const, 'region' as const), kids: tie('kids') }),
    fc.record({ k: fc.constant('card' as const), pm: fc.boolean(), kids: tie('kids') }),
    fc.record({ k: fc.constant('row' as const), tag: fc.constantFrom('grid' as const, 'hstack' as const), absorb: fc.boolean(), kids: tie('kids') }),
  ),
})).node;
const arbRoot: fc.Arbitrary<Root> = fc.record({ part: fc.constantFrom('card' as const, 'sidebar' as const), pm: fc.boolean(), kids: fc.array(arbNode, { maxLength: 4 }) });

const absorbProp = (on: boolean) => (on ? ({ absorb: true } as object) : {});
const pmProp = (on: boolean) => (on ? { paddingMode: 'md' as const } : {});

/** Rendering: every element gets `data-n` so the model can find it. A region renders no element. */
function build(n: Node, id: string): ReactNode {
  const kids = (list: Node[]) => list.map((c, i) => <Fragment key={i}>{build(c, `${id}.${i}`)}</Fragment>);
  switch (n.k) {
    case 'div': return <div data-n={id}>d</div>;
    case 'alert': return <Alert subtheme="info" data-n={id}>a</Alert>;
    case 'wrap': return <div data-n={id}>{kids(n.kids)}</div>;
    case 'vstack': return <VStack data-n={id}>{kids(n.kids)}</VStack>;
    case 'region': return <SurfaceProvider separation="surface">{kids(n.kids)}</SurfaceProvider>;
    case 'card': return <Card data-n={id}><Card.Content data-n={`${id}#c`} {...pmProp(n.pm)}>{kids(n.kids)}</Card.Content></Card>;
    case 'row': {
      const Row = n.tag === 'grid' ? Grid : HStack;
      return <Row data-n={id} {...absorbProp(n.absorb)}>{kids(n.kids)}</Row>;
    }
  }
}

function buildRoot(root: Root): ReactElement {
  const kids = root.kids.map((c, i) => <Fragment key={i}>{build(c, `root.${i}`)}</Fragment>);
  return root.part === 'card' ? (
    <Card data-n="root"><Card.Content data-n="root#c" {...pmProp(root.pm)}>{kids}</Card.Content></Card>
  ) : (
    <AppShell layout="sidebar-left">
      <AppShell.Header>h</AppShell.Header>
      <AppShell.Sidebar data-n="root#c" {...pmProp(root.pm)}>{kids}</AppShell.Sidebar>
      <AppShell.Main>m</AppShell.Main>
    </AppShell>
  );
}

// ---- the model: the structural claim read off the React tree ---------------------------------------------------------

interface Kid { node: Node; id: string }
/** The elements that are direct DOM children of the parent of `list`: a region is transparent. */
function flat(list: Node[], id: string): Kid[] {
  return list.flatMap((node, i): Kid[] => (node.k === 'region' ? flat(node.kids, `${id}.${i}`) : [{ node, id: `${id}.${i}` }]));
}
const isCard = (n: Node): n is Extract<Node, { k: 'card' }> => n.k === 'card';
const isMarkedRow = (n: Node) => n.k === 'row' && n.absorb;
const absorbing = (n: Node) => isCard(n) || isMarkedRow(n);

interface PartClaim {
  id: string;
  own: string[];
  pm: boolean;
  kids: Kid[];
  gated: boolean;
  lastAbsorbed: boolean;
}

/** Every part in the tree and what the contract says of it; and the ids of absorbed containers. */
function claims(root: Root): { parts: PartClaim[]; absorbedCards: Set<string>; cards: string[]; rows: Array<{ id: string; absorb: boolean }> } {
  const parts: PartClaim[] = [];
  const absorbedCards = new Set<string>();
  const cards: string[] = [];
  const rows: Array<{ id: string; absorb: boolean }> = [];
  const part = (id: string, own: string[], pm: boolean, list: Node[], listId: string) => {
    const kids = flat(list, listId);
    const gated = !pm && kids.some((k) => absorbing(k.node));
    const lastAbsorbed = gated && kids.length > 0 && absorbing(kids[kids.length - 1].node);
    parts.push({ id, own, pm, kids, gated, lastAbsorbed });
    if (gated) {
      for (const k of kids) {
        if (isCard(k.node)) absorbedCards.add(k.id);
        if (isMarkedRow(k.node)) for (const c of flat((k.node as Extract<Node, { k: 'row' }>).kids, k.id)) if (isCard(c.node)) absorbedCards.add(c.id);
      }
    }
    for (const k of kids) walk(k);
  };
  const walk = (k: Kid) => {
    const n = k.node;
    if (n.k === 'card') {
      cards.push(k.id);
      part(`${k.id}#c`, CARD_PART_PADDING, n.pm, n.kids, k.id);
    } else if (n.k === 'wrap' || n.k === 'vstack') for (const c of flat(n.kids, k.id)) walk(c);
    else if (n.k === 'row') {
      rows.push({ id: k.id, absorb: n.absorb });
      for (const c of flat(n.kids, k.id)) walk(c);
    }
  };
  part('root#c', root.part === 'card' ? CARD_PART_PADDING : SIDEBAR_PART_PADDING, root.pm, root.kids, 'root');
  if (root.part === 'card') cards.push('root');
  return { parts, absorbedCards, cards, rows };
}

// ---- the CSS side -----------------------------------------------------------------------------------------------------

let OWN_CORNERS: string[] = [];
const rulesNow = (): CssRule[] => insetRules();

const find = (container: Element, id: string): Element => {
  const el = container.querySelector(`[data-n="${id}"]`);
  if (!el) throw new Error(`no element for ${id}`);
  return el;
};

/** Failures (as text) of one rendered tree against the claims: empty means the CSS and the React tree agree. */
function verify(root: Root, mode: 'surface' | 'border'): string[] {
  const rules = rulesNow();
  const fails: string[] = [];
  const { container } = render(<SurfaceProvider separation={mode}>{buildRoot(root)}</SurfaceProvider>);
  const { parts, absorbedCards, cards, rows } = claims(root);
  if (rules.length === 0) fails.push('the first-paint sheet has no inset rule');
  const rec = (el: Element) => gatedRecord(el, ROOT, rules);

  for (const el of Array.from(container.querySelectorAll('[data-n]'))) {
    if (mode === 'border' && matchedDeclarations(el, rules).length > 0) fails.push(`border mode: a gate rule matches ${el.getAttribute('data-n')}`);
  }
  if (mode === 'border') {
    if (container.querySelector(`[${PART_ATTR}], [${ROW_ATTR}]`) && !rows.some((r) => r.absorb)) fails.push('border mode: a part marker is present');
    for (const id of cards) if (rec(find(container, id)).corners.join() !== OWN_CORNERS.join()) fails.push(`border mode: ${id} has squared corners (V5)`);
    for (const p of parts) {
      const r = rec(find(container, p.id));
      // A paddingMode part pads from its own mode, not the theme variables: the law is that the sheet leaves it alone.
      const want = p.pm ? gatedRecord(find(container, p.id), ROOT, []).padding : p.own;
      if (r.padding[1] !== want[1] || r.padding[2] !== want[2]) fails.push(`border mode: padding of ${p.id} is ${r.padding.join(' ')}`);
    }
    return fails;
  }

  for (const p of parts) {
    const el = find(container, p.id);
    if (el.hasAttribute(PART_ATTR) === p.pm) fails.push(`${p.id}: marker ${el.hasAttribute(PART_ATTR) ? 'present' : 'absent'} but paddingMode is ${p.pm}`);
    const r = rec(el);
    const want = [p.own[0], p.gated ? '0' : p.own[1], p.gated && p.lastAbsorbed ? '0' : p.own[2], p.gated ? '0' : p.own[3]];
    if (!p.pm && r.padding.join() !== want.join()) fails.push(`${p.id}: padding ${r.padding.join(' ')}, want ${want.join(' ')} (gated ${p.gated}, last ${p.lastAbsorbed})`);
    if (p.pm && r.padding.join() !== gatedRecord(el, ROOT, []).padding.join()) fails.push(`${p.id}: a paddingMode part was changed by the sheet`);
    for (const k of p.kids) {
      if (k.node.k === 'alert') continue;
      const kr = rec(find(container, k.id));
      const absorbed = p.gated && absorbing(k.node);
      const wantMargin = p.gated && !absorbed ? p.own[1] : '0';
      if (kr.margin[1] !== wantMargin || kr.margin[3] !== wantMargin) fails.push(`${k.id}: margin-inline ${kr.margin[3]} ${kr.margin[1]}, want ${wantMargin}`);
      // Behaviour only (ruling 6): the exact formula is measured in the browser (e2e); here a max-width exists exactly where the margins do.
      if ((kr.maxWidth !== '') !== (p.gated && !absorbed)) fails.push(`${k.id}: max-width "${kr.maxWidth}", want ${p.gated && !absorbed ? 'some' : 'none'}`);
    }
  }
  for (const id of cards) {
    const want = absorbedCards.has(id) ? ['0', '0', '0', '0'] : OWN_CORNERS;
    const got = rec(find(container, id)).corners;
    if (got.join() !== want.join()) fails.push(`${id}: corners ${got.join(' ')}, want ${want.join(' ')}`);
  }
  for (const r of rows) {
    const el = find(container, r.id);
    if (el.hasAttribute(ROW_ATTR) !== r.absorb) fails.push(`${r.id}: row marker ${el.hasAttribute(ROW_ATTR)}, absorb ${r.absorb} (V4)`);
    const gap = declarations(el.getAttribute('style') ?? '').find(([n]) => n === 'gap');
    if (r.absorb && (!gap || resolveTokens(gap[1], ROOT)[0] !== '0')) fails.push(`${r.id}: a marked row has gap ${gap?.[1]}`);
    if (!r.absorb && gap && resolveTokens(gap[1], ROOT)[0] === '0') fails.push(`${r.id}: an unmarked row has gap 0`);
  }
  return fails;
}

// A lone Card's radii, with the sheet applied: what an unabsorbed Card has.
const ownCorners = (): string[] => {
  const { container } = render(<SurfaceProvider separation="surface"><Card data-n="lone"><Card.Content>x</Card.Content></Card></SurfaceProvider>);
  const corners = gatedRecord(find(container, 'lone'), ROOT, rulesNow()).corners;
  cleanup();
  return corners;
};

describe('T85: the CSS match equals the claim of the React tree', () => {
  it('a lone Card has four equal non-zero radii (the oracle for "not absorbed")', () => {
    OWN_CORNERS = ownCorners();
    expect(OWN_CORNERS.every((c) => c !== '' && c !== '0' && c === OWN_CORNERS[0])).toBe(true);
  });

  it('property: any tree, in the Card part and in the sidebar, surface mode (gate, last child, margins, max-width, corners, row marker)', async () => {
    OWN_CORNERS = ownCorners();
    await fc.assert(
      fc.property(arbRoot, (root) => {
        const fails = verify(root, 'surface');
        cleanup();
        expect(fails, JSON.stringify(root)).toEqual([]);
      }),
      cfg,
    );
  });

  it('property: the same trees in border mode have no gate effect at all (V5)', async () => {
    OWN_CORNERS = ownCorners();
    await fc.assert(
      fc.property(arbRoot, (root) => {
        // A `region` re-enters surface mode inside a bordered parent, where parts are gated legitimately (a named example covers it).
        fc.pre(!JSON.stringify(root).includes('"region"'));
        const fails = verify(root, 'border');
        cleanup();
        expect(fails, JSON.stringify(root)).toEqual([]);
      }),
      cfg,
    );
  });
});

const D: Node = { k: 'div' };
const CARD: Node = { k: 'card', pm: false, kids: [D] };
const named = (name: string, root: Root, mode: 'surface' | 'border' = 'surface') =>
  it(name, () => {
    OWN_CORNERS = ownCorners();
    const fails = verify(root, mode);
    cleanup();
    expect(fails).toEqual([]);
  });

describe('T85: the cases of the contract, one by one, in both parts', () => {
  for (const part of ['card', 'sidebar'] as const) {
    named(`${part}: a direct container (first child, then text after it): padding kept at the bottom, inline 0, corners 0`, { part, pm: false, kids: [CARD, D] });
    named(`${part}: a direct container as the last child: the bottom padding is 0 too`, { part, pm: false, kids: [D, CARD] });
    named(`${part}: two containers stacked: both absorbed, the last reaches the bottom`, { part, pm: false, kids: [CARD, CARD] });
    named(`${part}: a marked Grid row of containers, last: absorbed through the row, corners 0, gap 0`, { part, pm: false, kids: [D, { k: 'row', tag: 'grid', absorb: true, kids: [CARD, CARD] }] });
    named(`${part}: a marked HStack row of containers`, { part, pm: false, kids: [{ k: 'row', tag: 'hstack', absorb: true, kids: [CARD, CARD] }, D] });
    named(`${part}: a SurfaceProvider region inside a surface part is absorbed like any container (recorded)`, { part, pm: false, kids: [{ k: 'region', kids: [CARD] }] });
    named(`${part}: no container at all: not gated`, { part, pm: false, kids: [D, { k: 'vstack', kids: [D] }] });
  }
});

describe('misreadings of #1299', () => {
  named('V1: a surface part with no direct container is not gated (a gate keyed on mode only fails)', { part: 'card', pm: false, kids: [D, { k: 'vstack', kids: [D, D] }] });
  named('V2: a wrapped container is not absorbed and does not gate its part (a descendant selector fails), in a div and in a VStack', { part: 'card', pm: false, kids: [{ k: 'wrap', kids: [CARD] }, { k: 'vstack', kids: [CARD] }] });
  named('V2: the same in the sidebar', { part: 'sidebar', pm: false, kids: [{ k: 'wrap', kids: [CARD] }] });
  named('V3: a container first or in the middle does not zero the bottom padding (a last-child rule keyed on any container child fails)', { part: 'card', pm: false, kids: [CARD, D, CARD, D] });
  named('V4: a Grid and an HStack of Cards without the marker are ordinary children: not absorbed, gap kept (auto-detection fails)', {
    part: 'card', pm: false, kids: [{ k: 'row', tag: 'grid', absorb: false, kids: [CARD, CARD] }, { k: 'row', tag: 'hstack', absorb: false, kids: [CARD] }],
  });
  named('V4: a marked row whose containers sit in a wrapper loses the corner rule (R-4)', {
    part: 'card', pm: false, kids: [{ k: 'row', tag: 'grid', absorb: true, kids: [{ k: 'wrap', kids: [CARD] }] }],
  });
  named('V5: in border mode a direct container keeps its corners and the part its padding', { part: 'card', pm: false, kids: [CARD, D] }, 'border');
  named('V5: in border mode, in the sidebar', { part: 'sidebar', pm: false, kids: [CARD] }, 'border');
});

describe('T86: the never-absorb set', () => {
  named('a paddingMode Card.Content never absorbs and has no marker, whatever it holds', { part: 'card', pm: true, kids: [CARD, D] });
  named('a paddingMode sidebar never absorbs and has no marker', { part: 'sidebar', pm: true, kids: [CARD] });
  named('a paddingMode part inside a gated tree is left alone', { part: 'card', pm: false, kids: [{ k: 'card', pm: true, kids: [CARD] }] });

  it('a region inside a bordered parent: the bordered part has no marker, nothing is gated, the inner Card keeps its corners', () => {
    OWN_CORNERS = ownCorners();
    const rules = rulesNow();
    expect(rules.length, 'the sheet has inset rules').toBeGreaterThan(0);
    const { container } = render(
      <SurfaceProvider separation="border">
        <Card data-n="outer">
          <Card.Content data-n="outer#c">
            <SurfaceProvider separation="surface"><Card data-n="inner"><Card.Content>x</Card.Content></Card></SurfaceProvider>
          </Card.Content>
        </Card>
      </SurfaceProvider>,
    );
    expect(find(container, 'outer#c').hasAttribute(PART_ATTR)).toBe(false);
    expect(gatedRecord(find(container, 'outer#c'), ROOT, rules).padding).toEqual(CARD_PART_PADDING);
    expect(matchedDeclarations(find(container, 'inner'), rules)).toEqual([]);
    expect(gatedRecord(find(container, 'inner'), ROOT, rules).corners).toEqual(OWN_CORNERS);
  });

  it('the inset a part publishes is its own: a nested part\'s --ai-surface-inset is set on it, never read from an ancestor', () => {
    const { container } = render(<SurfaceProvider separation="surface">{buildRoot({ part: 'sidebar', pm: false, kids: [{ k: 'card', pm: false, kids: [CARD] }] })}</SurfaceProvider>);
    const sidebar = find(container, 'root#c');
    const inner = find(container, 'root.0#c');
    expect(sidebar.getAttribute('style')).toContain(INSET_VAR);
    expect(inner.getAttribute('style')).toContain(INSET_VAR);
    expect(resolveTokens(sidebar.getAttribute('style')!.match(/--ai-surface-inset:\s*([^;]+)/)![1], ROOT)).toEqual([SIDEBAR_PART_PADDING[1]]);
    expect(resolveTokens(inner.getAttribute('style')!.match(/--ai-surface-inset:\s*([^;]+)/)![1], ROOT)).toEqual([CARD_PART_PADDING[1]]);
  });
});
