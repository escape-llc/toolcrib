/**
 * Issue #1303, the server-render half of the document-style laws.
 *  - T71 (N1) / contract C2, C3: the provider's CSS and the no-nonce component
 *    sheets are in `renderToString` output, with no consumer step.
 *  - T75 (N5): every toolkit root rule declaring `--ai-*` is `:where(:root)`.
 *  - T76 (N6): with a nonce every style element in the server HTML carries it.
 *  - T34 as changed by R3: responsive tiers are `:where(:root)` blocks, in the
 *    root sheet's `@media (min-width)` rules (#1308 A10).
 *  - T33 extended (amendment 1): no value in the rendered text has unbalanced
 *    parentheses, brackets, quotes or comments, so no declaration swallows the
 *    next one.
 *
 * Sources outside the code: HTML (server markup is the first paint); CSS
 * Selectors 4 (`:where()` has zero specificity); CSP Level 3 (nonce); React 19
 * (`<style href precedence>` is hoisted and carries `data-href`); CSS Syntax 3
 * (component values: an open `(`, `[`, string or comment absorbs what follows);
 * owner rulings R1-R6 on #1303.
 *
 * API designed by these tests: the root-variables sheet id
 * `toolcrib-root-variables`, exported by themeContext as `TOOLCRIB_ROOT_STYLE_ID`.
 * The first-paint sheet id is the contract's.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import fc from 'fast-check';
import { ThemeProvider } from '../theme/themeContext';
import * as themeContext from '../theme/themeContext';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { defaultParameters } from '../theme/defaultParameters';
import { globalThemeSliceRegistry } from '../theme/slice';
import { Stepper } from '../components/Stepper/Stepper';
import {
  PROVIDER_SHEETS,
  FIRST_PAINT_SHEETS,
  SERVER_FIELD_BY_SHEET,
  cssStructureErrors,
  findSheet,
  parseHTML,
  parseStyleRules,
  requireSheet,
  toolkitStyles,
} from './testUtils/documentStyles';

/** A configuration that gives every provider sheet content, the responsive one included. */
const PARAMS = {
  isDarkMode: true,
  baseColor: { h: 150, s: 70, v: 40 },
  paddingMode: { base: 'sm', lg: 'lg' },
} as const;

function serverRender(element: ReactElement): DocumentFragment {
  // Splitter-style useLayoutEffect notices are an SSR asymmetry, not a failure.
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    return parseHTML(renderToString(element));
  } finally {
    spy.mockRestore();
  }
}

const app = (nonce?: string) => (
  <ThemeProvider initialParameters={PARAMS} nonce={nonce}>
    <p data-testid="child">child</p>
    <Stepper steps={[{ id: 'a', label: 'A', content: 'a' }]} />
  </ThemeProvider>
);

