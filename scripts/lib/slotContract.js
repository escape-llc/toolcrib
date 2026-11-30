/**
 * The slot contract for a manifest component (#1033): how `Card.Header`-style
 * slots are declared, discovered and kept honest.
 *
 *   export const Card: React.FC<CardProps> & { Header: React.FC<CardHeaderProps> } =
 *     /* @__PURE__ *\/ Object.assign(CardRoot, {
 *       Header: /* @__PURE__ *\/ Object.assign(CardHeader, { displayName: 'Card.Header' }),
 *       displayName: 'Card',
 *     });
 *
 * - The type annotation is the source of truth for which slots exist.
 * - The `Object.assign` object is cross-checked against it: `tsc` catches an
 *   annotated slot that isn't attached, but not an attached slot that isn't
 *   annotated (it would silently be missing from the manifest).
 * - Top-level `Card.Header = ...` / `Card.displayName = ...` statements are
 *   rejected: a statement like that is a module-scope side effect, so a
 *   bundler must keep the component even when nothing uses it. Every
 *   `Object.assign` needs a leading `/* @__PURE__ *\/` for the same reason,
 *   including nested slot calls (an unannotated inner call survives even
 *   when the outer one is dropped).
 *
 * Self-contained (only imports `typescript`) so it can be unit-tested under
 * Vitest, unlike extract.js, whose `import.meta.url` ROOT resolution throws
 * there.
 */
import ts from 'typescript';

const DISPLAY_NAME = 'displayName';

/** Slot names declared by a `React.FC<P> & { Header: ...; ... }` annotation, in order, excluding `displayName`. */
export function annotationSlotNames(typeNode) {
  const names = [];
  if (!typeNode || !ts.isIntersectionTypeNode(typeNode)) return names;
  for (const part of typeNode.types) {
    if (!ts.isTypeLiteralNode(part)) continue;
    for (const member of part.members) {
      if (!ts.isPropertySignature(member) || !ts.isIdentifier(member.name)) continue;
      if (member.name.text === DISPLAY_NAME) continue;
      names.push(member.name.text);
    }
  }
  return names;
}

function unwrap(expr) {
  while (expr && (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isSatisfiesExpression(expr))) {
    expr = expr.expression;
  }
  return expr;
}

export function isObjectAssignCall(node) {
  return (
    !!node &&
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.expression.getText() === 'Object' &&
    node.expression.name.text === 'assign'
  );
}

const WRAPPER_CALLS = new Set(['forwardRef', 'memo']);

function wrapperCallName(node) {
  const callee = node.expression;
  if (ts.isIdentifier(callee)) return callee.text;
  if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && callee.expression.text === 'React') {
    return callee.name.text;
  }
  return null;
}

/** `forwardRef(...)`, `memo(...)`, `React.forwardRef(...)` or `React.memo(...)`. */
export function isWrapperCall(node) {
  return !!node && ts.isCallExpression(node) && WRAPPER_CALLS.has(wrapperCallName(node));
}

