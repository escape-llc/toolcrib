/**
 * The shape of the root sheet (#1308 A10): one `:where(:root)` rule of declarations, then `@media` blocks, each
 * holding one `:where(:root)` rule. Written from the contract (A2 as restated by A10); the factor queries are
 * literals here (Media Queries: viewport tiers and reduced motion).
 */
const MEDIA_LINE = /^@media (?:\(min-width: \d+px\)|\(prefers-reduced-motion: reduce\)) \{$/;

/**
 * Every declaration line of a root sheet, re-indented to two spaces. Throws on any other line, so a value that
 * closed a rule, opened one or smuggled a line in cannot pass unseen.
 */
export function rootSheetDeclarationLines(css: string): string[] {
  const lines = css.split('\n');
  const out: string[] = [];
  let i = 0;
  const fail = (what: string): never => {
    throw new Error(`root sheet line ${i + 1}: expected ${what}, got ${JSON.stringify(lines[i])}`);
  };
  const expectLine = (line: string) => {
    if (lines[i] !== line) fail(JSON.stringify(line));
    i++;
  };
  const declarations = (indent: string, close: string) => {
    for (; lines[i] !== close; i++) {
      if (lines[i] === undefined || !lines[i].startsWith(indent)) fail(`a declaration or ${JSON.stringify(close)}`);
      out.push(`  ${lines[i].slice(indent.length)}`);
    }
    i++;
  };
  expectLine(':where(:root) {');
  declarations('  ', '}');
  while (i < lines.length) {
    if (!MEDIA_LINE.test(lines[i])) fail('an @media line');
    i++;
    expectLine('  :where(:root) {');
    declarations('    ', '  }');
    expectLine('}');
  }
  if (out.length === 0) throw new Error('root sheet has no declaration');
  return out;
}
