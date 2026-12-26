// Table-driven tests for ../../eslint-rules/no-style-props-on-components.js
// (issue #1189, ruling 6), run through oxlint by ./oxlintRuleTester.mjs. The
// rule works on TypeScript ESTree nodes only, so most cases parse as TypeScript;
// as plain JS the rule must be a no-op.

import { RuleTester, typescriptParser } from './oxlintRuleTester.mjs';
import { noStylePropsOnComponents } from '../../eslint-rules/no-style-props-on-components.js';

// The message points at overrides and the theme variables.
const msg = /overrides[\s\S]*--ai-|--ai-[\s\S]*overrides/;

const ts = new RuleTester({
  languageOptions: {
    parser: typescriptParser,
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

await ts.run('no-style-props-on-components', noStylePropsOnComponents, {
  valid: [
    'interface CardProps { title: string; onClose?: () => void; }',
    'type CardProps = { title: string; overrides?: Record<string, string> };',
    'interface ButtonProps { variant?: "a" | "b"; }',
    // style/className members in a type whose name does not end in Props.
    'interface Styles { style?: object; className?: string }',
    'type Theme = { style: string };',
    'interface CardOptions { className?: string }',
    'interface PropsHelper { style?: object }',
    // Names that merely contain "style" or "class".
    'interface CardProps { styleVariant?: string; classification?: string; }',
    'interface CardProps { styles?: object; classNames?: string[] }',
    // Out of reach: extends / intersection of attribute-bearing types.
    'interface CardProps extends React.HTMLAttributes<HTMLDivElement> { title: string }',
    'type CardProps = React.HTMLAttributes<HTMLDivElement> & { title: string };',
    // A non-object-literal alias.
    "type CardProps = 'a' | 'b';",
    // Nested object types are the consumer's own data, not the props type itself.
    'interface CardProps { theme: { style: string } }',
  ],
  invalid: [
    { code: 'interface CardProps { style?: React.CSSProperties }', errors: [{ message: msg }] },
    { code: 'interface CardProps { className?: string }', errors: [{ message: msg }] },
    { code: 'interface CardProps { style: object; className: string }', errors: [{ message: msg }, { message: msg }] },
    { code: 'type CardProps = { style?: React.CSSProperties };', errors: [{ message: msg }] },
    { code: 'type CardProps = { className?: string; title: string };', errors: [{ message: msg }] },
    // Name only has to end in Props.
    { code: 'interface MyCardProps { className?: string }', errors: [{ message: msg }] },
    { code: 'type InnerProps = { style: object };', errors: [{ message: msg }] },
    // Exported, and alongside legitimate members.
    { code: 'export interface PanelProps { title: string; className?: string; children?: React.ReactNode }', errors: [{ message: msg }] },
    // Quoted member keys.
    { code: "interface CardProps { 'style'?: object }", errors: [{ message: msg }] },
    // With extends, an own style member is still flagged.
    { code: 'interface CardProps extends Base { style?: object }', errors: [{ message: msg }] },
  ],
});

// As plain JS there are no type nodes: nothing to report and nothing may throw.
const js = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

await js.run('no-style-props-on-components (espree: no-op)', noStylePropsOnComponents, {
  valid: [
    'const CardProps = { style: 1, className: "a" };',
    'function Card({ style, className }) { return null; }',
    'const x = 1;',
  ],
  invalid: [],
});

console.log('no-style-props-on-components: all RuleTester cases passed');
