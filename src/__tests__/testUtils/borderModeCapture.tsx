// Issue #1289, law N4 (border mode is byte-identical): the capture the baseline fixture and the law test share.
// It renders the shipped containers, overlays and controls with their default props plus each border-affecting
// prop, in border mode (no surface provider, which is what every consumer has today), and records, per rendered
// element, the declarations that 2c could touch (border, background, color, shadow, outline) and the two
// attributes `data-ai-domain` and `data-ai-edge`. It imports no new API, so it runs on 4c8120d.
import type { ReactElement } from 'react';
import { render, cleanup } from '@testing-library/react';
import { Card } from '../../components/Card/Card';
import { setTo } from '../../theme/patchAlgebra';
import { Block } from '../../components/Layout/Block';
import { Separator } from '../../components/Separator/Separator';
import { CONTAINERS, CONTROLS, OVERLAYS, identity } from './surfaceCases';
import { readThroughVariables, splitTopLevel } from './ruleReads';

const RELEVANT = /^(border|background|color|box-shadow|outline|--ai-[\w-]*border)/;

/** One line per element: tag, role, the relevant declarations, and the two domain/edge attributes. */
export function styleSnapshot(root: ParentNode): string[] {
  const out: string[] = [];
  for (const el of Array.from(root.querySelectorAll('*'))) {
    const style = el.getAttribute('style') ?? '';
    const decls = style
      .split(/;\s*(?![^()]*\))/)
      .map((d) => d.trim())
      .filter((d) => d && RELEVANT.test(d));
    const domain = el.getAttribute('data-ai-domain');
    const edge = el.getAttribute('data-ai-edge');
    if (decls.length === 0 && domain === null && edge === null) continue;
    out.push(`${el.tagName.toLowerCase()}|${el.getAttribute('role') ?? ''}|${decls.join('; ')}|domain=${domain ?? ''}|edge=${edge ?? ''}`);
  }
  return out;
}

// ---- #1308 step 2c (contract finding F5, amendment A1 "Audit V1"): the comparison normaliser --------------------
//
// Applied to the frozen fixture and to the current capture alike, at comparison time. T65's meaning (border-mode
// paint unchanged) stays; only the change of mechanism is read through:
//  - `var(--ai-paint-*, X)` and `var(--ai-corner-*, X)` are read as `X`;
//  - `border-radius` and jsdom's two-corner names are compared as longhands (CSS Backgrounds 3);
//  - what `all: unset` expands to is dropped (every declaration whose value is `unset`), and, on the elements that
//    carried it in the fixture, the explicit reset values that replace it (`none`, `transparent`, `0px`, ...);
//  - `outline: none` (serialised `medium`) is dropped: ringed elements no longer declare it.
// Computed values these no longer see were compared once, in a browser, when step 2c landed (issue #1308).

const RADIUS_LONGHANDS = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'];
// The two-corner names jsdom serialises when the two longhands are both set, and the longhands each one's values
// belong to, in the order jsdom writes them (the bottom pair is written left first). One value means both.
const TWO_CORNERS: Record<string, [string, string]> = {
  'border-top-radius': [RADIUS_LONGHANDS[0], RADIUS_LONGHANDS[1]],
  'border-right-radius': [RADIUS_LONGHANDS[1], RADIUS_LONGHANDS[2]],
  'border-bottom-radius': [RADIUS_LONGHANDS[3], RADIUS_LONGHANDS[2]],
  'border-left-radius': [RADIUS_LONGHANDS[0], RADIUS_LONGHANDS[3]],
};
const RESET_VALUE = /^(unset|initial|revert|inherit|none|transparent|medium|currentcolor|0|0px)$/i;
const isReset = (value: string) => value.split(/\s+/).every((t) => RESET_VALUE.test(t));

const splitLine = (line: string) => {
  const [tag, role, decls, domain, edge] = line.split('|');
  return { key: `${tag}|${role}`, tag, role, decls: decls.split(/;\s*(?![^()]*\))/).filter(Boolean), domain, edge };
};

/** The `tag|role` of the elements of a case that carried `all: unset` in the fixture. */
export function resetElements(fixtureLines: string[]): Set<string> {
  return new Set(
    fixtureLines
      .filter((l) => l !== '--portals--')
      .map(splitLine)
      .filter((l) => l.decls.some((d) => /^color(-scheme|-interpolation)?: unset$/.test(d)))
      .map((l) => l.key)
  );
}

