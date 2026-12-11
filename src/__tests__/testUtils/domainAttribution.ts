// #1271 (2b): DOM helpers for law T60 (domain attribution). They find the element that PAINTS a
// background token, from its inline style text, so a test can assert the `data-ai-domain` attribute is on
// that element and not on a wrapper, sibling or inner element (misreading M2 of step 0b).
// Nothing here reads a component's source; the tokens searched for come from dd:1 P (each domain's
// background token) and the contract (the overlays paint `--ai-color-surface`).

/** The attribute that starts a contrast domain (dd:1 P). */
export const DOMAIN_ATTR = 'data-ai-domain';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True when the element's inline `background` / `background-color` is a bare `var(<token>)` or `var(<token>, fallback)`. */
export function paintsToken(el: Element, token: string): boolean {
  const style = el.getAttribute('style');
  if (!style) return false;
  const re = new RegExp(`(?:^|;)\\s*background(?:-color)?\\s*:\\s*var\\(\\s*${escapeRe(token)}\\s*[,)]`, 'i');
  return re.test(style);
}

/** Every element at or under `root` (document order) that paints `token`. */
export function paintersIn(root: Element, token: string): HTMLElement[] {
  const all = [root, ...Array.from(root.querySelectorAll('*'))];
  return all.filter((el) => paintsToken(el, token)) as HTMLElement[];
}

/** Elements under `root` (inclusive) carrying the attribute. */
export function domainElementsIn(root: Element): HTMLElement[] {
  const all = [root, ...Array.from(root.querySelectorAll('*'))];
  return all.filter((el) => el.hasAttribute(DOMAIN_ATTR)) as HTMLElement[];
}

/** The painters that have no painter ancestor (so a header strip or inner block inside a painted panel is not counted). */
export function outermost(painters: HTMLElement[]): HTMLElement[] {
  return painters.filter((p) => !painters.some((q) => q !== p && q.contains(p)));
}

/**
 * The painters of `token` that live in a portal: in `document.body` but outside the render `container`
 * (so a trigger or an input of the test's own, which may paint the same token, is never counted).
 * Throws when there is none (no vacuous pass).
 */
export function portaledPainters(container: Element, token: string, what: string): HTMLElement[] {
  const found = paintersIn(document.body, token).filter((el) => !container.contains(el));
  if (found.length === 0) throw new Error(`${what}: no element outside the render container paints ${token} (is the overlay open, and does it paint that token?)`);
  return found;
}

/** Describes an element for a failure message. */
export function describeEl(el: Element): string {
  const attrs = ['role', 'data-ai-testid', DOMAIN_ATTR].filter((a) => el.hasAttribute(a)).map((a) => `${a}="${el.getAttribute(a)}"`);
  return `<${el.tagName.toLowerCase()} ${attrs.join(' ')}>`;
}
