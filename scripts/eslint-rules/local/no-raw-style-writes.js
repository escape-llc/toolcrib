// This repository's own rule (#1303, law T73); it does not ship, so it lives
// outside eslint-rules/. Toolkit CSS reaches a document through one module,
// src/theme/styleWriter.tsx: it decides server HTML or target document, the
// nonce and the once-per-id dedup. A second writer gets those wrong, so every
// other way of writing document CSS is reported.

const WRITER = /(^|\/)theme\/styleWriter\.tsx$/;

/** Wrappers that do not change which value an expression reads. */
const unwrap = node => {
  let current = node;
  while (current && ['ChainExpression', 'TSNonNullExpression', 'TSAsExpression', 'TSSatisfiesExpression'].includes(current.type)) {
    current = current.expression;
  }
  return current;
};

const propertyName = node => {
  const member = unwrap(node);
  if (member?.type !== 'MemberExpression') return undefined;
  if (!member.computed) return member.property.name;
  return member.property.type === 'Literal' ? member.property.value : undefined;
};

/** The text of a string literal or a template without substitutions. */
const staticString = node => {
  if (node?.type === 'Literal') return node.value;
  if (node?.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0].value.cooked;
  return undefined;
};

export const noRawStyleWrites = {
  meta: {
    type: 'problem',
    docs: { description: 'document CSS is written by theme/styleWriter.tsx only' },
    messages: { raw: '{{what}} writes document CSS. Use <ProviderSheets> or <ComponentSheet> from theme/styleWriter.tsx.' },
    schema: [],
  },
  create(context) {
    if (WRITER.test(context.filename.replaceAll('\\', '/'))) return {};
    const report = (node, what) => context.report({ node, messageId: 'raw', data: { what } });

    /** `x.documentElement`, or a const holding it. */
    const isDocumentElement = node => {
      const target = unwrap(node);
      if (propertyName(target) === 'documentElement') return true;
      if (target?.type !== 'Identifier') return false;
      for (let scope = context.sourceCode.getScope(target); scope; scope = scope.upper) {
        const variable = scope.set.get(target.name);
        if (!variable) continue;
        const [def] = variable.defs;
        return def?.type === 'Variable' && def.parent.kind === 'const' && propertyName(def.node.init) === 'documentElement';
      }
      return false;
    };

    return {
      JSXOpeningElement(node) {
        if (node.name.type === 'JSXIdentifier' && node.name.name === 'style') report(node, 'A <style> element');
      },
      AssignmentExpression(node) {
        if (propertyName(node.left) === 'adoptedStyleSheets') report(node, 'Assigning adoptedStyleSheets');
      },
      CallExpression(node) {
        const callee = unwrap(node.callee);
        const name = callee.type === 'Identifier' ? callee.name : propertyName(callee);
        if (name === 'createElement' && staticString(node.arguments[0]) === 'style') {
          report(node, "createElement('style')");
          return;
        }
        if (callee.type !== 'MemberExpression') return;
        if (name === 'insertRule') report(node, 'insertRule()');
        if (propertyName(callee.object) === 'adoptedStyleSheets') report(node, 'Changing adoptedStyleSheets');
        const style = unwrap(callee.object);
        if (name === 'setProperty' && propertyName(style) === 'style' && isDocumentElement(style.object)) {
          report(node, 'setProperty() on the document element');
        }
      },
    };
  },
};
