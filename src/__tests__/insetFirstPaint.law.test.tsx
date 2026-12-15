/**
 * #1308 step 6, T87 (the gate is in server HTML, carries the nonce, is unlayered), the `@property` registration of
 * the gate's variables (contract item 3), and the shape of the gate rules (items 2 and 4; V2, V3, V6).
 *
 * Contract: the gate is a rule of the first-paint sheet (a module `insetFirstPaint.ts` whose constant is joined into
 * `TOOLCRIB_FIRST_PAINT_CSS`), unlayered, in server HTML, nonce carried, no `!important`. The three variables the
 * rules set and the inline style reads (`--ai-surface-pad-inline`, `--ai-surface-pad-end`, `--ai-surface-gain`) are
 * registered `@property` with `inherits: false` and no `initial-value`, in `RULE_VARIABLES_CSS`.
 *
 * Sources: contract (comment 7749780709, items 2 and 3, R-1 to R-5); CSS Properties and Values API (registration);
 * CSP Level 3 (nonce); CSS Cascade 4 (layers: an unlayered rule beats a layered one, an inline style beats both);
 * spike 3 (comment 7749763666) for the rule shapes it measured. The computed styles before and after hydration are
 * compared in a real browser by `e2e/inset-geometry.spec.ts` (T87) and `e2e/fouc.spec.ts` (T71).
 *
 * API designed here: module `src/theme/insetFirstPaint.ts`, constant `INSET_FIRST_PAINT_CSS`.
 */
import { describe, it, expect, vi } from 'vitest';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { ThemeProvider } from '../theme/themeContext';
import { TOOLCRIB_FIRST_PAINT_CSS, TOOLCRIB_FIRST_PAINT_STYLE_ID } from '../theme/firstPaintStyles';
import { RULE_VARIABLES_CSS } from '../theme/ruleReads';
import { Card } from '../components/Card/Card';
import { SurfaceProvider } from '../theme/SurfaceContext';
import { parseHTML, parseStyleRules, requireSheet } from './testUtils/documentStyles';
import { propertyRegistrations } from './testUtils/toolkitSheets';
import { CORNER_VARS, GATE_VARS, PAD_END_VAR, PAD_INLINE_VAR, PART_ATTR, insetRules } from './testUtils/insetApi';

const modules = import.meta.glob('../theme/insetFirstPaint.ts', { eager: true }) as Record<string, { INSET_FIRST_PAINT_CSS?: unknown }>;

function serverRender(element: ReactElement): DocumentFragment {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    return parseHTML(renderToString(element));
  } finally {
    spy.mockRestore();
  }
}

const app = (nonce?: string) => (
  <ThemeProvider nonce={nonce}>
    <SurfaceProvider separation="surface">
      <Card><Card.Content><Card><Card.Content>inner</Card.Content></Card></Card.Content></Card>
    </SurfaceProvider>
  </ThemeProvider>
);

const zero = (v: string) => /^0(px)?$/.test(v.trim());

describe('the module and its place in the first-paint sheet', () => {
  it('src/theme/insetFirstPaint.ts exports INSET_FIRST_PAINT_CSS, a non-empty string, and the first-paint sheet contains it verbatim', () => {
    const mod = Object.values(modules)[0];
    expect(mod, 'src/theme/insetFirstPaint.ts exists').toBeDefined();
    const css = mod.INSET_FIRST_PAINT_CSS;
    expect(typeof css).toBe('string');
    expect((css as string).trim().length).toBeGreaterThan(0);
    expect(TOOLCRIB_FIRST_PAINT_CSS).toContain(css as string);
  });
});

describe('item 3: the three variables are registered, inherits false, no initial value, in RULE_VARIABLES_CSS', () => {
  const registrations = propertyRegistrations([RULE_VARIABLES_CSS]);

  it.each([...GATE_VARS])('%s', (name) => {
    const r = registrations.get(name);
    expect(r, `@property ${name}`).toBeDefined();
    expect(r!.syntax).toBe('*');
    expect(r!.inherits).toBe('false');
    expect(r!.initialValue, 'an initial value would replace the fallback the inline style supplies').toBeUndefined();
  });

  it('each is registered once, and the corner variables keep their registration', () => {
    for (const name of [...GATE_VARS, ...CORNER_VARS]) expect(RULE_VARIABLES_CSS.split(`@property ${name} `).length - 1, name).toBe(1);
  });
});

