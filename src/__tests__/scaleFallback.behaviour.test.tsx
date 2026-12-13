/**
 * #1246 contract point 5: with a ThemeProvider, representative components paint the provider's
 * value (the same value as before the fallback was removed, because the provider's :root value
 * always won), and the declaration is the bare `var(--ai-x)`. Without a provider the declaration
 * is the same bare var and nothing is assumed.
 *
 * Oracle: the contract. The expected value of each token is what the emit function returns for
 * the default mode, compared with what the provider actually put on :root.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { z } from 'zod';
import { ThemeProvider } from '../theme/themeContext';
import { getRadiusVariables } from '../theme/radius';
import { getPaddingVariables } from '../theme/padding';
import { getMarginVariables } from '../theme/margin';
import { getShadowVariables } from '../theme/shadow';
import { Card } from '../components/Card/Card';
import { Badge } from '../components/Badge/Badge';
import { Modal } from '../components/Overlay/Modal';
import { Toolbar } from '../components/Toolbar/Toolbar';
import { Form } from '../components/Form/FormContext';
import { FormField, Input } from '../components/Form/FormComponents';
import { rootVar } from './testUtils/documentStyles';

const FALLBACKED = /var\(\s*--ai-(?:radius|padding|margin|shadow)-[A-Za-z0-9-]+\s*,/;
const BARE = /var\(--ai-(?:radius|padding|margin|shadow)-[A-Za-z0-9-]+\)/;

const DEFAULTS: Record<string, string> = {
  ...getRadiusVariables('md'),
  ...getPaddingVariables(),
  ...getMarginVariables(),
  ...getShadowVariables(),
  '--ai-radius-full': '999rem',
};

const schema = z.object({ name: z.string() });

/** One tree per representative component. Each names a bare read it must contain. */
const CASES: Array<{ name: string; tree: () => React.ReactElement; bare: string[]; ssr?: false }> = [
  { name: 'Card', tree: () => <Card><Card.Content>x</Card.Content></Card>, bare: ['--ai-radius-lg', '--ai-shadow-sm'] },
  { name: 'Badge', tree: () => <Badge>x</Badge>, bare: ['--ai-radius-full'] },
  { name: 'Modal', tree: () => <Modal isOpen><Modal.Body>x</Modal.Body></Modal>, bare: ['--ai-radius-lg', '--ai-padding-lg'], ssr: false }, // portalled: renders nothing on the server
  { name: 'Form field', tree: () => <Form id="f" schema={schema} onSubmit={() => {}}><FormField name="name" label="Name"><Input /></FormField></Form>, bare: ['--ai-margin-gap'] },
  { name: 'Toolbar', tree: () => <Toolbar><Toolbar.Left>x</Toolbar.Left></Toolbar>, bare: ['--ai-margin-gap'] },
];

afterEach(() => {
  document.documentElement.removeAttribute('style');
});

/** The markup without the style elements the provider renders in it (#1303): the law is about component reads. */
const markupOnly = (html: string) => {
  const template = document.createElement('template');
  template.innerHTML = html;
  template.content.querySelectorAll('style').forEach(style => style.remove());
  return template.innerHTML;
};

describe('under a default ThemeProvider (client)', () => {
  it.each(CASES)('$name: bare var reads, no comma-fallback, and the provider supplies each read token', ({ tree, bare }) => {
    render(<ThemeProvider>{tree()}</ThemeProvider>);
    const html = markupOnly(document.body.innerHTML);
    expect(html).not.toMatch(FALLBACKED);
    expect(html).toMatch(BARE);
    for (const token of bare) {
      expect(html, token).toContain(`var(${token})`);
      // the value those reads resolve to is the provider's, equal to the emit function's default
      expect(rootVar(token), token).toBe(DEFAULTS[token]);
    }
  });
});

const SSR_CASES = CASES.filter((c) => c.ssr !== false);

describe('under a default ThemeProvider (renderToString SSR)', () => {
  it.each(SSR_CASES)('$name: bare var reads, no comma-fallback', ({ tree, bare }) => {
    const html = markupOnly(renderToString(<ThemeProvider>{tree()}</ThemeProvider>));
    expect(html).not.toMatch(FALLBACKED);
    for (const token of bare) expect(html, token).toContain(`var(${token})`);
  });
});

describe('without a provider', () => {
  it.each(SSR_CASES)('$name: the declaration is the bare var and nothing is assumed', ({ tree, bare }) => {
    const html = renderToString(tree());
    expect(html).not.toMatch(FALLBACKED);
    for (const token of bare) expect(html, token).toContain(`var(${token})`);
  });
});
