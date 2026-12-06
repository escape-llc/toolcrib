/**
 * A vendored, standalone ESLint rule: a component's own props type must not
 * offer `style` or `className`. Toolcrib's components hold that contract
 * themselves (`StyleFree`), and a custom component that offers them gives
 * every caller a way to step outside the theme. It flags a `style`/`className`
 * member of an interface or type literal whose name ends in `Props`. Zero
 * imports, no TypeScript dependency: it matches TypeScript ESTree nodes by
 * their `type` string only, so under a plain JavaScript parser (no type
 * nodes) it never fires.
 *
 * Why it exists: appearance belongs to the theme and to a component's own
 * props (`variant`, `size`, `overrides`). A free `style`/`className` prop
 * lets a caller paint over the theme with a literal, which then drifts from
 * the Theme Editor, dark mode and subthemes with nothing to say so.
 *
 * Scope: a member named `style` or `className` (identifier or quoted key)
 * directly in an `interface XProps { ... }` or `type XProps = { ... }`.
 * Out of reach: a props type that gets them by `extends`/intersection of a
 * type like `HTMLAttributes` or `ComponentProps` (the members aren't written
 * in this file), nested object types, and names that don't end in `Props`.
 */

const MESSAGE = name =>
  `${name} lets callers step outside the theme. Offer a typed prop (variant, size, ...) or an overrides prop instead, and take values from the theme's --ai-* variables.`;

const BANNED = new Set(['style', 'className']);

function memberName(member) {
  if (member.type !== 'TSPropertySignature' || member.computed) return undefined;
  if (member.key.type === 'Identifier') return member.key.name;
  if (member.key.type === 'Literal' && typeof member.key.value === 'string') return member.key.value;
  return undefined;
}

/** @type {import('eslint').Rule.RuleModule} */
export const noStylePropsOnComponents = {
  meta: {
    type: 'suggestion',
    docs: {
      description: "A component's props type (a name ending in Props) must not offer style or className.",
    },
    schema: [],
  },
  create(context) {
    function check(typeName, members) {
      if (!/Props$/.test(typeName)) return;
      for (const member of members) {
        const name = memberName(member);
        if (name && BANNED.has(name)) context.report({ node: member, message: MESSAGE(`${typeName}.${name}`) });
      }
    }
    return {
      TSInterfaceDeclaration(node) {
        check(node.id.name, node.body.body);
      },
      TSTypeAliasDeclaration(node) {
        if (node.typeAnnotation && node.typeAnnotation.type === 'TSTypeLiteral') check(node.id.name, node.typeAnnotation.members);
      },
    };
  },
};