function hasPureAnnotation(sourceFile, node) {
  // A comment on the same line as the preceding token (`= /* @__PURE__ */ Object.assign(`)
  // counts as that token's trailing comment, not this node's leading one;
  // one on its own line is the reverse. Accept either.
  const ranges = [
    ...(ts.getLeadingCommentRanges(sourceFile.text, node.pos) ?? []),
    ...(ts.getTrailingCommentRanges(sourceFile.text, node.pos) ?? []),
  ];
  return ranges.some((r) => /[@#]__PURE__/.test(sourceFile.text.slice(r.pos, r.end)));
}

/**
 * The slots attached by a component's `Object.assign(Root, { ... })`
 * initializer: `Map<slotName, valueExpression>` (displayName excluded), or
 * null when the initializer isn't an `Object.assign` with an object literal.
 */
export function attachedSlots(initializer) {
  const call = unwrap(initializer);
  if (!isObjectAssignCall(call)) return null;
  const obj = unwrap(call.arguments[1]);
  if (!obj || !ts.isObjectLiteralExpression(obj)) return null;
  const slots = new Map();
  for (const prop of obj.properties) {
    if (ts.isShorthandPropertyAssignment(prop)) slots.set(prop.name.text, prop.name);
    else if (ts.isPropertyAssignment(prop) && (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name))) {
      slots.set(prop.name.text, prop.initializer);
    } else {
      throw new Error(`unsupported member in an Object.assign slot object: ${prop.getText()}`);
    }
  }
  slots.delete(DISPLAY_NAME);
  return slots;
}

/** Root identifier of `Card.Header.displayName`-style left-hand sides, or null. */
function rootIdentifier(expr) {
  while (ts.isPropertyAccessExpression(expr)) expr = expr.expression;
  return ts.isIdentifier(expr) ? expr.text : null;
}

/**
 * Throws if a manifest component breaks the slot contract. `decl` is
 * `{ name, type, initializer }` (the variable declaration's annotation and
 * initializer; both undefined for a plain `export function`).
 */
export function checkSlotContract(sourceFile, decl) {
  const { name, type, initializer } = decl;
  const where = `${name} (${sourceFile.fileName})`;
  const annotated = annotationSlotNames(type);

  // (b) no top-level `Name.X = ...` statements
  for (const node of sourceFile.statements) {
    if (!ts.isExpressionStatement(node)) continue;
    const expr = node.expression;
    if (
      ts.isBinaryExpression(expr) &&
      expr.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(expr.left) &&
      rootIdentifier(expr.left) === name
    ) {
      throw new Error(
        `${where}: top-level statement \`${expr.left.getText()} = ...\` is a module-scope side effect that stops the ` +
          `component tree-shaking. Attach slots and displayName through ` +
          `\`export const ${name}: <annotation> = /* @__PURE__ */ Object.assign(Root, { ..., displayName })\` (#1033).`
      );
    }
  }

  // (c) every Object.assign inside the initializer is annotated pure
  if (initializer) {
    (function visit(node) {
      if (isObjectAssignCall(node) && !hasPureAnnotation(sourceFile, node)) {
        throw new Error(
          `${where}: \`${node.getText().slice(0, 60).replace(/\s+/g, ' ')}...\` is an Object.assign without a leading ` +
            `/* @__PURE__ */. Without it a bundler must keep the call, and the component, even when unused (#1033). ` +
            `Nested slot Object.assign calls need their own.`
        );
      }
      ts.forEachChild(node, visit);
    })(initializer);

    // (c2) every module-scope forwardRef/memo call in the initializer is annotated
    // pure too: the outer Object.assign being pure drops the whole expression only
    // when nothing else keeps the inner call alive, and the bundler can't prove
    // forwardRef/memo side-effect free (#1058). Function bodies are skipped: a call
    // there runs at render time, not at import.
    (function visit(node) {
      if (ts.isFunctionLike(node)) return;
      if (isWrapperCall(node) && !hasPureAnnotation(sourceFile, node)) {
        throw new Error(
          `${where}: \`${node.getText().slice(0, 60).replace(/\s+/g, ' ')}...\` is a ${wrapperCallName(node)} call without a ` +
            `leading /* @__PURE__ */. Without it a bundler must keep the call, and the component, even when unused (#1058).`
        );
      }
      ts.forEachChild(node, visit);
    })(initializer);
  }

  // (a) annotation <-> Object.assign object
  if (annotated.length === 0 && !initializer) return;
  const attached = attachedSlots(initializer);
  if (!attached) {
    if (annotated.length > 0) {
      throw new Error(
        `${where}: annotation declares slots (${annotated.join(', ')}) but the value isn't ` +
          `\`Object.assign(Root, { ... })\` with an object literal.`
      );
    }
    return;
  }
  const missing = annotated.filter((s) => !attached.has(s));
  const extra = [...attached.keys()].filter((s) => !annotated.includes(s));
  if (missing.length > 0 || extra.length > 0) {
    const parts = [];
    if (missing.length > 0) parts.push(`annotated but not attached by Object.assign: ${missing.join(', ')}`);
    if (extra.length > 0) parts.push(`attached by Object.assign but missing from the annotation: ${extra.join(', ')}`);
    throw new Error(`${where}: slot mismatch, ${parts.join('; ')}.`);
  }
}
