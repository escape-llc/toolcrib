/**
 * A vendored, standalone ESLint rule: observe through toolcrib's hooks, not
 * hand-rolled observers. It flags `new ResizeObserver(...)`,
 * `new MutationObserver(...)`, `new IntersectionObserver(...)`, a
 * `addEventListener('resize', ...)` call and an `onresize` assignment, and
 * names the toolcrib hook to use instead. Zero imports, no TypeScript
 * dependency: plain ESTree nodes only, the same bar as
 * `no-unexplained-zindex.js`.
 *
 * Why it exists: the hooks bring cleanup on unmount, server-side-render
 * safety, creation on first use rather than at import, and one source the
 * Theme Editor and analytics can see; a shared `ResizeObserver` is also
 * cheaper than one per component.
 *
 * Scope (what it reports):
 *   (a) `new X(...)` where X is an identifier, or a non-computed member
 *       (`window.X`, `win.X`), named ResizeObserver, MutationObserver or
 *       IntersectionObserver;
 *   (b) a call to `addEventListener` (bare, or a non-computed member,
 *       optional chaining included) whose first argument is the string
 *       'resize' (a literal, or a template literal with no expressions);
 *   (c) an assignment whose left side is a non-computed member `onresize`.
 * Known gaps: computed members, an aliased constructor
 * (`const O = win.ResizeObserver; new O()`), a dynamic event name.
 */

const OBSERVER_MESSAGES = {
  ResizeObserver:
    'Do not create your own ResizeObserver: use useAdaptiveSize (shared instance, cleanup on unmount, SSR-safe). A justified exception needs a disable comment saying why.',
  MutationObserver:
    'Do not create your own MutationObserver: use useMutationObserver (shared instance, cleanup on unmount, SSR-safe). A justified exception needs a disable comment saying why.',
  IntersectionObserver:
    'Do not create your own IntersectionObserver: use useInView (shared instance per options set, cleanup on unmount, SSR-safe). A justified exception needs a disable comment saying why.',
};

const LISTENER_MESSAGE =
  'Do not listen for resize yourself: use CSS first (a media or container query), then useViewportSize for the window size, or useAdaptiveSize for an element. A justified exception needs a disable comment saying why.';

/** The name a callee ends in: an Identifier, or a non-computed member's property. Otherwise null. */
function calleeName(callee) {
  if (!callee) return null;
  if (callee.type === 'Identifier') return callee.name;
  if (callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier') {
    return callee.property.name;
  }
  return null;
}

/** True for the string 'resize' as a literal, or a template literal with no expressions. */
function isResizeString(node) {
  if (!node) return false;
  if (node.type === 'Literal') return node.value === 'resize';
  if (node.type === 'TemplateLiteral') {
    return node.expressions.length === 0 && node.quasis.length === 1 && node.quasis[0].value.cooked === 'resize';
  }
  return false;
}

/** @type {import('eslint').Rule.RuleModule} */
export const noRawObserver = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Observe through toolcrib hooks (useAdaptiveSize, useMutationObserver, useInView, useViewportSize), not hand-rolled observers or resize listeners.',
    },
    schema: [],
  },
  create(context) {
    return {
      NewExpression(node) {
        const name = calleeName(node.callee);
        if (name && Object.prototype.hasOwnProperty.call(OBSERVER_MESSAGES, name)) {
          context.report({ node, message: OBSERVER_MESSAGES[name] });
        }
      },
      CallExpression(node) {
        if (calleeName(node.callee) === 'addEventListener' && isResizeString(node.arguments[0])) {
          context.report({ node, message: LISTENER_MESSAGE });
        }
      },
      AssignmentExpression(node) {
        const left = node.left;
        if (
          node.operator === '=' &&
          left.type === 'MemberExpression' &&
          !left.computed &&
          left.property.type === 'Identifier' &&
          left.property.name === 'onresize'
        ) {
          context.report({ node, message: LISTENER_MESSAGE });
        }
      },
    };
  },
};