describe('T71: the server HTML carries the provider sheets', () => {
  it('the root sheet id is exported as TOOLCRIB_ROOT_STYLE_ID', () => {
    expect((themeContext as unknown as { TOOLCRIB_ROOT_STYLE_ID?: string }).TOOLCRIB_ROOT_STYLE_ID).toBe('toolcrib-root-variables');
  });

  it('one non-empty style element per provider sheet, and the interaction and first-paint sheets', () => {
    const html = serverRender(app());
    for (const id of [...PROVIDER_SHEETS, ...FIRST_PAINT_SHEETS]) {
      requireSheet(html, id);
      expect(html.querySelectorAll(`style[id="${id}"], style[data-href~="${id}"]`), id).toHaveLength(1);
    }
    expect(requireSheet(html, 'toolcrib-scale').textContent).toContain('@property --ai-scale');
  });

  it('the provider sheets precede the children, in the contract order', () => {
    const html = serverRender(app());
    const child = html.querySelector('[data-testid="child"]')!;
    const sheets = PROVIDER_SHEETS.map(id => requireSheet(html, id));
    sheets.forEach((sheet, i) => {
      expect(Boolean(sheet.compareDocumentPosition(child) & Node.DOCUMENT_POSITION_FOLLOWING), `${PROVIDER_SHEETS[i]} before the children`).toBe(true);
      if (i > 0) {
        expect(
          Boolean(sheets[i - 1].compareDocumentPosition(sheet) & Node.DOCUMENT_POSITION_FOLLOWING),
          `${PROVIDER_SHEETS[i - 1]} before ${PROVIDER_SHEETS[i]}`
        ).toBe(true);
      }
    });
  });

  it("each sheet's text is computeServerThemeCSS's field for the same input (one builder)", () => {
    const html = serverRender(app());
    const server = computeServerThemeCSS(PARAMS as never) as unknown as Record<string, string>;
    for (const [id, field] of Object.entries(SERVER_FIELD_BY_SHEET)) {
      expect(server[field], field).toBeTruthy();
      expect(requireSheet(html, id).textContent, id).toBe(server[field]);
    }
  });

  it('an explicitly undefined marginMode reads as the default, in the server text and in the sheet', () => {
    const server = computeServerThemeCSS({ marginMode: undefined }).rootVariablesCSS;
    expect(server).toBe(computeServerThemeCSS({ marginMode: defaultParameters.marginMode }).rootVariablesCSS);
    const html = serverRender(
      <ThemeProvider initialParameters={{ marginMode: undefined }}>
        <p>x</p>
      </ThemeProvider>
    );
    expect(requireSheet(html, 'toolcrib-root-variables').textContent).toBe(server);
  });

  it('there is no responsive or extent sheet, and with no responsive mode no @media block sets a spacing or radius variable', () => {
    const html = serverRender(
      <ThemeProvider>
        <p>x</p>
      </ThemeProvider>
    );
    expect(findSheet(html, 'toolcrib-responsive-theme')).toBeNull();
    expect(findSheet(html, 'toolcrib-extent')).toBeNull();
    const media = parseStyleRules(requireSheet(html, 'toolcrib-root-variables').textContent!).filter(r => r.context.length > 0);
    // The extent tiers are always there, so this cannot pass on a sheet with no @media block.
    expect(media.length).toBeGreaterThan(0);
    expect(media.flatMap(r => r.declarations).filter(([p]) => /^--ai-(padding|margin|radius)-/.test(p))).toEqual([]);
  });

  it('without a nonce a component sheet is in server HTML as a hoisted toolcrib sheet', () => {
    const sheet = requireSheet(serverRender(app()), 'toolcrib-stepper-styles');
    expect(sheet.getAttribute('data-precedence')).toBe('toolcrib');
  });

  it('an empty nonce is no nonce: component sheets are still hoisted and nothing carries the attribute', () => {
    const html = serverRender(app(''));
    expect(requireSheet(html, 'toolcrib-stepper-styles').getAttribute('data-precedence')).toBe('toolcrib');
    for (const el of toolkitStyles(html)) expect(el.getAttribute('nonce') ?? '').toBe('');
  });
});

describe('T76: with a nonce every server style element carries it', () => {
  it('every provider sheet has the nonce, and no component sheet is rendered (React cannot nonce a hoisted one here)', () => {
    const html = serverRender(app('n-1303'));
    for (const id of [...PROVIDER_SHEETS, ...FIRST_PAINT_SHEETS]) {
      expect(requireSheet(html, id).getAttribute('nonce'), id).toBe('n-1303');
    }
    expect(toolkitStyles(html).filter(s => s.getAttribute('nonce') !== 'n-1303').map(s => s.id || s.getAttribute('data-href'))).toEqual([]);
    expect(findSheet(html, 'toolcrib-stepper-styles')).toBeNull();
  });
});

