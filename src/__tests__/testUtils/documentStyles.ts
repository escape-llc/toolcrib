/**
 * Helpers for the #1303 laws (T71-T77): finding toolkit style elements in a
 * document or in server HTML, and a small CSS reader written from CSS Syntax 3
 * and CSS Cascade, independent of the library's own sanitizer.
 */

/**
 * The provider's sheets in the order contract amendment 1 lists them (C2):
 * root variables, responsive tiers, contrast domains, typography base, link,
 * transitions, dropped edge, scrollbar, `@property` initial values, extent
 * tiers, keyframes, living color. The ids are today's, plus the new root sheet.
 */
export const PROVIDER_SHEETS = [
  'toolcrib-root-variables',
  'toolcrib-responsive-theme',
  'toolcrib-contrast-domains',
  'toolcrib-typography-base',
  'toolcrib-link-base',
  'toolcrib-theme-transitions',
  'toolcrib-edge',
  'toolcrib-scrollbar',
  'toolcrib-scale',
  'toolcrib-extent',
  'toolcrib-shared-keyframes',
  'toolcrib-living-color-styles',
] as const;

/** Provider sheets added by C3: the whole interaction sheet, and the other first-paint rules. */
export const FIRST_PAINT_SHEETS = ['toolcrib-interaction-styles', 'toolcrib-first-paint-styles'] as const;

export type ServerField =
  | 'rootVariablesCSS'
  | 'responsiveCSS'
  | 'contrastDomainsCSS'
  | 'typographyCSS'
  | 'linkCSS'
  | 'transitionsCSS'
  | 'edgeCSS'
  | 'scrollbarCSS'
  | 'extentCSS'
  | 'keyframesCSS'
  | 'livingColorCSS';

/** Which `computeServerThemeCSS` field each provider sheet's text is (`@property` has none). */
export const SERVER_FIELD_BY_SHEET: Record<string, ServerField> = {
  'toolcrib-root-variables': 'rootVariablesCSS',
  'toolcrib-responsive-theme': 'responsiveCSS',
  'toolcrib-contrast-domains': 'contrastDomainsCSS',
  'toolcrib-typography-base': 'typographyCSS',
  'toolcrib-link-base': 'linkCSS',
  'toolcrib-theme-transitions': 'transitionsCSS',
  'toolcrib-edge': 'edgeCSS',
  'toolcrib-scrollbar': 'scrollbarCSS',
  'toolcrib-extent': 'extentCSS',
  'toolcrib-shared-keyframes': 'keyframesCSS',
  'toolcrib-living-color-styles': 'livingColorCSS',
};

/**
 * The style element for a sheet id: by element id, or (a sheet React hoisted,
 * which has no element id) by the id as a `data-href` token.
 */
export function findSheet(root: Document | DocumentFragment | Element, id: string): HTMLStyleElement | null {
  return root.querySelector<HTMLStyleElement>(`style[id="${id}"], style[data-href~="${id}"]`);
}

export function requireSheet(root: Document | DocumentFragment | Element, id: string): HTMLStyleElement {
  const el = findSheet(root, id);
  if (!el) throw new Error(`no style element for ${id}`);
  if (!el.textContent?.trim()) throw new Error(`the style element for ${id} is empty`);
  return el;
}

const rootCache = new Map<string, Record<string, string>>();

/**
 * The custom properties the provider's root sheet declares in `doc`, with a
 * later sheet winning as it does in the cascade (nested providers). Throws with
 * no root sheet or no `:where(:root)` rule, so an "is empty" assertion cannot
 * pass just because nothing was rendered.
 */
export function rootDeclarations(doc: Document = document): Record<string, string> {
  const sheets = [...doc.querySelectorAll('style[id="toolcrib-root-variables"]')];
  if (sheets.length === 0) throw new Error('no toolcrib-root-variables sheet in the document');
  const out: Record<string, string> = {};
  for (const sheet of sheets) {
    const css = sheet.textContent ?? '';
    let parsed = rootCache.get(css);
    if (!parsed) {
      const rules = parseStyleRules(css).filter(r => r.context.length === 0 && r.selector === ':where(:root)');
      if (rules.length === 0) throw new Error(`no :where(:root) rule in the root sheet: ${css.slice(0, 80)}`);
      parsed = Object.fromEntries(rules.flatMap(r => r.declarations));
      rootCache.set(css, parsed);
    }
    Object.assign(out, parsed);
  }
  return out;
}

