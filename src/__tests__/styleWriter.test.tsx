// The writer module's create, replace and remove behaviour (#1303 contract
// amendment 1, C4). These were injectGlobalStyle's tests; the writer replaced
// that module, and one behaviour changed with the contract: a component sheet
// written to a document now has its text replaced when it changes.
import { describe, it, expect, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { ComponentSheet, ProviderSheets } from '../theme/styleWriter';
import { NonceContext } from '../theme/nonceContext';
import { TargetDocumentContext } from '../theme/targetDocumentContext';

const otherDocument = () => document.implementation.createHTMLDocument('other');

describe('ComponentSheet written to a document', () => {
  /** A nonce or a targetDocument is what makes a component sheet go to the head. */
  const sheet = (id: string, css: string, nonce = 'n') => (
    <NonceContext.Provider value={nonce}>
      <ComponentSheet id={id} css={css} />
    </NonceContext.Provider>
  );

  it('creates a <style> tag with the given id and CSS text', () => {
    render(sheet('test-inject-1', '.foo { color: red; }'));
    const el = document.getElementById('test-inject-1');
    expect(el?.tagName).toBe('STYLE');
    expect(el?.parentElement).toBe(document.head);
    expect(el?.textContent).toBe('.foo { color: red; }');
  });

  it('a second sheet with the same id and text adds no element', () => {
    render(
      <>
        {sheet('test-inject-2', '.foo { color: red; }')}
        {sheet('test-inject-2', '.foo { color: red; }')}
      </>
    );
    const els = document.querySelectorAll('#test-inject-2');
    expect(els).toHaveLength(1);
    expect(els[0].textContent).toBe('.foo { color: red; }');
  });

  it('sets nonce via the IDL property', () => {
    render(sheet('test-inject-3', '.foo {}', 'abc123'));
    expect((document.getElementById('test-inject-3') as HTMLStyleElement).nonce).toBe('abc123');
  });

  it('writes into a custom targetDocument instead of the global document', () => {
    const other = otherDocument();
    render(
      <TargetDocumentContext.Provider value={other}>
        <ComponentSheet id="test-inject-other" css=".foo {}" />
      </TargetDocumentContext.Provider>
    );
    expect(other.getElementById('test-inject-other')).not.toBeNull();
    expect(document.getElementById('test-inject-other')).toBeNull();
  });

  it("updates an existing tag's content in place when the text for an id changes", () => {
    const view = render(sheet('test-upsert-3', '.bar { color: green; }'));
    const el = document.getElementById('test-upsert-3');
    view.rerender(sheet('test-upsert-3', '.bar { color: purple; }'));
    const els = document.querySelectorAll('#test-upsert-3');
    expect(els).toHaveLength(1);
    expect(els[0]).toBe(el);
    expect(els[0].textContent).toBe('.bar { color: purple; }');
  });

  it('does not rewrite the text when the new CSS is identical', () => {
    const view = render(sheet('test-upsert-4', '.bar { color: green; }'));
    const textNode = document.getElementById('test-upsert-4')!.firstChild;
    // A new nonce value reruns the write with the same text.
    view.rerender(sheet('test-upsert-4', '.bar { color: green; }', 'n2'));
    expect(document.getElementById('test-upsert-4')!.firstChild).toBe(textNode);
  });
});

describe('ProviderSheets removal in a targetDocument', () => {
  let other: Document;
  const sheets = (css: string | null) => (
    <ProviderSheets sheets={[{ id: 'test-remove-1', css }]} targetDocument={other} nonce={undefined} />
  );
  afterEach(() => other.head.replaceChildren());

  it('removes a previously written tag when its text becomes null', () => {
    other = otherDocument();
    const view = render(sheets('.baz {}'));
    expect(other.getElementById('test-remove-1')).not.toBeNull();
    view.rerender(sheets(null));
    expect(other.getElementById('test-remove-1')).toBeNull();
  });

  it('is a no-op when no tag with that id exists', () => {
    other = otherDocument();
    expect(() => render(sheets(null))).not.toThrow();
    expect(other.getElementById('test-remove-1')).toBeNull();
  });
});