describe('items 2 and 4: the gate rules', () => {
  const rules = insetRules();

  it('there are gate rules', () => {
    expect(rules.length).toBeGreaterThan(0);
  });

  it('no inset rule is layered or conditional, and none declares !important (an inline style could not be beaten anyway; the variables are the mechanism)', () => {
    for (const r of rules) {
      expect(r.context, r.selector).toEqual([]);
      for (const [name, value] of r.declarations) expect(value, `${r.selector} ${name}`).not.toMatch(/!\s*important/);
    }
    expect(TOOLCRIB_FIRST_PAINT_CSS).not.toMatch(/@layer/);
  });

  it('a rule sets --ai-surface-pad-inline to 0 on the part, under a `:has(>` of a surface container or a row, and the container match is a child match (V2)', () => {
    const gate = rules.filter((r) => r.declarations.some(([n, v]) => n === PAD_INLINE_VAR && zero(v)));
    expect(gate.length).toBeGreaterThan(0);
    for (const r of gate) {
      expect(r.selector, 'selects the part marker').toContain(PART_ATTR);
      expect(r.selector).toMatch(/:has\(\s*>/);
      expect(r.selector).toContain('[data-ai-domain^="surface-"]');
      expect(r.selector, 'never `:has(` without a child combinator').not.toMatch(/:has\(\s*[^>\s]/);
    }
  });

  it('every rule that matches a container does it with a child combinator from the part: no descendant selector from the marker (V2)', () => {
    for (const r of rules) {
      const withoutHas = r.selector.replace(/:has\((?:[^()]|\([^()]*\))*\)/g, '');
      expect(withoutHas, r.selector).not.toMatch(new RegExp(`\\[${PART_ATTR}[^\\]]*\\]\\s+[^>\\s,+~]`));
    }
  });

  it('R-1, V3: the bottom padding is zeroed only by a rule keyed on a LAST child, and every such rule sets only that variable', () => {
    const ends = rules.filter((r) => r.declarations.some(([n]) => n === PAD_END_VAR));
    expect(ends.length).toBeGreaterThan(0);
    for (const r of ends) {
      expect(r.selector, r.selector).toContain(':last-child');
      expect(r.declarations.filter(([n]) => n !== PAD_END_VAR)).toEqual([]);
      expect(r.declarations.every(([n, v]) => n === PAD_END_VAR && zero(v))).toBe(true);
    }
    for (const r of rules.filter((x) => x.declarations.some(([n]) => n === PAD_INLINE_VAR))) expect(r.declarations.some(([n]) => n === PAD_END_VAR), 'the inline rule does not also zero the end').toBe(false);
  });

  it('R-3: a rule zeroes all four corner variables, on a container directly under the part and on one directly under a marked row', () => {
    const corner = rules.filter((r) => r.declarations.some(([n]) => (CORNER_VARS as readonly string[]).includes(n)));
    expect(corner.length).toBeGreaterThan(0);
    const names = (r: (typeof rules)[number]) => r.declarations.filter(([, v]) => zero(v)).map(([n]) => n);
    for (const name of CORNER_VARS) expect(corner.some((r) => names(r).includes(name)), name).toBe(true);
    for (const r of corner) expect(CORNER_VARS.every((n) => names(r).includes(n)), `${r.selector}: all four, no per-side rule`).toBe(true);
    expect(corner.some((r) => /data-ai-row/.test(r.selector)), 'a rule reaches row > container').toBe(true);
  });

  it('R-5: the gate also sets --ai-surface-gain to the inset, so the sidebar keeps its outer width', () => {
    const gain = rules.filter((r) => r.declarations.some(([n]) => n === '--ai-surface-gain'));
    expect(gain.length).toBeGreaterThan(0);
    for (const r of gain) expect(r.declarations.find(([n]) => n === '--ai-surface-gain')![1]).toMatch(/var\(\s*--ai-surface-inset\s*\)/);
  });

  it('R-2: ordinary children of a gated part get margin-inline and max-width from the inset; container children and marked rows do not (selector excludes them)', () => {
    const margin = rules.filter((r) => r.declarations.some(([n]) => n === 'margin-inline'));
    expect(margin.length).toBeGreaterThan(0);
    for (const r of margin) {
      expect(r.declarations.find(([n]) => n === 'margin-inline')![1]).toMatch(/var\(\s*--ai-surface-inset\s*\)/);
      expect(r.selector).toMatch(/:not\(\[data-ai-domain\^="surface-"\]\)/);
      expect(r.selector).toMatch(/:not\(\[data-ai-row\]\)/);
    }
    const max = rules.filter((r) => r.declarations.some(([n]) => n === 'max-width'));
    expect(max.length).toBeGreaterThan(0);
    for (const r of max) expect(r.declarations.find(([n]) => n === 'max-width')![1].replace(/\s+/g, '')).toBe('calc(100%-2*var(--ai-surface-inset))');
  });

  it('V6: no rule sets padding itself: the padding is read from the variables by the inline style', () => {
    for (const r of rules) expect(r.declarations.filter(([n]) => /^padding/.test(n)), r.selector).toEqual([]);
  });
});

describe('T87: the gate is in server HTML, with and without a nonce', () => {
  it('without a nonce: the first-paint style element of the server HTML has the gate rules and the registrations', () => {
    const sheet = requireSheet(serverRender(app()), TOOLCRIB_FIRST_PAINT_STYLE_ID);
    const text = sheet.textContent ?? '';
    expect(insetRules(text).length).toBeGreaterThan(0);
    expect(parseStyleRules(text).filter((r) => r.selector.includes(PART_ATTR)).length).toBe(insetRules().length);
    for (const name of GATE_VARS) expect(text, name).toContain(`@property ${name}`);
  });

  it('with a nonce: the same element carries the nonce and the same gate', () => {
    const sheet = requireSheet(serverRender(app('n0nce')), TOOLCRIB_FIRST_PAINT_STYLE_ID);
    expect(sheet.getAttribute('nonce')).toBe('n0nce');
    expect(insetRules(sheet.textContent ?? '').length).toBe(insetRules().length);
    expect(insetRules().length).toBeGreaterThan(0);
  });

  it('the server HTML has the part marker on the part and the inline reads, so the gate has something to match', () => {
    const html = serverRender(app());
    const part = html.querySelector(`[${PART_ATTR}]`);
    expect(part, 'a part in server HTML').not.toBeNull();
    expect(part!.getAttribute('style')).toMatch(/padding-inline:[^;]*--ai-surface-pad-inline/);
  });
});
