/**
 * Issue #1232: the thickness sites as rendered. Oracle: the step-0b amendment (arbiter rulings).
 * The default scale resolves thickness `md` to 0.125rem, and the focus ring (width and offset)
 * is that same calc, written by interactionStyles.ts with no provider-only variable.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { ThemeProvider } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { resolveSize } from '../theme/scale';
import { rootVar as declared, requireSheet } from './testUtils/documentStyles';

const T_MD = resolveSize('thickness', 'md');
const STYLE_ID = 'toolcrib-interaction-styles';

describe('the interaction stylesheet writes the focus ring from thickness md', () => {
  // The provider renders the sheet (#1303), so it is read where it lands.
  const css = () => {
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    return requireSheet(document, STYLE_ID).textContent!;
  };

  it('the base outline width and the offset are the md calc, not a var() with a literal fallback', () => {
    const c = css();
    expect(c).toContain(`outline: ${T_MD} solid transparent;`);
    expect(c).toContain(`outline-offset: ${T_MD};`);
  });
  it('the visible ring rule uses the same width expression', () => {
    expect(css()).toContain(`outline: ${T_MD} solid var(--ai-color-focus-ring, #3b82f6);`);
  });
  it('no provider-only ring variable is read, and no 0.125rem ring fallback remains', () => {
    const c = css();
    expect(c).not.toMatch(/--ai-focus-ring-(width|offset)/);
    expect(c).not.toMatch(/outline[^;\n]*0\.125rem/);
  });
  it('no 0.125rem is left in the sheet (the radius read is the bare token, #1246)', () => {
    const c = css();
    expect(c.match(/0\.125rem/g)).toBeNull();
    expect(c).toContain('border-radius: var(--ai-radius-sm);');
  });
  it('the ring follows --ai-scale (the expression multiplies by it)', () => {
    expect(css()).toContain('var(--ai-scale)');
  });
});

describe('through the ThemeProvider: the variables reach :root and no ring width/offset variable is emitted', () => {
  afterEach(() => document.documentElement.removeAttribute('style'));
  const rootVar = (n: string) => declared(n).trim();

  it('Kbd and Toast defaults reach :root as the thickness expressions', () => {
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    expect(rootVar('--ai-kbd-border-bottom-width')).toBe(T_MD);
    expect(rootVar('--ai-toast-accent-width')).toBe(resolveSize('thickness', 'md', 2.5));
  });
  it('a flat Kbd reaches :root as `thin`; a border-only Toast as 0', () => {
    render(<ThemeProvider initialSliceStates={{ kbd: { bottomEdge: setTo({ appearance: 'flat' }) }, toast: { accent: setTo({ style: 'border-only' }) } } as never}><div>x</div></ThemeProvider>);
    expect(rootVar('--ai-kbd-border-bottom-width')).toBe('thin');
    expect(rootVar('--ai-toast-accent-width')).toBe('0');
  });
  it('the provider no longer sets --ai-focus-ring-width or --ai-focus-ring-offset, but still sets the ring colour', () => {
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    expect(rootVar('--ai-focus-ring-width')).toBe('');
    expect(rootVar('--ai-focus-ring-offset')).toBe('');
    expect(rootVar('--ai-color-focus-ring')).not.toBe('');
  });
  it('the underline Tab theme emits the md calc independent of activeBorderWidth', () => {
    render(<ThemeProvider initialSliceStates={{ tab: { active: setTo({ variant: 'underline', subtheme: 'primary' }) } } as never}><div>x</div></ThemeProvider>);
    expect(rootVar('--ai-tab-active-border').startsWith(`${T_MD} solid `)).toBe(true);
  });
});
