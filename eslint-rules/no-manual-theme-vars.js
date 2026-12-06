/**
 * A vendored, standalone ESLint rule: the theme's `--ai-*` CSS variables are
 * written by `<ThemeProvider>` from the theme state, never by app code. It
 * flags an `--ai-*` key in a `style={{ ... }}` object on a raw element or a
 * custom component, and `setProperty('--ai-...', ...)` calls. Zero imports,
 * no TypeScript dependency: plain ESTree/JSX nodes only, the same bar as
 * `no-unexplained-zindex.js`.
 *
 * Why it exists: a variable assigned by hand is overwritten the next time the
 * provider recomputes (a Theme Editor change, dark mode, a subtheme), or it
 * wins over the theme where it is set and the app silently stops following
 * it. The supported routes are the theme parameters (`useTheme()`, the Theme
 * Editor) and a component's `overrides` prop. Reading a variable
 * (`getPropertyValue`, `var(--ai-*)`), and your own `--my-*` variables, are
 * fine.
 *
 * Scope: a static `'--ai-...'` key in an object literal written directly in
 * `style` on a lower-case element or a custom component (imported from
 * anywhere but '#toolcrib', or declared in the file; a capitalised name with
 * no import or declaration is not checked, and toolkit components take no
 * `style`), and a call whose callee ends in `.setProperty` with a static
 * first argument starting `--ai-`. An object literal typed `CSSProperties`
 * (annotation, `satisfies` or `as`, under a TypeScript parser) is checked the
 * same way, wherever it is declared. A name built at run time, or a style
 * object built elsewhere and passed by name, is out of reach.
 */

const MESSAGE = key =>
  `${key} is a theme variable that <ThemeProvider> writes from the theme state; setting it by hand is overwritten or shadows the theme. Change it through the theme (useTheme() parameters, the Theme Editor) or a component's overrides prop, and read it with var(--ai-*).`;

/** The static string of a node, if it has one. */
function staticString(node) {
  if (!node) return undefined;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0 && node.quasis.length === 1) return node.quasis[0].value.cooked;
  return undefined;
}

/** @type {import('eslint').Rule.RuleModule} */
export const noManualThemeVars = {
  meta: {
    type: 'problem',
    docs: {
      description: "The theme's --ai-* CSS variables are written by the theme, not set by hand in style objects or with setProperty.",
    },
    schema: [],
  },
  create(context) {
    const sourceCode = context.sourceCode ?? context.getSourceCode();

    function originOf(name, node) {
      let scope = sourceCode.getScope ? sourceCode.getScope(node) : null;
      while (scope) {
        const variable = scope.set && scope.set.get(name);
        if (variable) {
          const def = variable.defs && variable.defs[0];
          if (!def) return 'unknown';
          if (def.type === 'ImportBinding') {
            const src = def.parent && def.parent.source && def.parent.source.value;
            return typeof src === 'string' && (src === '#toolcrib' || src.startsWith('#toolcrib/')) ? 'toolkit' : 'custom';
          }
          return 'custom';
        }
        scope = scope.upper;
      }
      return 'unknown';
    }

    function isChecked(opening) {
      const n = opening.name;
      if (n.type === 'JSXIdentifier') {
        if (n.name[0] === n.name[0].toLowerCase()) return true;
        return originOf(n.name, opening) === 'custom';
      }
      if (n.type === 'JSXMemberExpression') {
        let root = n;
        while (root.type === 'JSXMemberExpression') root = root.object;
        return root.type === 'JSXIdentifier' && originOf(root.name, opening) === 'custom';
      }
      return false;
    }

    function checkObject(expr) {
      for (const prop of expr.properties) {
        if (prop.type !== 'Property' || prop.computed) continue;
        const key = prop.key.type === 'Literal' ? staticString(prop.key) : undefined;
        if (key && key.startsWith('--ai-')) context.report({ node: prop.key, message: MESSAGE(key) });
      }
    }

    /** `X` or `a.X` of a type reference: is it `CSSProperties`? (Same as no-literal-style-values.) */
    function isCssPropertiesType(t) {
      if (!t || t.type !== 'TSTypeReference') return false;
      const n = t.typeName;
      return (n.type === 'Identifier' && n.name === 'CSSProperties') ||
        (n.type === 'TSQualifiedName' && n.right.name === 'CSSProperties');
    }

    return {
      JSXAttribute(node) {
        if (!node.name || node.name.name !== 'style') return;
        const opening = node.parent;
        if (!opening || opening.type !== 'JSXOpeningElement' || !isChecked(opening)) return;
        const expr = node.value && node.value.type === 'JSXExpressionContainer' ? node.value.expression : null;
        if (!expr || expr.type !== 'ObjectExpression') return;
        checkObject(expr);
      },
      // Type nodes exist only under a TypeScript parser; under espree these never fire.
      VariableDeclarator(node) {
        const ann = node.id && node.id.typeAnnotation && node.id.typeAnnotation.typeAnnotation;
        if (node.init && node.init.type === 'ObjectExpression' && isCssPropertiesType(ann)) checkObject(node.init);
      },
      TSSatisfiesExpression(node) {
        if (node.expression.type === 'ObjectExpression' && isCssPropertiesType(node.typeAnnotation)) checkObject(node.expression);
      },
      TSAsExpression(node) {
        if (node.expression.type === 'ObjectExpression' && isCssPropertiesType(node.typeAnnotation)) checkObject(node.expression);
      },
      CallExpression(node) {
        const callee = node.callee;
        if (callee.type !== 'MemberExpression' || callee.computed || callee.property.type !== 'Identifier' || callee.property.name !== 'setProperty') return;
        const name = staticString(node.arguments[0]);
        if (name && name.startsWith('--ai-')) context.report({ node: node.arguments[0], message: MESSAGE(name) });
      },
    };
  },
};
