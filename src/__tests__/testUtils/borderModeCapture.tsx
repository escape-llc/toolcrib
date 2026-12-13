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
