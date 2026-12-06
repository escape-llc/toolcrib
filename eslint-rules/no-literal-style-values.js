/**
 * A vendored, standalone ESLint rule for the last rung of CORE.md
 * principle 7: when code does go "off the board" with a raw element and
 * `style`, the values still come from the theme. It flags a literal color
 * (hex, `rgb()`/`hsl()`/..., a named color) or a pixel length in a raw
 * element's inline `style` object, and points at the `var(--ai-*)` family
 * to use instead. Zero imports, no TypeScript dependency: plain ESTree/JSX
 * nodes only, the same bar as `no-unexplained-zindex.js`.
 *
 * Why it exists: a literal value never follows the Theme Editor, dark mode
 * or a subtheme, so it drifts from everything around it the moment the
 * theme changes, with nothing to say so. `var(--ai-x, #fallback)` is fine:
 * the fallback only applies outside a mounted theme.
 *
 * Scope: a `style={{ ... }}` object literal written directly on an intrinsic
 * (lower-case) element or a custom component (imported from anywhere but
 * '#toolcrib', or declared in the same file; decided per file from its own
 * imports and declarations), and an object literal typed `CSSProperties`
 * (annotation or `satisfies`, under a TypeScript parser). Toolcrib
 * components take no `style` at all (a type error), a capitalised name with
 * no import or declaration is not checked, and a style object built
 * elsewhere and passed by name is out of reach of a syntactic check.
 * Beyond colors and lengths it checks font family/weight and the motion
 * properties (duration and easing). `calc()`/`color-mix()` containing a
 * `var(--ai-*)` is allowed; over only literals it is checked like the
 * literal it hides.
 */

// Color-bearing properties. Border/outline shorthands carry a color too.
const COLOR_PROPS = new Set([
  'color', 'background', 'backgroundColor', 'border', 'borderTop', 'borderRight', 'borderBottom', 'borderLeft',
  'borderColor', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'outline', 'outlineColor',
  'fill', 'stroke', 'boxShadow', 'textShadow', 'caretColor', 'accentColor', 'textDecorationColor', 'columnRuleColor',
]);

// Length properties with a theme token scale: spacing, radius, font size.
const LENGTH_PROPS = new Set([
  'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'paddingInline', 'paddingBlock',
  'paddingInlineStart', 'paddingInlineEnd', 'paddingBlockStart', 'paddingBlockEnd',
  'margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'marginInline', 'marginBlock',
  'marginInlineStart', 'marginInlineEnd', 'marginBlockStart', 'marginBlockEnd',
  'gap', 'rowGap', 'columnGap',
  'borderRadius', 'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius',
  'fontSize',
]);

// CSS named colors (plus the few keywords that aren't theme bypasses are
// handled by simply not being in this list: transparent, currentColor,
// inherit, initial, unset, none).
const NAMED_COLORS = new Set(
  ('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue ' +
    'chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey ' +
    'darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray ' +
    'darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen ' +
    'fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki ' +
    'lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen ' +
    'lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime ' +
    'limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue ' +
    'mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive ' +
    'olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum ' +
    'powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver ' +
    'skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white ' +
    'whitesmoke yellow yellowgreen').split(' ')
);

const COLOR_FUNCTION = /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
const HEX = /#[0-9a-f]{3,8}\b/i;
// The sign is part of the capture so a negative offset ('-12px') is caught too.
const PX = /(^|[^\w.-])(-?\d*\.?\d+)px\b/;

