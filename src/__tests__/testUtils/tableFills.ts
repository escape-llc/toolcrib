// Issue #1293: DOM helpers for the DataTable surface-fill laws. They read only rendered DOM (inline style text and
// attributes), never a component's source. Expected values come from the contract (issue #1293: "Contract
// (step 0)" and "Contract amendment 1"), not from the component.
//
// What "paints a level" means here: the element's inline `background` (or `background-color`) resolves, through
// `var()` chains, to `var(--ai-color-surface-N)`. A pinned (sticky) cell paints in two layers,
// `linear-gradient(overlay, overlay), underlay`: the underlay is the opaque base, the overlay is the row's own fill.
// The chain is resolved the way a browser would: a custom property set inline on the element or an ancestor (or on
// `:root`) wins, else the `var()` fallback. The surface tokens are terminals (their value is a palette color that
// jsdom does not compute), so a resolved fill is a token name (`--ai-color-surface-2`), `transparent`, or a literal.

/** Splits `s` on `sep` at parenthesis depth 0. */
export function splitTop(s: string, sep = ','): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === sep && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim() !== '') out.push(cur.trim());
  return out;
}

/** The inline declarations of an element, as written (jsdom keeps the shorthand). */
export function declsOf(el: Element): Map<string, string> {
  const m = new Map<string, string>();
  for (const d of splitTop(el.getAttribute('style') ?? '', ';')) {
    const i = d.indexOf(':');
    if (i > 0) m.set(d.slice(0, i).trim(), d.slice(i + 1).trim());
  }
  return m;
}

/** The background declarations an element writes inline (empty-valued ones are ignored). */
export function bgDecls(el: Element): Array<[string, string]> {
  return Array.from(declsOf(el)).filter(([k, v]) => /^background(-color|-image)?$/.test(k) && v !== '');
}

export const paints = (el: Element): boolean => bgDecls(el).length > 0;

/** Surface tokens are terminals: their palette value is not computed here. */
const TERMINAL = /^--ai-color-surface(?:-container|-\d+)?$/;

function customProp(el: Element, name: string): string {
  for (let e: Element | null = el; e; e = e.parentElement) {
    const v = (e as HTMLElement).style?.getPropertyValue(name)?.trim();
    if (v) return v;
  }
  return '';
}

/** Resolves a fill value to a token name, `transparent`, or a literal; `''` when a `var()` has no value and no fallback. */
export function resolveFill(value: string, el: Element, guard = 0): string {
  const v = value.trim();
  const m = /^var\(\s*(--[\w-]+)\s*(?:,([\s\S]*))?\)$/.exec(v);
  if (!m) return v;
  if (guard > 12) throw new Error(`var() chain too deep resolving "${value}"`);
  const name = m[1];
  if (TERMINAL.test(name)) return name;
  const set = customProp(el, name);
  if (set) return resolveFill(set, el, guard + 1);
  return m[2] !== undefined ? resolveFill(m[2], el, guard + 1) : '';
}

export interface Fill {
  /** A single-layer fill (`background: X` or `background-color: X`), resolved. Null for a two-layer fill. */
  flat: string | null;
  /** The row's own layer of a two-layer (pinned cell) fill, resolved. */
  overlay: string | null;
  /** The opaque base of a two-layer fill, resolved. */
  underlay: string | null;
}