/** One root variable's declared value, '' when the sheet does not declare it. */
export function rootVar(name: string, doc: Document = document): string {
  return rootDeclarations(doc)[name] ?? '';
}

/** Every style element except Base UI's own, which the contract puts out of scope. */
export function toolkitStyles(root: Document | DocumentFragment | Element): HTMLStyleElement[] {
  return [...root.querySelectorAll('style')].filter(s => !(s.getAttribute('data-href') ?? '').startsWith('base-ui'));
}

/** Server HTML as inert DOM (a template, so nothing is fetched or applied). */
export function parseHTML(html: string): DocumentFragment {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
}

export interface CssRule {
  /** Preludes of the enclosing at-rules, outermost first. */
  context: string[];
  selector: string;
  declarations: Array<[name: string, value: string]>;
}

/**
 * CSS Syntax 3 structure errors: an unterminated comment or string, a bracket or
 * parenthesis left open when a declaration or block ends, or a closer with no
 * opener. Any of these lets one value swallow the text after it. Empty = sound.
 */
export function cssStructureErrors(css: string): string[] {
  const errors: string[] = [];
  const stack: string[] = [];
  const closerFor: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '\\') {
      i++;
    } else if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      if (end < 0) return [...errors, 'unterminated comment'];
      i = end + 1;
    } else if (ch === '"' || ch === "'") {
      let j = i + 1;
      // CSS Syntax 3, input preprocessing: CR and FF are newlines too.
      for (; j < css.length && css[j] !== ch && !'\n\r\f'.includes(css[j]); j++) if (css[j] === '\\') j++;
      if (css[j] !== ch) return [...errors, 'unterminated string'];
      i = j;
    } else if (ch === '(' || ch === '[' || ch === '{') {
      stack.push(closerFor[ch]);
    } else if (ch === ')' || ch === ']' || ch === '}') {
      if (stack[stack.length - 1] !== ch) return [...errors, `unmatched ${ch} at ${i}: ${css.slice(Math.max(0, i - 40), i + 10)}`];
      stack.pop();
    } else if (ch === ';' && stack.length && stack[stack.length - 1] !== '}') {
      return [...errors, `; inside an open ( or [ at ${i}: ${css.slice(Math.max(0, i - 40), i + 1)}`];
    }
  }
  if (stack.length) errors.push(`left open: ${stack.join(' ')}`);
  return errors;
}

/** Splits on a separator found outside strings, comments, parentheses and brackets. */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      for (i++; i < text.length && text[i] !== ch; i++) if (text[i] === '\\') i++;
    } else if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (ch === separator && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map(p => p.trim()).filter(Boolean);
}

/** The style rules of a sheet (at-rule blocks descended into, `@keyframes` skipped). Throws when there are none. */
export function parseStyleRules(css: string): CssRule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: CssRule[] = [];
  const walk = (body: string, context: string[]) => {
    let depth = 0;
    let start = 0;
    let open = -1;
    for (let i = 0; i < body.length; i++) {
      const ch = body[i];
      if (ch === '"' || ch === "'") {
        for (i++; i < body.length && body[i] !== ch; i++) if (body[i] === '\\') i++;
      } else if (ch === '{') {
        if (depth++ === 0) open = i;
      } else if (ch === '}') {
        if (--depth === 0) {
          const prelude = body.slice(start, open).trim();
          const inner = body.slice(open + 1, i);
          if (/^@(media|supports|layer|container)\b/.test(prelude)) walk(inner, [...context, prelude]);
          else if (!/^@(-\w+-)?keyframes\b/.test(prelude) && !/^@property\b/.test(prelude)) {
            const declarations = splitTopLevel(inner, ';').map((d): [string, string] => {
              const colon = d.indexOf(':');
              return [d.slice(0, colon).trim(), d.slice(colon + 1).trim()];
            });
            rules.push({ context, selector: prelude, declarations });
          }
          start = i + 1;
        }
      } else if (ch === ';' && depth === 0) {
        start = i + 1;
      }
    }
  };
  walk(text, []);
  if (rules.length === 0 && !/@(keyframes|property)/.test(text)) throw new Error(`no rule in: ${css.slice(0, 80)}`);
  return rules;
}