describe('T75: toolkit root variables have zero specificity', () => {
  it('every rule of every sheet that declares an --ai-* property on the root selects :where(:root)', () => {
    const html = serverRender(app());
    const offenders: string[] = [];
    let rootRules = 0;
    for (const el of toolkitStyles(html)) {
      const name = el.id || el.getAttribute('data-href');
      for (const rule of parseStyleRules(el.textContent ?? '')) {
        if (!rule.selector.includes(':root') || !rule.declarations.some(([p]) => p.startsWith('--ai-'))) continue;
        rootRules++;
        if (rule.selector !== ':where(:root)') offenders.push(`${name}: ${rule.context.join(' ')} ${rule.selector}`);
      }
    }
    // The root sheet, at least one responsive tier and one extent tier.
    expect(rootRules).toBeGreaterThanOrEqual(3);
    expect(offenders).toEqual([]);
  });

  it('computeServerThemeCSS uses the same selectors for its variable rules', () => {
    const out = computeServerThemeCSS(PARAMS as never);
    const rules = parseStyleRules(out.rootVariablesCSS);
    // The base rule and the responsive and extent tiers.
    expect(rules.filter(r => r.context.length > 0).length).toBeGreaterThanOrEqual(2);
    for (const rule of rules) {
      if (rule.declarations.some(([p]) => p.startsWith('--ai-'))) expect(rule.selector).toBe(':where(:root)');
    }
  });

  it('rules that set real properties keep :root (typography, scrollbar)', () => {
    const html = serverRender(app());
    for (const id of ['toolcrib-typography-base', 'toolcrib-scrollbar']) {
      const roots = parseStyleRules(requireSheet(html, id).textContent!).filter(r => r.selector.includes('root'));
      expect(roots.length, id).toBeGreaterThan(0);
      for (const rule of roots) expect(rule.selector, id).toBe(':root');
    }
  });
});

describe('T34 (changed by R3): every responsive tier is a :where(:root) block', () => {
  it('for every generated config, base and @media blocks alike', () => {
    const tier = fc.option(fc.constantFrom('xs', 'md', 'xl'), { nil: undefined });
    const config = fc
      .record({ base: fc.constantFrom('xs', 'md', 'xl'), sm: tier, md: tier, lg: tier, xl: tier })
      .map(r => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)));
    fc.assert(
      fc.property(config, config, (padding, margin) => {
        const css = computeServerThemeCSS({ paddingMode: padding, marginMode: margin } as never).rootVariablesCSS;
        const rules = parseStyleRules(css);
        expect(rules.length).toBeGreaterThan(0);
        for (const rule of rules) {
          expect(rule.selector).toBe(':where(:root)');
          // The spacing variables only ever sit in the base rule or a viewport tier.
          if (rule.declarations.some(([p]) => /^--ai-(padding|margin)-/.test(p))) {
            for (const at of rule.context) expect(at).toMatch(/^@media\s*\(\s*min-width\s*:\s*\d+px\s*\)$/);
          }
        }
      }),
      { seed: 1303, numRuns: 100 }
    );
  });
});

