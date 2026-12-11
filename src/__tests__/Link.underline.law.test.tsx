/**
 * #1271 (2b, "domains in use"), contract C6: links in running text are underlined, navigation links are not.
 *
 * Contract (issue #1271, "2b contract, narrowed"): `<Link>` and `TOOLCRIB_LINK_CSS` (`a, .ai-link`) set
 * `text-decoration-line: underline`, without `!important`. Breadcrumb and Sidebar keep `none`. `<Link>` means a
 * link in running text. The constant is the one place both emission paths read (server `linkCSS` and the client
 * provider's injected tag), so one edit reaches both.
 *
 * Sources outside the code: the contract text above; the owner ruling of #1252 (links in running text are
 * underlined, navigation links are not); CSS Cascade 4 section 6.3 (an important declaration in an author
 * sheet beats any normal declaration, inline style included, so `!important` would underline navigation links
 * that set `text-decoration: none` inline); CSS Text Decoration 3 (`text-decoration-line`).
 *
 * Misreading caught (frozen at step 0b of #1271):
 *  - M5 (underline made global with `!important`, overriding Breadcrumb and Sidebar).
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Link } from '../components/Link/Link';
import { Breadcrumb } from '../components/Breadcrumb/Breadcrumb';
import { Sidebar } from '../components/Sidebar/Sidebar';
import { ThemeProvider, TOOLCRIB_LINK_STYLE_ID } from '../theme/themeContext';
import { computeServerThemeCSS, TOOLCRIB_LINK_CSS } from '../theme/serverThemeCSS';

interface Rule { selectors: string[]; decls: Map<string, string> }

/** Parses `selector-list { name: value; ... }` rules. Throws when the text holds none (no vacuous pass). */
function parseRules(css: string): Rule[] {
  const rules: Rule[] = [];
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decls = new Map<string, string>();
    for (const d of m[2].split(';')) {
      const t = d.trim();
      if (!t) continue;
      const i = t.indexOf(':');
      if (i < 0) throw new Error(`declaration without a colon: ${t}`);
      decls.set(t.slice(0, i).trim().toLowerCase(), t.slice(i + 1).trim());
    }
    rules.push({ selectors: m[1].split(',').map((s) => s.trim()), decls });
  }
  if (rules.length === 0) throw new Error('no rule found in the stylesheet text');
  return rules;
}

/** The inline text decoration line of an element: 'underline', 'none', or '' when it sets none. */
function inlineLine(el: HTMLElement): string {
  const longhand = el.style.textDecorationLine;
  const shorthand = el.style.textDecoration;
  const text = `${longhand} ${shorthand}`;
  if (/\bunderline\b/.test(text)) return 'underline';
  if (/\bnone\b/.test(text)) return 'none';
  return '';
}

describe('C6: TOOLCRIB_LINK_CSS underlines `a, .ai-link` with text-decoration-line, and never with !important', () => {
  it('the rule for `a` and `.ai-link` declares text-decoration-line: underline', () => {
    const rules = parseRules(TOOLCRIB_LINK_CSS);
    const rule = rules.find((r) => r.selectors.includes('a') && r.selectors.includes('.ai-link'));
    expect(rule, 'a rule whose selector list is `a, .ai-link`').toBeDefined();
    expect(rule!.decls.get('text-decoration-line')).toBe('underline');
  });

  it('no declaration in the constant is !important (an important rule would beat the inline `none` of Breadcrumb and Sidebar)', () => {
    expect(parseRules(TOOLCRIB_LINK_CSS).length).toBeGreaterThan(0);
    expect(TOOLCRIB_LINK_CSS).not.toMatch(/!\s*important/i);
  });

  it('server and client emit the same constant: computeServerThemeCSS().linkCSS and the provider\'s injected tag', () => {
    expect(computeServerThemeCSS().linkCSS).toBe(TOOLCRIB_LINK_CSS);
    document.getElementById(TOOLCRIB_LINK_STYLE_ID)?.remove();
    render(<ThemeProvider><div>content</div></ThemeProvider>);
    expect(document.getElementById(TOOLCRIB_LINK_STYLE_ID)!.textContent).toBe(TOOLCRIB_LINK_CSS);
    document.getElementById(TOOLCRIB_LINK_STYLE_ID)?.remove();
  });
});

describe('C6: <Link> underlines inline, so a reset such as Tailwind preflight (`a { text-decoration: inherit }`) cannot remove it', () => {
  const colorChoices: Array<{ label: string; props: { variant?: 'primary' | 'secondary'; subtheme?: 'error' | 'success' | 'warning' | 'info' } }> = [
    { label: 'default', props: {} },
    { label: 'variant primary', props: { variant: 'primary' } },
    { label: 'variant secondary', props: { variant: 'secondary' } },
    { label: 'subtheme error', props: { subtheme: 'error' } },
    { label: 'subtheme success', props: { subtheme: 'success' } },
    { label: 'subtheme warning', props: { subtheme: 'warning' } },
    { label: 'subtheme info', props: { subtheme: 'info' } },
  ];

  it.each(colorChoices)('$label', ({ props }) => {
    render(<Link href="/docs" {...props}>Docs</Link>);
    expect(inlineLine(screen.getByText('Docs'))).toBe('underline');
  });
});

describe('C6: navigation links keep text-decoration none', () => {
  it('Breadcrumb links', () => {
    render(
      <Breadcrumb>
        <Breadcrumb.Item href="/">Home</Breadcrumb.Item>
        <Breadcrumb.Item href="/products">Products</Breadcrumb.Item>
        <Breadcrumb.Item>Widget</Breadcrumb.Item>
      </Breadcrumb>
    );
    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThan(0); // not vacuous
    for (const link of links) expect(inlineLine(link), link.textContent ?? '').toBe('none');
  });

  it('Sidebar links', () => {
    render(<Sidebar items={[{ id: 'home', label: 'Home' }, { id: 'settings', label: 'Settings' }]} />);
    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThan(0); // not vacuous
    for (const link of links) expect(inlineLine(link), link.textContent ?? '').toBe('none');
  });
});
