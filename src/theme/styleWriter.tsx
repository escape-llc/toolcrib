'use client';

// The one place toolkit CSS reaches a document (#1303). Every other file in
// src/ hands its CSS text to one of the two components here; a lint rule in
// this repository rejects a `<style>` element or a `<html>` property write
// anywhere else.
//
//  - <ProviderSheets>: ThemeProvider's own sheets, rendered as elements before
//    its children, so they are in server HTML. With a `targetDocument` they are
//    written into that document and nothing is rendered.
//  - <ComponentSheet>: one component's sheet. React hoists and dedupes it
//    (`<style href precedence>`); with a `nonce` or a `targetDocument` it is
//    written into the document's head instead, once per id.
//
// Both write from an insertion effect or earlier, so every sheet is in the
// document before any layout effect below them runs.

import { memo, useInsertionEffect, useLayoutEffect, useRef } from 'react';
import { useNonce } from './nonceContext';
import { useTargetDocument } from './targetDocumentContext';

/** A sheet of `ThemeProvider`'s; `css: null` means there is no such sheet right now. */
export interface ProviderSheet {
  id: string;
  css: string | null;
}

/**
 * Puts `css` in the element `id` of `doc`'s head: created on the first write,
 * its text replaced when it changes, removed for `null`. The nonce goes on as
 * the IDL property before insertion, which is what CSP checks.
 */
function writeStyle(doc: Document, id: string, css: string | null, nonce: string | undefined): void {
  const existing = doc.getElementById(id);
  if (css === null) {
    existing?.remove();
    return;
  }
  if (existing) {
    if (existing.textContent !== css) existing.textContent = css;
    return;
  }
  const style = doc.createElement('style');
  style.id = id;
  if (nonce) style.nonce = nonce;
  style.textContent = css;
  doc.head.appendChild(style);
}

// memo: React 19 assigns innerHTML again for every new `dangerouslySetInnerHTML`
// object, which would re-parse every sheet on each provider render.
const RenderedSheet = /* @__PURE__ */ memo(function RenderedSheet({ id, css, nonce }: { id: string; css: string; nonce: string | undefined }) {
  const ref = useRef<HTMLStyleElement>(null);
  // On a hydration mismatch React keeps the server's text and attributes, so
  // the client's are assigned here. The id too: when the client renders one
  // sheet fewer than the server (no responsive tier), React pairs elements by
  // position, and each later element still carries its predecessor's id.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (element.id !== id) element.id = id;
    if (element.textContent !== css) element.textContent = css;
  }, [id, css]);
  return <style ref={ref} id={id} nonce={nonce} dangerouslySetInnerHTML={{ __html: css }} />;
});

export function ProviderSheets({
  sheets,
  targetDocument,
  nonce,
}: {
  sheets: readonly ProviderSheet[];
  targetDocument: Document | undefined;
  nonce: string | undefined;
}) {
  // An empty string is no nonce.
  const usedNonce = nonce || undefined;
  useInsertionEffect(() => {
    if (!targetDocument) return;
    for (const { id, css } of sheets) writeStyle(targetDocument, id, css, usedNonce);
  }, [sheets, targetDocument, usedNonce]);

  if (targetDocument) return null;
  return (
    <>
      {sheets.map(({ id, css }) => (css === null ? null : <RenderedSheet key={id} id={id} css={css} nonce={usedNonce} />))}
    </>
  );
}

/**
 * A component's own sheet. `css` must be constant for an `id`: React keeps the
 * first text it hoisted under an `href`.
 */
export function ComponentSheet({ id, css }: { id: string; css: string }) {
  const targetDocument = useTargetDocument();
  const nonce = useNonce() || undefined;
  // React cannot put a nonce on a hoisted sheet, nor hoist into another document.
  const written = targetDocument !== undefined || nonce !== undefined;
  useInsertionEffect(() => {
    if (written) writeStyle(targetDocument ?? document, id, css, nonce);
  }, [written, targetDocument, id, css, nonce]);

  if (written) return null;
  return (
    <style href={id} precedence="toolcrib">
      {css}
    </style>
  );
}