describe('T33 extended: an unbalanced value never swallows the text after it', () => {
  const SLICE = 'law-t33-1303';
  const registry = globalThemeSliceRegistry;
  afterEach(() => {
    (registry as unknown as { slices: Map<string, unknown> }).slices.delete(SLICE);
  });

  function emit(value: string) {
    registry.register({
      id: SLICE,
      name: 'T33',
      category: 'Layout Primitives',
      defaultState: {},
      getCSSVariables: () => ({ '--ai-zz-value': value, '--ai-zz-canary': 'kept' }),
    });
    return {
      server: computeServerThemeCSS().rootVariablesCSS,
      rendered: () =>
        requireSheet(
          serverRender(
            <ThemeProvider>
              <p>x</p>
            </ThemeProvider>
          ),
          'toolcrib-root-variables'
        ).textContent!,
    };
  }

  const declared = (css: string) => new Map(parseStyleRules(css).flatMap(r => r.declarations));

  const UNBALANCED = ['(', 'calc(1px', 'var(--a', 'a)', ')', '[', 'a]', '"', '"abc', "'", "'x", '/*', '/*/', 'red /* note', 'url(', '([)]', 'f("', '"a\nb"', '"a\rb"', '"a\fb"', '"a\\"'];
  const BALANCED = ['var(--a, 1px)', 'calc((1px + 2px) * 3)', '"Inter", sans-serif', "'Fira Code', monospace", '[a]', 'rgb(0 0 0 / 50%)'];

  it('self-test: the structure check can fail', () => {
    for (const value of UNBALANCED) {
      expect(cssStructureErrors(`:root {\n  --a: ${value};\n  --b: 1;\n}`), JSON.stringify(value)).not.toEqual([]);
    }
    for (const value of BALANCED) expect(cssStructureErrors(`:root {\n  --a: ${value};\n}`), value).toEqual([]);
  });

  it.each(UNBALANCED)('server builder and rendered sheet: %j is dropped and the next declaration survives', value => {
    const { server, rendered } = emit(value);
    for (const [where, css] of [['server', server], ['rendered', rendered()]] as const) {
      expect(cssStructureErrors(css), where).toEqual([]);
      expect(declared(css).get('--ai-zz-canary'), where).toBe('kept');
      expect(declared(css).has('--ai-zz-value'), where).toBe(false);
    }
  });

  it.each(BALANCED)('positive control: the balanced value %j is kept as written', value => {
    const { server, rendered } = emit(value);
    expect(declared(server).get('--ai-zz-value')).toBe(value);
    expect(declared(rendered()).get('--ai-zz-value')).toBe(value);
  });

  // Closed by CSS Syntax 3's tokenizer: an escape hides the next code point, a
  // comment's or string's content is not read as brackets, a quoted url() is an
  // ordinary function, and `url[` is no url at all. Compared as raw text, since
  // the helper's rule parser does not model escapes or comments inside a value.
  const CLOSED = [
    'a\\)',
    'a\\(',
    '"a\\"b"',
    '1px /* ( */',
    '1px /* x */* 2',
    'url(a.png)',
    'URL(a.png)',
    'url("a)b")',
    'url( "a)b" )',
    'url[a]',
    'url(a.png) calc((1px + 2px) * 3)',
  ];
  // A trailing backslash escapes the declaration's own `;`. A `(` inside an
  // unquoted url makes a bad-url token that ends at the first `)`, leaving the
  // second one unmatched.
  const OPEN_TO_THE_TOKENIZER = ['x\\', 'url(a(b))', 'url(a(b)) "x"'];

  it.each(CLOSED)('%j is closed, so it is emitted as written', value => {
    const { server, rendered } = emit(value);
    for (const [where, css] of [['server', server], ['rendered', rendered()]] as const) {
      expect(css, where).toContain(`\n  --ai-zz-value: ${value};\n`);
      expect(css, where).toContain('\n  --ai-zz-canary: kept;');
    }
  });

  it.each(OPEN_TO_THE_TOKENIZER)('%j is not closed, so it is dropped', value => {
    const { server, rendered } = emit(value);
    for (const [where, css] of [['server', server], ['rendered', rendered()]] as const) {
      expect(css, where).not.toContain('--ai-zz-value');
      expect(css, where).toContain('\n  --ai-zz-canary: kept;');
    }
  });

  // A corrupted saved theme can put anything in a slice; what would be
  // concatenated is the value's string form.
  it.each([
    ['an object', { toString: (): string => '(' }],
    ['an array', ['"']],
  ])('%s that reads as an unbalanced value is not emitted', (_name, value) => {
    const { server, rendered } = emit(value as unknown as string);
    for (const [where, css] of [['server', server], ['rendered', rendered()]] as const) {
      expect(cssStructureErrors(css), where).toEqual([]);
      expect(css, where).not.toContain('--ai-zz-value');
    }
  });

  it('a variable name that is not one custom property is not emitted', () => {
    registry.register({
      id: SLICE,
      name: 'T33',
      category: 'Layout Primitives',
      defaultState: {},
      getCSSVariables: () => ({ '--ai-zz-name: 0; zz-smuggled': '1', '--ai-zz-canary': 'kept' }),
    });
    const css = computeServerThemeCSS().rootVariablesCSS;
    expect(css).not.toContain('zz-smuggled');
    expect(css).toContain('\n  --ai-zz-canary: kept;');
  });

  it('property: for any mix of brackets, quotes and comment marks the text stays sound and the canary survives', () => {
    const value = fc.string({ unit: fc.constantFrom('(', ')', '[', ']', '"', "'", '/', '*', 'a', ' ', ',', '\n'), maxLength: 10 });
    fc.assert(
      fc.property(value, v => {
        const css = emit(v).server;
        expect(cssStructureErrors(css)).toEqual([]);
        expect(declared(css).get('--ai-zz-canary')).toBe('kept');
      }),
      { seed: 1303, numRuns: 300 }
    );
  });
});
