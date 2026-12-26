/**
 * Node and browser ICU data disagree on the space inside formatted dates and times (U+0020, U+00A0 or U+202F),
 * so a string React Aria builds from `Intl` output differs between server and client and fails hydration (#1305,
 * #1351). This collapses all three to one fixed non-collapsing space, so both sides render the same text.
 */
export function normalizeIcuWhitespace(text: string): string {
  return text.replace(/[\u0020\u00A0\u202F]/g, '\u00A0');
}

/**
 * Like {@link normalizeIcuWhitespace} but to an ordinary space, for text a person or a test reads as words
 * (a calendar's month heading and `aria-label`s, "March 20, 2026"), not a time's glued-on AM/PM.
 */
export function normalizeIcuToSpace(text: string): string {
  return text.replace(/[\u0020\u00A0\u202F]/g, '\u0020');
}

/** `props` with every string value of the named keys run through {@link normalizeIcuToSpace}. */
export function normalizeIcuProps<T extends object>(props: T, keys: readonly string[]): T {
  const out: Record<string, unknown> = { ...(props as Record<string, unknown>) };
  for (const key of keys) {
    const v = out[key];
    if (typeof v === 'string') out[key] = normalizeIcuToSpace(v);
  }
  return out as T;
}
