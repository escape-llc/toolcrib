/**
 * A vendored, standalone ESLint rule: dark mode is a theme parameter, not
 * something app code re-derives from the operating system. It flags any
 * string that contains `prefers-color-scheme`. Zero imports, no TypeScript
 * dependency: plain ESTree nodes only, the same bar as
 * `no-unexplained-zindex.js`.
 *
 * Why it exists: the theme owns dark mode (`useTheme().parameters.isDarkMode`,
 * with `toggleDarkMode`/`setDarkMode`, and the Theme Editor). Code that asks
 * the browser separately gets a second, unrelated answer: the app is dark
 * because the OS is while the theme says light, or the reverse, and its own
 * colors disagree with every themed component beside them. Other media
 * queries (`prefers-reduced-motion`, `prefers-contrast`, widths) are fine.
 *
 * Scope: string literals and the static text of template literals (including
 * a JSX attribute string). A query assembled at run time, or in a `.css`
 * file or `<style>` block, is out of reach.
 */

const NEEDLE = 'prefers-color-scheme';
const MESSAGE =
  'prefers-color-scheme re-derives dark mode from the OS instead of the theme, so it can disagree with every themed component. Read useTheme().parameters.isDarkMode (and set it with toggleDarkMode/setDarkMode or the Theme Editor).';

/** @type {import('eslint').Rule.RuleModule} */
export const noColorSchemeSniffing = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Dark mode comes from the theme (isDarkMode), not from a prefers-color-scheme query.',
    },
    schema: [],
  },
  create(context) {
    return {
      Literal(node) {
        if (typeof node.value === 'string' && node.value.includes(NEEDLE)) context.report({ node, message: MESSAGE });
      },
      TemplateElement(node) {
        const text = node.value.cooked ?? node.value.raw;
        if (typeof text === 'string' && text.includes(NEEDLE)) context.report({ node, message: MESSAGE });
      },
    };
  },
};
