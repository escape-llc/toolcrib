// Process-metadata blocks: extraction from posted markdown and summary counts.
// Contract: issue #1275 (step-0 contract and step-0b rulings). Stub: the implementer replaces these bodies.

/**
 * @param {string} markdown
 * @returns {Array<{kind: string, schema: unknown, data: object} | {error: string, raw: string}>}
 */
export function extractBlocks(markdown) {
  throw new Error('not implemented');
}

/**
 * @param {Array<object>} records
 * @returns {object}
 */
export function summarize(records) {
  throw new Error('not implemented');
}
