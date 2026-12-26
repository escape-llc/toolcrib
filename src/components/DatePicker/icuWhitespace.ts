/**
 * Node and browser ICU data disagree on the space inside formatted dates and times (U+0020, U+00A0 or U+202F),
 * so a string React Aria builds from `Intl` output differs between server and client and fails hydration (#1305,
 * #1351). This collapses all three to one fixed non-collapsing space, so both sides render the same text.
 */
export function normalizeIcuWhitespace(text: string): string {
  return text.replace(/[\u0020\u00A0\u202F]/g, '\u00A0');
}