// Font and motion properties (#1189).
const FONT_FAMILY_PROPS = new Set(['fontFamily']);
const FONT_WEIGHT_PROPS = new Set(['fontWeight']);
const SHORTHAND_MOTION_PROPS = new Set(['transition', 'animation']);
const DURATION_PROPS = new Set(['transitionDuration', 'animationDuration']);
const EASING_PROPS = new Set(['transitionTimingFunction', 'animationTimingFunction']);
const CSS_WIDE = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer']);
const TIME = /(^|[^\w.-])(\d*\.?\d+)(ms|s)\b/g;
const EASING_LITERAL = /\b(ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end)\b|cubic-bezier\(|steps\(|linear\(/i;

/**
 * Removes every `var(...)` (fallback included) and `url(...)` (a path can
 * contain a color word: `url(/gold-icon.png)`) so only literal text is left
 * to inspect. A `calc()`/`color-mix()` that contains a `var(--ai-*)` is built
 * on the theme and is removed whole; the same function over only literals is
 * left in place, so what it hides is checked like any other literal.
 */
export function stripVars(value) {
  let out = '';
  let i = 0;
  while (i < value.length) {
    const fn = value.startsWith('var(', i) ? 'var(' : value.startsWith('url(', i) ? 'url(' : null;
    const wrapper = !fn && (value.startsWith('calc(', i) ? 'calc(' : value.startsWith('color-mix(', i) ? 'color-mix(' : null);
    const open = fn || wrapper;
    if (open) {
      let depth = 0;
      let j = i + open.length - 1;
      for (; j < value.length; j++) {
        if (value[j] === '(') depth++;
        else if (value[j] === ')' && --depth === 0) break;
      }
      if (fn || value.slice(i, j + 1).includes('var(--ai-')) {
        out += ' ';
        i = j + 1;
      } else {
        out += value.slice(i, i + open.length);
        i += open.length;
      }
    } else {
      out += value[i++];
    }
  }
  return out;
}

/** The first nonzero time literal (`200ms`, `0.2s`) in a value, if any. */
export function findLiteralDuration(value) {
  for (const m of stripVars(value).matchAll(TIME)) {
    if (parseFloat(m[2]) !== 0) return `${m[2]}${m[3]}`;
  }
  return undefined;
}

/** The literal color in a value, if any. */
export function findLiteralColor(value) {
  const text = stripVars(value);
  const hex = HEX.exec(text);
  if (hex) return hex[0];
  const fn = COLOR_FUNCTION.exec(text);
  if (fn) return `${fn[1]}()`;
  const named = text.toLowerCase().match(/[a-z]+/g)?.find(w => NAMED_COLORS.has(w));
  return named;
}

/** The first non-zero pixel length in a value, if any. */
export function findPixelLength(value) {
  const m = PX.exec(stripVars(value));
  return m && parseFloat(m[2]) !== 0 ? `${m[2]}px` : undefined;
}

const COLOR_HINT = 'a palette variable: var(--ai-text-primary)/var(--ai-text-secondary), var(--ai-bg-surface)/var(--ai-bg-container), var(--ai-border), var(--ai-color-primary), or var(--ai-subtheme-<name>-*)';
const HINT_FOR = prop =>
  /^(padding)/.test(prop) ? 'var(--ai-padding-*) or rem'
    : /^(margin|gap|rowGap|columnGap)/.test(prop) ? 'var(--ai-margin-*) or rem'
      : /Radius$/.test(prop) ? 'var(--ai-radius-*)'
        : 'rem (or a <Text size> step)';

/** String pieces of a style value we can read statically: literals, template text, both arms of a ternary. */
function literalPieces(node) {
  if (!node) return [];
  if (node.type === 'Literal') return [node];
  if (node.type === 'TemplateLiteral') return [node];
  // A negated number (`-4`) is a unary expression, not a literal.
  if (node.type === 'UnaryExpression' && (node.operator === '-' || node.operator === '+') && node.argument.type === 'Literal' && typeof node.argument.value === 'number') return [node];
  if (node.type === 'ConditionalExpression') return [...literalPieces(node.consequent), ...literalPieces(node.alternate)];
  if (node.type === 'LogicalExpression') return [...literalPieces(node.left), ...literalPieces(node.right)];
  return [];
}

/** @type {import('eslint').Rule.RuleModule} */
export const noLiteralStyleValues = {
  meta: {
    type: 'suggestion',
    docs: {
      description: "A raw element's inline style must take colors and spacing/radius/font-size lengths from the theme's CSS variables (var(--ai-*)) or rem, not literal colors or px.",
    },
    schema: [],
  },
  create(context) {
    const sourceCode = context.sourceCode ?? context.getSourceCode();

    /**
     * Where a capitalised element's root name came from, by the file's own
     * scope: 'toolkit' (imported from '#toolcrib' or '#toolcrib/...'),
     * 'custom' (imported from anywhere else, or declared in this file) or
     * 'unknown' (no import or declaration: not checked).
     */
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

    /** Whether an element's `style` should be checked: raw elements and custom components, not the toolkit. */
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

    // A custom component's author can also put the value in an app slice.
    const SLICE_HINT = ', or put the value in an app theme slice (CORE.md, App-specific slices).';

    function checkStyleObject(expr, custom) {
      const report = (node, message) => {
        context.report({ node, message: custom ? message.replace(/\.$/, SLICE_HINT) : message });
      };
      for (const prop of expr.properties) {
        if (prop.type !== 'Property' || prop.computed) continue;
        const key = prop.key.type === 'Identifier' ? prop.key.name : prop.key.type === 'Literal' ? String(prop.key.value) : null;
        if (!key) continue;
        const isColor = COLOR_PROPS.has(key);
        const isLength = LENGTH_PROPS.has(key);
        const isFamily = FONT_FAMILY_PROPS.has(key);
        const isWeight = FONT_WEIGHT_PROPS.has(key);
        const isShorthand = SHORTHAND_MOTION_PROPS.has(key);
        const isDuration = DURATION_PROPS.has(key);
        const isEasing = EASING_PROPS.has(key);
        if (!(isColor || isLength || isFamily || isWeight || isShorthand || isDuration || isEasing)) continue;

        for (const piece of literalPieces(prop.value)) {
          // A bare number (or a negated one: `-12` is a unary expression) on a length property
          // becomes px in React, whether it is the whole value or an arm of a ternary/logical.
          const num = piece.type === 'Literal' && typeof piece.value === 'number' ? piece.value
            : piece.type === 'UnaryExpression' ? (piece.operator === '-' ? -piece.argument.value : piece.argument.value)
              : undefined;
          if (num !== undefined) {
            if (isLength && num !== 0) {
              report(piece, `${key}: ${num} renders as ${num}px, a literal length the theme can't scale. Use ${HINT_FOR(key)}.`);
            } else if (isWeight && piece.type === 'Literal') {
              report(piece, `${key}: ${piece.value} is a literal weight that won't follow the theme. Use var(--ai-font-weight-*) (normal, medium, semibold, bold).`);
            }
            continue;
          }
          const text = piece.type === 'Literal' ? (typeof piece.value === 'string' ? piece.value : '') : piece.quasis.map(q => q.value.cooked).join(' ');
          if (!text) continue;
          const interpolated = piece.type === 'TemplateLiteral' && piece.expressions.length > 0;

          if (isFamily || isWeight) {
            // A var() anywhere, or a CSS-wide keyword, means the value is the theme's (or inherited).
            if (interpolated || text.includes('var(') || CSS_WIDE.has(text.trim().toLowerCase())) continue;
            report(piece, isFamily
              ? `${key} uses the literal font ${text.trim()}, which won't follow the theme's typography. Use var(--ai-font-family) (or var(--ai-font-family-mono) for code), or inherit.`
              : `${key} uses the literal weight ${text.trim()}, which won't follow the theme. Use var(--ai-font-weight-*) (normal, medium, semibold, bold), or inherit.`);
            continue;
          }

          if (isShorthand || isDuration || isEasing) {
            const reason = "which ignores the theme's Motion preset and the user's reduced-motion setting";
            const stripped = stripVars(text).trim();
            if (!isEasing) {
              const dur = findLiteralDuration(text);
              if (dur) {
                report(piece, `${key} uses the literal duration ${dur}, ${reason}. Use var(--ai-transition-duration-fast), var(--ai-transition-duration-normal) or var(--ai-transition-duration-slow), with var(--ai-transition-easing).`);
                continue;
              }
            }
            const easingLiteral = isEasing ? stripped !== '' && !CSS_WIDE.has(stripped.toLowerCase()) : isShorthand && EASING_LITERAL.test(stripped);
            if (easingLiteral) {
              report(piece, `${key} uses a literal easing, ${reason}. Use var(--ai-transition-easing).`);
            }
            continue;
          }

          const color = isColor ? findLiteralColor(text) : undefined;
          if (color) {
            report(piece, `${key} uses the literal color ${color}, which won't follow the theme, dark mode or subthemes. Use ${COLOR_HINT} (a literal is fine only as a var() fallback).`);
            continue;
          }
          const px = findPixelLength(text);
          if (px && (isLength || /^border|^outline/.test(key))) {
            report(piece, `${key} uses the literal length ${px}, which the theme can't scale. Use ${isLength ? HINT_FOR(key) : 'rem (0.0625rem for a hairline)'}.`);
          }
        }
      }
    }

    /** `X` or `a.X` of a type reference: is it `CSSProperties`? */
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
        if (!opening || opening.type !== 'JSXOpeningElement') return;
        if (!isChecked(opening)) return;
        const expr = node.value && node.value.type === 'JSXExpressionContainer' ? node.value.expression : null;
        if (!expr || expr.type !== 'ObjectExpression') return;
        const n = opening.name;
        checkStyleObject(expr, n.type !== 'JSXIdentifier' || n.name[0] !== n.name[0].toLowerCase());
      },
      // Type nodes exist only under a TypeScript parser; under espree these never fire.
      VariableDeclarator(node) {
        const ann = node.id && node.id.typeAnnotation && node.id.typeAnnotation.typeAnnotation;
        if (node.init && node.init.type === 'ObjectExpression' && isCssPropertiesType(ann)) checkStyleObject(node.init);
      },
      TSSatisfiesExpression(node) {
        if (node.expression.type === 'ObjectExpression' && isCssPropertiesType(node.typeAnnotation)) checkStyleObject(node.expression);
      },
      TSAsExpression(node) {
        if (node.expression.type === 'ObjectExpression' && isCssPropertiesType(node.typeAnnotation)) checkStyleObject(node.expression);
      },
    };
  },
};
