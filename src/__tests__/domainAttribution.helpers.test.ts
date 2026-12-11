/**
 * #1271: self-tests for the DOM helpers of law T60 (testUtils/domainAttribution.ts), so the law tests cannot
 * pass vacuously or fail on a helper defect. Expected values are written by hand from the helper's contract:
 * a painter is an element whose inline `background` / `background-color` is `var(<token>)` or
 * `var(<token>, fallback)` for exactly that token.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { DOMAIN_ATTR, domainElementsIn, outermost, paintersIn, paintsToken, portaledPainters } from './testUtils/domainAttribution';

const el = (style?: string, attrs: Record<string, string> = {}) => {
  const d = document.createElement('div');
  if (style) d.setAttribute('style', style);
  for (const [k, v] of Object.entries(attrs)) d.setAttribute(k, v);
  return d;
};

afterEach(() => { document.body.innerHTML = ''; });

describe('paintsToken', () => {
  it.each([
    ['background: var(--ai-color-surface)', true],
    ['background: var(--ai-color-surface, #ffffff)', true],
    ['color: red; background-color: var(--ai-color-surface)', true],
    ['background:var( --ai-color-surface ,#fff)', true],
    ['background: var(--ai-color-surface-container)', false],
    ['background: var(--ai-color-surface-0, #fff)', false],
    ['color: var(--ai-color-surface)', false],
    ['border-color: var(--ai-color-surface)', false],
    ['background: transparent', false],
    ['', false],
  ])('%s -> %s', (style, expected) => {
    expect(paintsToken(el(style), '--ai-color-surface')).toBe(expected);
  });
});

describe('paintersIn, outermost, domainElementsIn', () => {
  it('finds painters at or under the root, and keeps only the outermost of nested ones', () => {
    const root = el('background: var(--ai-color-surface)');
    const inner = el('background: var(--ai-color-surface)');
    const other = el('background: var(--ai-color-error-bg)');
    root.append(inner, other);
    document.body.append(root);
    const found = paintersIn(root, '--ai-color-surface');
    expect(found).toEqual([root, inner]);
    expect(outermost(found)).toEqual([root]);
    expect(paintersIn(root, '--ai-color-error-bg')).toEqual([other]);
  });

  it('lists every element carrying the domain attribute, root included, and none when there is none', () => {
    const root = el(undefined, { [DOMAIN_ATTR]: 'surface' });
    const child = el(undefined, { [DOMAIN_ATTR]: 'error-bg' });
    root.append(child, el());
    expect(domainElementsIn(root)).toEqual([root, child]);
    expect(domainElementsIn(el())).toEqual([]);
  });
});

describe('portaledPainters', () => {
  it('ignores painters inside the render container and throws when nothing outside paints the token', () => {
    const container = el();
    container.append(el('background: var(--ai-color-surface)'));
    document.body.append(container);
    expect(() => portaledPainters(container, '--ai-color-surface', 'test')).toThrow(/no element outside/);
    const portaled = el('background: var(--ai-color-surface)');
    document.body.append(portaled);
    expect(portaledPainters(container, '--ai-color-surface', 'test')).toEqual([portaled]);
  });
});