/** What the element paints, or null when it paints nothing inline. */
export function fillOf(el: Element): Fill | null {
  const decls = new Map(bgDecls(el));
  const shorthand = decls.get('background');
  if (shorthand !== undefined) return parseLayers(shorthand, el);
  const image = decls.get('background-image');
  const color = decls.get('background-color');
  if (image !== undefined && /^linear-gradient\(/.test(image)) {
    return { flat: null, overlay: gradientColor(image, el), underlay: color !== undefined ? resolveFill(color, el) : null };
  }
  if (color !== undefined) return { flat: resolveFill(color, el), overlay: null, underlay: null };
  return null;
}

function gradientColor(gradient: string, el: Element): string {
  const inner = gradient.slice(gradient.indexOf('(') + 1, gradient.lastIndexOf(')'));
  return resolveFill(splitTop(inner)[0], el);
}

function parseLayers(value: string, el: Element): Fill {
  const parts = splitTop(value);
  if (parts.length >= 2 && /^linear-gradient\(/.test(parts[0])) {
    return { flat: null, overlay: gradientColor(parts[0], el), underlay: resolveFill(parts[parts.length - 1], el) };
  }
  return { flat: resolveFill(value, el), overlay: null, underlay: null };
}

/** The level token a fill resolves to, as a number, or null (`transparent`, a literal, or a non-level token). */
export const levelOfToken = (token: string | null): number | null => {
  const m = /^--ai-color-surface-(\d+)$/.exec(token ?? '');
  return m ? Number(m[1]) : null;
};

/** The single color a fill shows on top: a pinned cell shows its overlay unless that is transparent. */
export function shownToken(f: Fill): string {
  if (f.flat !== null) return f.flat;
  return f.overlay && f.overlay !== 'transparent' ? f.overlay : (f.underlay ?? '');
}

/** The level that actually paints behind an element's text: its own paint, else the nearest painting ancestor's. Null when none paints a level. */
export function paintedLevelBehind(el: Element): number | null {
  for (let e: Element | null = el; e; e = e.parentElement) {
    const f = fillOf(e);
    if (!f) continue;
    const shown = shownToken(f);
    if (shown === 'transparent' || shown === '') continue;
    return levelOfToken(shown);
  }
  return null;
}

/** The level of the nearest element at or above `el` that carries a `surface-N` domain, or null. */
export function domainLevelOf(el: Element): number | null {
  const d = el.closest('[data-ai-domain^="surface-"]');
  const m = /^surface-(\d+)$/.exec(d?.getAttribute('data-ai-domain') ?? '');
  return m ? Number(m[1]) : null;
}

/** Rows of the table body (and placeholder rows) in document order, with the 0-based data index the contract's stripe rule uses. */
export function bodyRows(root: Element): Array<{ tr: HTMLElement; index: number; stripe: boolean }> {
  const rows = Array.from(root.querySelectorAll<HTMLElement>('tr[aria-rowindex]')).filter((tr) => !tr.closest('thead'));
  const out = rows.map((tr) => {
    const index = Number(tr.getAttribute('aria-rowindex')) - 2; // the header is row 1
    return { tr, index, stripe: index % 2 === 1 };
  });
  if (out.length === 0) throw new Error('no body rows (tr[aria-rowindex] outside thead) in the render');
  return out;
}

export const isSticky = (el: Element): boolean => /position:\s*sticky/.test(el.getAttribute('style') ?? '');

/** The pagination footer: the nearest painting ancestor of the page-size select. Throws when there is none. */
export function footerOf(root: Element): HTMLElement {
  const select = root.querySelector('select[aria-label="Rows per page"]');
  if (!select) throw new Error('no page-size select: the pagination footer is not rendered');
  for (let e = select.parentElement; e && e !== root; e = e.parentElement) {
    if (paints(e)) return e;
  }
  throw new Error('no painting ancestor of the page-size select');
}

/** A bare `--ai-color-surface` (not a level, not -container) read in the element's inline style. */
export const readsBareSurface = (el: Element): boolean => /--ai-color-surface(?![-\w])/.test(el.getAttribute('style') ?? '');
export const readsSurfaceContainer = (el: Element): boolean => /--ai-color-surface-container/.test(el.getAttribute('style') ?? '');

/** Elements of the table section (not the controls inside cells): thead, tbody, tr, th, td, table. */
export const tableSection = (root: Element): HTMLElement[] => Array.from(root.querySelectorAll<HTMLElement>('table, thead, tbody, tfoot, tr, th, td'));
