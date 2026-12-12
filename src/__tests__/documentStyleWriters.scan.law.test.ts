/**
 * Issue #1303, law T73 (N3): no code in `src` other than the writer module
 * writes document CSS.
 *
 * Oracle: the owner ruling on #1303 ("organize how things get initialized")
 * and contract C4 with amendment 1, which lists the forms: JSX `<style>`,
 * `createElement('style')`, `insertRule`, `adoptedStyleSheets`, and
 * `setProperty` on `documentElement`. `injectGlobalStyle` and
 * `upsertGlobalStyle` have no caller outside the writer.
 *
 * API designed by this test: the writer module is `src/theme/styleWriter.tsx`.
 * The scanner is written here, over the TypeScript AST, independently of the
 * lint rule (`eslint-rules/no-raw-style-writes.js`), and proven on seeded
 * counter-examples.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { loadTs, srcFiles, rel, type TsApi } from './testUtils/ladderScan';

const ts = loadTs();
const WRITER = 'theme/styleWriter.tsx';

type Kind = 'jsx-style' | 'create-style' | 'insert-rule' | 'adopted-sheets' | 'root-set-property' | 'legacy-writer';

function scan(api: TsApi, text: string, fileName = 'x.tsx'): Kind[] {
  const sf = api.createSourceFile(fileName, text, api.ScriptTarget.Latest, true, /\.tsx$/.test(fileName) ? api.ScriptKind.TSX : api.ScriptKind.TS);
  const K = api.SyntaxKind;
  const hits: Kind[] = [];
  // Names bound to some `X.documentElement` in this file.
  const rootAliases = new Set<string>();
  const isDocumentElement = (n: any): boolean =>
    (n.kind === K.PropertyAccessExpression && n.name.text === 'documentElement') ||
    (n.kind === K.Identifier && rootAliases.has(n.text));
  const calleeName = (c: any): string | null =>
    c.kind === K.Identifier ? c.text : c.kind === K.PropertyAccessExpression ? c.name.text : null;
  const collect = (n: any) => {
    if (n.kind === K.VariableDeclaration && n.name.kind === K.Identifier && n.initializer && isDocumentElement(n.initializer)) {
      rootAliases.add(n.name.text);
    }
    api.forEachChild(n, collect);
  };
  collect(sf);
  const visit = (n: any) => {
    if ((n.kind === K.JsxOpeningElement || n.kind === K.JsxSelfClosingElement) && n.tagName.getText(sf) === 'style') {
      hits.push('jsx-style');
    } else if (n.kind === K.CallExpression) {
      const c = n.expression;
      const name = calleeName(c);
      const first = n.arguments[0];
      const literal = first && (first.kind === K.StringLiteral || first.kind === K.NoSubstitutionTemplateLiteral) ? first.text : null;
      if (name === 'createElement' && literal === 'style') hits.push('create-style');
      if (name === 'insertRule') hits.push('insert-rule');
      if (name === 'injectGlobalStyle' || name === 'upsertGlobalStyle') hits.push('legacy-writer');
      if (name === 'push' && c.expression?.kind === K.PropertyAccessExpression && c.expression.name.text === 'adoptedStyleSheets') {
        hits.push('adopted-sheets');
      }
      if (
        name === 'setProperty' &&
        c.expression?.kind === K.PropertyAccessExpression &&
        c.expression.name.text === 'style' &&
        isDocumentElement(c.expression.expression)
      ) {
        hits.push('root-set-property');
      }
    } else if (n.kind === K.BinaryExpression && n.operatorToken.kind === K.EqualsToken) {
      if (n.left.kind === K.PropertyAccessExpression && n.left.name.text === 'adoptedStyleSheets') hits.push('adopted-sheets');
    }
    api.forEachChild(n, visit);
  };
  visit(sf);
  return hits;
}

describe('T73 on the real source: only the writer module writes document CSS', () => {
  const files = srcFiles();

  it('the scanned set covers theme and components', () => {
    const rels = files.map(rel);
    expect(rels).toContain('theme/themeContext.tsx');
    expect(rels.filter(f => f.startsWith('components/')).length).toBeGreaterThanOrEqual(100);
  });

  it('the writer module exists', () => {
    expect(files.map(rel)).toContain(WRITER);
  });

  it('no other file renders or creates a style element, inserts rules, adopts sheets or sets a root property', () => {
    const offenders = files
      .filter(f => rel(f) !== WRITER)
      .flatMap(f => scan(ts, fs.readFileSync(f, 'utf8'), f).map(kind => `${rel(f)}: ${kind}`));
    expect(offenders).toEqual([]);
  });
});

describe('T73 scanner self-tests', () => {
  it.each([
    ['const a = <style>{css}</style>;', 'jsx-style'],
    ['const a = <style nonce={n} />;', 'jsx-style'],
    ["document.createElement('style');", 'create-style'],
    ["createElement('style', { nonce }, css);", 'create-style'],
    ["React.createElement('style');", 'create-style'],
    ['sheet.insertRule(rule, 0);', 'insert-rule'],
    ['document.adoptedStyleSheets = [sheet];', 'adopted-sheets'],
    ['doc.adoptedStyleSheets.push(sheet);', 'adopted-sheets'],
    ["document.documentElement.style.setProperty('--a', v);", 'root-set-property'],
    ['const root = (doc ?? document).documentElement; root.style.setProperty(k, v);', 'root-set-property'],
    ["injectGlobalStyle('id', css);", 'legacy-writer'],
  ])('finds %s', (code, kind) => {
    expect(scan(ts, code)).toContain(kind);
  });

  it.each([
    "el.style.setProperty('--a', v);",
    "document.createElement('div');",
    'const a = <div style={{ color }} />;',
    "doc.querySelector('style');",
    "// document.createElement('style')\nconst s = '<style>';",
  ])('leaves %s alone', code => {
    expect(scan(ts, code)).toEqual([]);
  });
});
