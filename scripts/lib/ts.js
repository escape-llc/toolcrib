// The generators' one door to TypeScript. TypeScript 7 dropped the classic
// Compiler API from its main export (the parser now runs in a native child
// process), so this facade keeps the classic call shapes the generators use
// (`ts.createSourceFile`, `ts.forEachChild(node, cb)`, the `ts.isXxx` guards,
// `ts.SyntaxKind`) over `typescript/sync` (parser) and `typescript/ast` (node
// guards, enums). Call sites stay as they were. Two 7.x renames are mapped
// here; a third difference is not hidden: a PropertySignature's `?` is
// `postfixToken`, not `questionToken` (a Parameter keeps `questionToken`).
import { API } from 'typescript/sync';
import * as ast from 'typescript/ast';

// The checker side, for the repo's own law tests (src/__tests__/testUtils/ladderScan.ts),
// re-exported so no test file imports `typescript` itself.
export { API, JsxEmit, ModuleKind, ModuleResolutionKind, ScriptTarget, SymbolFlags, TypeFlags } from 'typescript/sync';

let api;
function getApi() {
  if (!api) {
    api = new API({});
    process.on('exit', () => {
      try {
        api.close();
      } catch {
        /* child already gone */
      }
    });
  }
  return api;
}

const ts = {
  ...ast,
  isPropertySignature: ast.isPropertySignatureDeclaration,
  isStringLiteralLike: ast.isStringLiteralLikeNode,
  forEachChild: (node, cb) => node.forEachChild(cb),
  createSourceFile: (fileName, text, _target, _setParentNodes, scriptKind) =>
    getApi().createSourceFile(fileName, text, scriptKind ? { scriptKind } : {}).sourceFile,
};

export default ts;
