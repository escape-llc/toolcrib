/**
 * A vendored, standalone ESLint rule: use toolcrib's compound components the
 * way their manifest says. It checks two structural facts that TypeScript's
 * `children: ReactNode` cannot express, both read from the generated
 * `ai-docs/component-manifest.json` (found at `../ai-docs/component-manifest.json`
 * relative to this file, the layout `toolcrib init` vendors; pass
 * `{ manifest }` or `{ manifestPath }` to point elsewhere):
 *
 * 1. Slot placement. `<Card.Header>` belongs inside a `<Card>`. When the
 *    nearest slot-bearing toolcrib component above a slot (`Modal.Body` counts
 *    as `Modal`) is a different one, the slot is reported, naming both.
 *    Components with no slots (Form, UIGroup, VStack, ...) are transparent, as
 *    are host elements (`<div>`) and fragments; a slot listed in its
 *    component's `unbound=` rule (TabStrip.Panel binds by groupId) is never
 *    checked. An unknown
 *    custom component in between may render the right parent, so the check
 *    skips; with no toolcrib ancestor at all there is nothing to compare.
 * 2. Child count. A component whose `@manifestConstraints` carries a
 *    `children=N` rule (Splitter: `children=2 | Requires exactly 2 children`)
 *    is reported when its literal JSX children (elements, fragments and
 *    non-blank text) number other than N. Skipped when any child is an
 *    expression container or spread, since the count isn't literal then.
 *
 * If the manifest can't be read the rule reports once, at the program node,
 * saying where it looked; it never silently does nothing.
 *
 * No TypeScript dependency: plain ESTree/JSX nodes, and only `node:fs`,
 * `node:path` and `node:url` as imports, the same bar as the sibling rules.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_MANIFEST_PATH = fileURLToPath(new URL('../ai-docs/component-manifest.json', import.meta.url));

const cache = new Map();

/** Reads and indexes a manifest file, caching successes by resolved path. */
function loadManifestFile(file) {
  if (cache.has(file)) return cache.get(file);
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  cache.set(file, parsed);
  return parsed;
}

/** Name -> { slots: Set, childCount: number | null }, from a manifest object. */
function indexManifest(manifest) {
  const byName = new Map();
  for (const c of manifest.components ?? []) {
    const rule = (c.constraintRules ?? []).find((r) => r.kind === 'children');
    const unbound = (c.constraintRules ?? []).find((r) => r.kind === 'unbound');
    byName.set(c.name, {
      slots: new Set(c.slots ?? []),
      childCount: rule ? rule.count : null,
      unbound: new Set(unbound ? unbound.slots : []),
    });
  }
  return byName;
}

/** `{ manifest }` wins, then `{ manifestPath }`, then the vendored default. */
function resolveManifest(options) {
  if (options.manifest) return { index: indexManifest(options.manifest) };
  const file = options.manifestPath ? path.resolve(options.manifestPath) : DEFAULT_MANIFEST_PATH;
  try {
    return { index: indexManifest(loadManifestFile(file)) };
  } catch (err) {
    return { error: `toolcrib manifest-constraints could not read the component manifest at ${file} (${err.message}). Pass { manifest } or { manifestPath }, or run from a project where toolcrib/ai-docs/component-manifest.json exists.` };
  }
}

/** `Card` -> { object: 'Card' }, `Card.Header` -> { object: 'Card', slot: 'Header' }, else null. */
function elementName(opening) {
  const n = opening.name;
  if (n.type === 'JSXIdentifier') return { object: n.name };
  if (n.type === 'JSXMemberExpression' && n.object.type === 'JSXIdentifier') {
    return { object: n.object.name, slot: n.property.name };
  }
  return null;
}

const isHostName = (name) => /^[a-z]/.test(name);

/** @type {import('eslint').Rule.RuleModule} */
export const manifestConstraints = {
  meta: {
    type: 'problem',
    docs: {
      description: 'A toolcrib slot sits inside its own component, and a component with a fixed child count gets that many.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          manifest: { type: 'object' },
          manifestPath: { type: 'string' },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const { index, error } = resolveManifest(context.options[0] ?? {});
    if (!index) {
      return {
        Program(node) {
          context.report({ node, message: error });
        },
      };
    }

    /** The nearest enclosing manifest component's name, or null (skip) when none or undeterminable. */
    function nearestManifestAncestor(element) {
      for (let node = element.parent; node; node = node.parent) {
        if (node.type !== 'JSXElement') continue; // fragments, attributes, expressions: look through
        const name = elementName(node.openingElement);
        if (!name) continue; // namespaced names behave like host elements
        // Only a component with slots can be a slot's parent; the rest (Form,
        // Button, UIGroup, VStack, ...) are transparent wrappers.
        const entry = index.get(name.object);
        if (entry) {
          if (entry.slots.size > 0) return name.object;
          continue;
        }
        if (!name.slot && isHostName(name.object)) continue;
        return null; // an unknown custom component: it may render the right parent
      }
      return null;
    }

    return {
      JSXElement(node) {
        const name = elementName(node.openingElement);
        if (!name) return;
        const entry = index.get(name.object);
        if (!entry) return;

        if (name.slot) {
          if (!entry.slots.has(name.slot) || entry.unbound.has(name.slot)) return;
          const ancestor = nearestManifestAncestor(node);
          if (ancestor && ancestor !== name.object) {
            context.report({
              node: node.openingElement,
              message: `<${name.object}.${name.slot}> belongs inside <${name.object}>, but its nearest toolcrib ancestor is <${ancestor}>.`,
            });
          }
          return;
        }

        if (entry.childCount === null) return;
        let count = 0;
        for (const child of node.children) {
          if (child.type === 'JSXExpressionContainer') {
            if (child.expression.type === 'JSXEmptyExpression') continue;
            return; // not a literal count
          }
          if (child.type === 'JSXSpreadChild') return;
          if (child.type === 'JSXText') {
            if (child.value.trim() !== '') count++;
          } else {
            count++;
          }
        }
        if (count !== entry.childCount) {
          context.report({
            node: node.openingElement,
            message: `<${name.object}> requires exactly ${entry.childCount} children, found ${count}.`,
          });
        }
      },
    };
  },
};
