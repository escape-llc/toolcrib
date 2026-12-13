// Issue #1289 (2c): helpers for the surface-mode laws that need the new API (`SurfaceProvider`). They read only
// rendered DOM (inline style text and attributes), never a component's source.
//
// What "paints a level" means here: the element's inline `background` is `var(--ai-color-surface-N` (the same
// test `domainAttribution.ts` uses for T60), and the element carries `data-ai-domain="surface-N"`. What
// "drops its edge" means (amendment 1): the element carries `data-ai-edge="drop"` and its inline style writes
// a width as `var(--ai-edge-width, <border-mode value>)`.
import type { ReactElement, ReactNode } from 'react';
import { SurfaceProvider } from '../../theme/SurfaceContext';
import { Card } from '../../components/Card/Card';
import { DOMAIN_ATTR, paintsToken } from './domainAttribution';

export const EDGE_ATTR = 'data-ai-edge';

/** The level (1 to 3) the contract gives a container at nesting `depth` (law N1). */
export const levelAt = (depth: number): number => Math.min(depth + 1, 3);

export const region = (ui: ReactNode, separation: 'surface' | 'border' = 'surface'): ReactElement => (
  <SurfaceProvider separation={separation}>{ui}</SurfaceProvider>
);

/** `d` Cards around `ui`. */
export function nestCards(d: number, ui: ReactNode): ReactElement {
  let tree: ReactNode = ui;
  for (let i = 0; i < d; i++) tree = <Card>{tree}</Card>;
  return <>{tree}</>;
}

/** A marker wrapper so a test finds "the component under test" inside a stack of other containers. */
export const subject = (ui: ReactNode): ReactElement => <div data-ai-testid="subject">{ui}</div>;
export const subjectRoot = (container: Element): HTMLElement => {
  const el = container.querySelector<HTMLElement>('[data-ai-testid="subject"]');
  if (!el) throw new Error('no [data-ai-testid="subject"] in the render container');
  return el;
};

export const domainOf = (el: Element): string | null => el.getAttribute(DOMAIN_ATTR);
export const levelToken = (n: number) => `--ai-color-surface-${n}`;

/** True when the element carries the level domain and paints the level's background. */
export const hasLevel = (el: Element, n: number): boolean => domainOf(el) === `surface-${n}` && paintsToken(el, levelToken(n));

/** True when the element's edge is dropped by surface mode. */
export const dropsEdge = (el: Element): boolean => el.getAttribute(EDGE_ATTR) === 'drop' && /var\(\s*--ai-edge-width\s*,/.test(el.getAttribute('style') ?? '');

/** True when the element still draws a theme border (a `border*` declaration naming a border color) and does not drop it. */
export const keepsBorder = (el: Element): boolean => {
  const style = el.getAttribute('style') ?? '';
  return !el.hasAttribute(EDGE_ATTR) && /border[\w-]*:[^;]*var\(\s*--ai-(?:color|input)[\w-]*border/.test(style);
};

/** Every element at or under `root` carrying a `surface-N` domain, in document order. */
export function levelCarriers(root: Element): HTMLElement[] {
  const all = [root, ...Array.from(root.querySelectorAll('*'))];
  // A portal boundary stamps the region; the element that paints it carries its own domain, and that one counts.
  return all.filter((el) => /^surface-[0-3]$/.test(el.getAttribute(DOMAIN_ATTR) ?? '') && !el.hasAttribute('data-ai-portal-boundary')) as HTMLElement[];
}

/** The level carriers under `root`, which must be exactly `n` (a named failure instead of a later `undefined`). */
export function expectCarriers(root: Element, n: number): HTMLElement[] {
  const found = levelCarriers(root);
  if (found.length !== n) throw new Error(`expected ${n} element(s) carrying a surface-N domain, found ${found.length}: ${describeLevels(found) || '(none)'}`);
  return found;
}

/** First difference between the expected and the actual levels, as a readable line, or null. */
export function describeLevels(carriers: Element[]): string {
  return carriers.map((c) => `${c.tagName.toLowerCase()}[${domainOf(c)}${dropsEdge(c) ? ',drop' : ''}]`).join(' > ');
}