export function normaliseLines(lines: string[], reset: Set<string>): string[] {
  const out: string[] = [];
  for (const line of lines) {
    if (line === '--portals--') {
      out.push(line);
      continue;
    }
    const { key, tag, role, decls, domain, edge } = splitLine(line);
    const map = new Map<string, string>();
    for (const d of decls) {
      const colon = d.indexOf(':');
      const name = d.slice(0, colon).trim();
      const value = readThroughVariables(d.slice(colon + 1).trim());
      if (name === 'border-radius') {
        const [a, b = a, c = a, e = b] = splitTopLevel(value);
        [a, b, c, e].forEach((v, i) => map.set(RADIUS_LONGHANDS[i], v));
      } else if (TWO_CORNERS[name]) {
        const [a, b = a] = splitTopLevel(value);
        [a, b].forEach((v, i) => map.set(TWO_CORNERS[name][i], v));
      } else map.set(name, value);
    }
    const kept = [...map]
      .filter(([, value]) => value !== 'unset')
      .filter(([name, value]) => !(name.startsWith('outline') && isReset(value)))
      .filter(([, value]) => !(reset.has(key) && isReset(value)))
      .map(([name, value]) => `${name}: ${value}`)
      .sort();
    if (kept.length === 0 && domain === 'domain=' && edge === 'edge=') continue;
    out.push(`${tag}|${role}|${kept.join('; ')}|${domain}|${edge}`);
  }
  return out;
}

/** The container's own tree followed by everything portaled into `document.body` outside it. */
function snapshotWithPortals(container: HTMLElement): string[] {
  const portals = Array.from(document.body.children).filter((c) => c !== container && !container.contains(c));
  const fragment = document.createElement('div');
  for (const p of portals) fragment.appendChild(p.cloneNode(true));
  return [...styleSnapshot(container), '--portals--', ...styleSnapshot(fragment)];
}

const PLAIN: Array<[string, () => ReactElement]> = [
  ...(['surface', 'container', 'primary', 'transparent'] as const).flatMap((background): Array<[string, () => ReactElement]> => [
    [`Block ${background}`, () => <Block background={background}>x</Block>],
    [`Block ${background} border`, () => <Block background={background} border>x</Block>],
    [`Block ${background} subtheme soft`, () => <Block background={background} subtheme="error">x</Block>],
    [`Block ${background} subtheme edge`, () => <Block background={background} subtheme="info" border edge>x</Block>],
  ]),
  // The old `flush | bordered | subtle-bg` header and its width: the same twelve combinations, now `paint` x `edge`
  // (flush = none/no line, bordered = none/solid, subtle-bg = tone/solid; a zero width is the no-line edge).
  ...(['flush', 'bordered', 'subtle-bg'] as const).flatMap((headerStyle) =>
    (['none', 'hairline', 'md'] as const).map((headerBorderWidth): [string, () => ReactElement] => [
      `Card header ${headerStyle} ${headerBorderWidth}`,
      () => (
        <Card
          overrides={{
            headerPaint: setTo({ paint: headerStyle === 'subtle-bg' ? 'tone' : 'none' }),
            headerEdge: setTo(headerStyle === 'flush' || headerBorderWidth === 'none' ? { line: 'none' } : { line: 'solid', width: headerBorderWidth }),
          }}
        >
          <Card.Header>H</Card.Header><Card.Content>B</Card.Content><Card.Footer>F</Card.Footer>
        </Card>
      ),
    ])
  ),
  ['Card subtheme', () => <Card overrides={{ subtheme: 'success' }}><Card.Header>H</Card.Header><Card.Content>B</Card.Content></Card>],
  ['Separator', () => <Separator />],
];

/** Captures every case. Keys are stable names; values are the snapshot lines. Awaits each overlay's open. */
export async function captureBorderMode(): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const c of CONTAINERS) {
    const { container } = render(c.ui());
    out[`container:${c.name}`] = styleSnapshot(container);
    cleanup();
  }
  for (const [name, ui] of PLAIN) {
    const { container } = render(ui());
    out[`plain:${name}`] = styleSnapshot(container);
    cleanup();
  }
  for (const c of CONTROLS) {
    const { container } = render(c.ui());
    out[`control:${c.name}`] = styleSnapshot(container);
    cleanup();
  }
  for (const o of OVERLAYS) {
    const container = await o.open(identity);
    out[`overlay:${o.name}`] = snapshotWithPortals(container);
    cleanup();
  }
  return out;
}
