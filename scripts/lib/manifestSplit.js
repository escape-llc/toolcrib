/**
 * Pure, dependency-free split of a generated manifest's `components`/`$defs`
 * into one manifest-shaped object per @manifestCategory (ai-docs/manifest/
 * <slug>.json) -- extracted out of generate-manifest.js itself specifically
 * so it can be imported directly by manifestSplit.test.js. generate-manifest.js
 * (and everything it imports from ./extract.js) resolves a ROOT path via
 * `new URL('..', import.meta.url)` at module load time, which throws ("The
 * URL must be of scheme file") under Vitest's Vite-based transform -- the
 * same documented cross-tool quirk extract.test.js/buildGraph.test.js/
 * toon.test.js already work around by reading committed output files
 * instead of importing extract.js's own functions. This module takes
 * `validCategories`/`categorySlugs`/`describeCategory` as parameters
 * instead of importing them from extract.js, so it has no such import at
 * all and can be tested directly with plain fixture data.
 */

/**
 * Maximal identifier runs in a TS type string, ignoring quoted string
 * literals (`'Widget' | "x"` names no type).
 */
function typeIdentifiers(typeString) {
  const stripped = typeString.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g, ' ');
  return stripped.match(/[A-Za-z_$][\w$]*/g) ?? [];
}

/**
 * Filter a manifest's `components`/`$defs` down to one manifest-shaped
 * object per category. A category's `$defs` set is exactly the transitive
 * closure of defs named as a type identifier (exact name, outside quoted
 * string literals) inside a `type` field: starting from the category's
 * components (props' and slotProps' `type`) and continuing through the
 * `type` fields of each included def's props. Names in descriptions or any
 * other non-`type` text never cause inclusion (LAWS.md X21, #1100; the old
 * version regex-matched the whole serialized JSON, descriptions included).
 * The transitive case was a real gap found by a Gemini audit (#435): a def
 * referenced only from inside another def must still be included. The walk
 * uses a work queue and an included-set, so cycles terminate.
 *
 * @param {{name: string, version: string, components: any[], $defs?: Record<string, any>}} manifest
 * @param {string[]} validCategories
 * @param {Record<string, string>} categorySlugs - category name -> filename slug
 * @param {(category: string) => string} describeCategory
 * @param {string} schemaUrl - passed through rather than duplicated as a
 *   second hardcoded literal here -- generate-manifest.js's own SCHEMA_URL
 *   constant stays the single source of truth for this value.
 * @returns {Record<string, any>} slug -> category-scoped manifest object
 */
export function splitByCategory(manifest, validCategories, categorySlugs, describeCategory, schemaUrl) {
  const defs = manifest.$defs ?? {};
  const result = {};
  for (const category of validCategories) {
    const categoryComponents = manifest.components.filter((c) => c.category === category);
    // A Set, not a plain object: `in` on a plain object also matches inherited
    // Object.prototype keys (`toString`, `constructor`, ...), which a def may
    // legitimately be named. Membership must be own-only, like `defs` itself.
    const categoryDefs = new Set();
    const queue = [];
    const visit = (typeString) => {
      for (const id of typeIdentifiers(typeString)) {
        if (Object.prototype.hasOwnProperty.call(defs, id) && !categoryDefs.has(id)) {
          categoryDefs.add(id);
          queue.push(id);
        }
      }
    };
    for (const c of categoryComponents) {
      for (const p of Object.values(c.props ?? {})) if (typeof p?.type === 'string') visit(p.type);
      for (const slot of Object.values(c.slotProps ?? {})) {
        for (const p of Object.values(slot ?? {})) if (typeof p?.type === 'string') visit(p.type);
      }
    }
    while (queue.length > 0) {
      const body = defs[queue.pop()];
      for (const p of Object.values(body ?? {})) if (typeof p?.type === 'string') visit(p.type);
    }
    // Emit in the manifest's own $defs order, not discovery order, so output is stable.
    const orderedDefs = {};
    for (const name of Object.keys(defs)) if (categoryDefs.has(name)) orderedDefs[name] = defs[name];
    result[categorySlugs[category]] = {
      $schema: schemaUrl,
      name: manifest.name,
      version: manifest.version,
      description: describeCategory(category),
      category,
      components: categoryComponents,
      ...(Object.keys(orderedDefs).length > 0 ? { $defs: orderedDefs } : {}),
    };
  }
  return result;
}
