// Reads the toolkit's CSS out of the rendered <style> elements (#1308 step 2c laws). Written from CSS Syntax 3,
// CSS Backgrounds 3 (the `border-radius` shorthand) and Selectors 4, independent of the library.
import { parseStyleRules, type CssRule } from './documentStyles';

/** Style elements a third party writes: the contract's laws are about toolkit CSS. */
const THIRD_PARTY = /^(base-ui|react-aria)/;

export function toolkitSheetTexts(doc: Document = document): string[] {
  return [...doc.querySelectorAll('style')]
    .filter((s) => !THIRD_PARTY.test(s.getAttribute('data-href') ?? '') && !THIRD_PARTY.test(s.id))
    .map((s) => s.textContent ?? '')
    .filter((t) => t.trim());
}

export function rulesOf(texts: Iterable<string>): CssRule[] {
  return [...texts].flatMap((t) => parseStyleRules(t));
}

export interface PropertyRegistration {
  syntax: string;
  inherits: string;
  initialValue: string | undefined;
}

/** `@property` rules by name (CSS Properties and Values API). */
export function propertyRegistrations(texts: Iterable<string>): Map<string, PropertyRegistration> {
  const out = new Map<string, PropertyRegistration>();
  for (const text of texts) {
    for (const m of text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@property\s+(--[\w-]+)\s*\{([^}]*)\}/g)) {
      const d = new Map(
        m[2].split(';').map((x): [string, string] => [x.slice(0, x.indexOf(':')).trim(), x.slice(x.indexOf(':') + 1).trim()])
      );
      out.set(m[1], { syntax: (d.get('syntax') ?? '').replace(/["']/g, ''), inherits: d.get('inherits') ?? '', initialValue: d.get('initial-value') });
    }
  }
  return out;
}

/** Splits on a character (or, for ' ', any whitespace) outside parentheses and quotes. */
export function splitOutside(text: string, separator: ',' | ';' | ' ' | '/'): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      const end = text.indexOf(c, i + 1);
      cur += text.slice(i, end + 1);
      i = end;
      continue;
    }
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') depth--;
    if (depth === 0 && (separator === ' ' ? /\s/.test(c) : c === separator)) {
      parts.push(cur);
      cur = '';
    } else cur += c;
  }
  parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

export const selectorList = (selector: string): string[] => splitOutside(selector, ',');

/** The selector with the user-action pseudo-classes removed, so it matches what it could match in that state. */
export function inAnyState(selector: string): string {
  return selector
    .replace(/:(hover|active|focus-visible|focus-within|focus)(?![\w-])/g, (m, _name, offset: number, all: string) => {
      const prev = all[offset - 1];
      if (prev === '(') return m;
      return prev === undefined || /[\s>+~]/.test(prev) ? '*' : '';
    })
    .trim();
}

export function matchesInAnyState(el: Element, selector: string): boolean {
  return selectorList(selector).some((s) => {
    const stripped = inAnyState(s);
    try {
      return el.matches(stripped);
    } catch {
      throw new Error(`unreadable selector ${JSON.stringify(s)} (as ${JSON.stringify(stripped)})`);
    }
  });
}

export const CORNERS = [
  ['border-top-left-radius', 'tl'],
  ['border-top-right-radius', 'tr'],
  ['border-bottom-right-radius', 'br'],
  ['border-bottom-left-radius', 'bl'],
] as const;

/** CSS Backgrounds 3: one to four values give top-left, top-right, bottom-right, bottom-left. */
export function expandRadius(value: string): string[] {
  const v = splitOutside(splitOutside(value, '/')[0] ?? '', ' ');
  const [a, b = a, c = a, d = b] = v;
  return [a, b, c, d];
}

/** The inline style as written (the attribute), one [property, value] per declaration. */
export function inlineDeclarations(el: Element): Array<[string, string]> {
  return splitOutside(el.getAttribute('style') ?? '', ';').map((d): [string, string] => {
    const colon = d.indexOf(':');
    return [d.slice(0, colon).trim().toLowerCase(), d.slice(colon + 1).trim()];
  });
}

/** The first argument of a value that is one whole `var()`, with its fallback; null otherwise. */
export function parseVar(value: string): { name: string; fallback: string | undefined } | null {
  const v = value.replace(/\s*!important$/, '').trim();
  if (!v.startsWith('var(') || !v.endsWith(')')) return null;
  let depth = 0;
  for (let i = 0; i < v.length; i++) {
    if (v[i] === '(') depth++;
    else if (v[i] === ')' && --depth === 0 && i !== v.length - 1) return null;
  }
  const inner = v.slice(4, -1);
  const comma = splitOutside(inner, ',');
  return { name: comma[0], fallback: comma.length > 1 ? inner.slice(inner.indexOf(',') + 1).trim() : undefined };
}

export const RING_CLASSES = ['ai-btn', 'ai-tab-trigger', 'ai-focus-ring'] as const;
export const isRinged = (el: Element): boolean => RING_CLASSES.some((c) => el.classList.contains(c));

const declaresAny = (r: CssRule, test: (name: string) => boolean): boolean => r.declarations.some(([n]) => test(n));

/** A UIGroup or Splitter-pane rule. */
export const isGroupOrPaneSelector = (selector: string): boolean => /\.toolcrib-group|data-ai-layout-slot/.test(selector);
export const isRadiusRule = (r: CssRule): boolean =>
  isGroupOrPaneSelector(r.selector) && declaresAny(r, (n) => /^border(-(top|bottom)-(left|right))?-radius$/.test(n) || n.startsWith('--ai-corner-'));
export const isPaintRule = (r: CssRule): boolean => /:hover/.test(r.selector) && declaresAny(r, (n) => n.startsWith('--ai-paint-'));
