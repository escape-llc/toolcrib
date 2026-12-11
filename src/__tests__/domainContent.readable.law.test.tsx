/**
 * #1271 (2b, "domains in use"): content that paints its own neutral background stays readable inside each
 * `<s>-bg` domain (`error-bg`, `success-bg`, `warning-bg`, `info-bg`). Contract: "a Card, an input and a
 * neutral Badge inside each `<s>-bg` domain stay readable (not yet measured). If they do not, stop and report."
 *
 * Law (proposed ID T61): for every theme of kit:theme-grid, for each of the four `<s>-bg` domains, the text a
 * Card, an input and a neutral Badge paint clears 4.5:1 on the background that same component paints, with the
 * custom properties resolved as a browser would inside the domain (the domain's own redeclared `--ai-color-text`,
 * `--ai-color-text-muted`, ... win over the root values; every other token keeps its root value), on painted
 * 8-bit channels.
 *
 * Sources outside the code: WCAG 2.2 SC 1.4.3 (4.5:1 for text) and relative luminance, via testUtils/domainCss
 * (kit:domain-css-oracle); the domain rules come from `buildContrastDomainsCSS` evaluated with kit:css-evaluators
 * (the same evaluation `contrastDomains.*.law.test.ts` use); the grid is kit:theme-grid (1776 themes);
 * dd:1 P (a domain rule redeclares its text roles, `color` and the highlight; it never paints a background, and
 * the surface tokens are not redeclared, so a component that paints `--ai-color-surface` inside a domain paints
 * the root surface).
 *
 * Which tokens a Card, an input and a neutral Badge paint is READ FROM THEIR RENDERED INLINE STYLE (a discovery,
 * not an expected value): the component's own background token, and the text color token on the element that holds
 * the text. The expected value is only the 4.5:1 floor. A control (`page` domain, where the same check is the
 * ordinary page) guards the evaluator: it must hold on every theme or the failure is in the evaluator, not the engine.
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Card } from '../components/Card/Card';
import { Input } from '../components/Form/FormComponents';
import { Badge } from '../components/Badge/Badge';
import {
  GRID_SIZE,
  gridThemes,
  viewTheme,
  paintValue,
  prepareVars,
  wcagRatio8,
  report,
  type RGB8,
  type Theme,
} from './testUtils/contrastDomains';

const SLOW = 300_000;
const STATUS_DOMAINS = ['error-bg', 'success-bg', 'warning-bg', 'info-bg'] as const;

interface Painted { name: string; background: string; text: string }

/** Inline `property` (or, for background, `background-color`) value text of an element, from its style attribute. */
function inline(el: Element, prop: 'background' | 'color'): string | undefined {
  const style = el.getAttribute('style') ?? '';
  const names = prop === 'background' ? ['background', 'background-color'] : ['color'];
  for (const n of names) {
    const m = new RegExp(`(?:^|;)\\s*${n}\\s*:\\s*([^;]+)`, 'i').exec(style);
    if (m) return m[1].trim();
  }
  return undefined;
}

/** The nearest inline text color token at or above `el`, up to and including `top`. */
function textToken(el: Element, top: Element): string {
  for (let cur: Element | null = el; cur; cur = cur.parentElement) {
    const v = inline(cur, 'color');
    if (v) return v;
    if (cur === top) break;
  }
  return 'var(--ai-color-text)'; // inherited: the domain's `color` is `--ai-color-text` (dd:1 P)
}

/** Renders a Card, an input and a neutral Badge and reads what each paints. Throws on anything not found. */
function discover(): Painted[] {
  const { container } = render(
    <div>
      <Card><Card.Content>Card body</Card.Content></Card>
      <Input aria-label="Field" />
      <Badge>Neutral</Badge>
    </div>
  );
  const cardRoot = Array.from(container.querySelectorAll('div')).find((d) => inline(d, 'background')?.includes('--ai-color-surface'));
  const input = screen.getByRole('textbox');
  const badge = screen.getByText('Neutral');
  const painted: Painted[] = [];
  const add = (name: string, bgEl: Element | undefined, textEl: Element | undefined) => {
    const background = bgEl ? inline(bgEl, 'background') : undefined;
    if (!bgEl || !textEl || !background) throw new Error(`${name}: could not find the element that paints its background (${String(background)})`);
    painted.push({ name, background, text: textToken(textEl, bgEl.contains(textEl) ? bgEl : textEl) });
  };
  add('Card', cardRoot, screen.getByText('Card body'));
  add('input', input, input);
  add('neutral Badge', badge, badge);
  return painted;
}

const VAR_RE = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/;

/** Paints a token reference the way a browser would inside a domain: the domain's declaration, else the root's, else the fallback. */
function paintRef(ref: string, vars: Record<string, string>): RGB8 {
  const m = VAR_RE.exec(ref.trim());
  if (!m) return paintValue(ref, vars, true);
  const value = vars[m[1]];
  if (value !== undefined) return paintValue(value, vars, true);
  if (m[2] === undefined) throw new Error(`${m[1]} is not defined and has no fallback`);
  return paintValue(m[2], vars, true);
}

function measure(theme: Theme, domain: string, painted: Painted[]): Array<{ what: string; ratio: number }> {
  const d = viewTheme(theme).domains.get(domain)!;
  const rootVars = prepareVars(theme.root);
  const declared = prepareVars(Object.fromEntries(d.decls.filter((x) => x.name.startsWith('--')).map((x) => [x.name, x.value])));
  const vars = { ...rootVars, ...declared };
  return painted.map((p) => ({ what: `${p.name} (${p.text} on ${p.background})`, ratio: wcagRatio8(paintRef(p.text, vars), paintRef(p.background, vars)) }));
}

describe('what a Card, an input and a neutral Badge paint (discovery)', () => {
  it('finds a background token and a text token for each of the three', () => {
    const painted = discover();
    expect(painted.map((p) => p.name)).toEqual(['Card', 'input', 'neutral Badge']);
    for (const p of painted) {
      expect(p.background).toMatch(/var\(/);
      expect(p.text).toMatch(/var\(/);
    }
  });
});

describe('control: in the page domain the same components clear 4.5:1 (guards the evaluator)', () => {
  it('whole grid', () => {
    const painted = discover();
    const failures: string[] = [];
    let checks = 0;
    for (const theme of gridThemes()) {
      for (const r of measure(theme, 'page', painted)) {
        checks++;
        if (r.ratio < 4.5) failures.push(`${theme.id} [page] ${r.what}: ${r.ratio.toFixed(3)}:1`);
      }
    }
    expect(checks).toBe(GRID_SIZE * 3);
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);
});

describe('T61 (proposed): a Card, an input and a neutral Badge stay readable inside each <s>-bg domain, as painted', () => {
  it.each(STATUS_DOMAINS)('%s, whole grid', (domain) => {
    const painted = discover();
    const failures: string[] = [];
    let checks = 0;
    for (const theme of gridThemes()) {
      for (const r of measure(theme, domain, painted)) {
        checks++;
        if (r.ratio < 4.5) failures.push(`${theme.id} [${domain}] ${r.what}: ${r.ratio.toFixed(3)}:1`);
      }
    }
    expect(checks).toBe(GRID_SIZE * 3); // not vacuous
    expect(failures, report(failures)).toEqual([]);
  }, SLOW);
});
