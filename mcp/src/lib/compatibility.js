import { computeSchemaFingerprint } from './schemaFingerprint.js';
import { loadManifestIndex } from './manifestIndex.js';
import { loadCoreDoc } from './coreDoc.js';
import { loadExamples } from './examples.js';

/**
 * The one schema shape verified against every real toolcrib release to
 * date — v0.1.0 through v0.13.0, plus the current (unreleased) state —
 * computed directly via `computeSchemaFingerprint` against each release's
 * real, git-tagged `ai-docs/` content (release.yml builds each release
 * directly from its tag, so the tag *is* the shipped content), not
 * assumed. Real, unrelated structural additions across that same span
 * ($defs at v0.3.0, manifestSplit at v0.5.0, a transient per-component
 * constraints field at v0.3.0) don't move this value at all — confirmed
 * directly — because `computeSchemaFingerprint` is deliberately scoped to
 * only the facts this server's own loaders read, not the manifest's raw
 * shape.
 */
const LEGACY_FINGERPRINT = '739139651467f91e117b2564d3b00dd76dee49c17379f55755006852f7a19e52';

/**
 * The second real fingerprint, added 2026-09-10 once real drift actually
 * shipped and was verified, not speculatively — exactly the trigger this
 * map's own doc comment below describes. v0.14.0's CORE.md inserted a new
 * "2. Recommended Complementary Packages" section, shifting the number
 * prefix on every heading after it ("2. Core Principles" -> "3. Core
 * Principles", etc.) -- precisely the benign-renumbering case
 * `schemaFingerprint.js`'s own `computeCoreDocFacts` comment already
 * named as a known, accepted limitation (heading *text* changes even
 * though no section was actually renamed or removed). Confirmed directly
 * against this repo's real, current ai-docs/ (not assumed): computed via
 * `computeSchemaFingerprint` against the real repo root, and the only
 * diff versus `LEGACY_FINGERPRINT` is exactly that heading-set shift --
 * `loadManifestIndex`/`loadCoreDoc`/`loadExamples` all still parse this
 * shape correctly, so the same parser set is reused, not replaced.
 */
const V0_14_0_FINGERPRINT = 'a35f7c3ab30b4b4a1fc9c6d6a7397a73e6ef6dc93664cf27805abd56da033e6d';

/**
 * The third, added 2026-11-03 (issue #623): CORE.md gained a
 * "### Verified Guarantees" subsection under Component Reference. Verified
 * against the real ai-docs/ (not assumed): diffing the heading set against
 * v0.16.0's shows exactly that one heading added, none removed or renamed.
 * loadCoreDoc lists and returns the new section, and loadManifestIndex's
 * getComponent already carries the manifest's new per-component
 * `guarantees`/`states` and top-level `guarantees` (none of which this
 * fingerprint tracks). The same parser set handles it.
 */
const VERIFIED_GUARANTEES_FINGERPRINT = '433ffa93dd780968172df86a33c9809bdff3f61e4ec99878bee5558d032c70e1';

/**
 * The fourth, added 2026-11-09 (issue #899): CORE.md gained a
 * "### Extending toolcrib (new components and infrastructure)" subsection
 * under Per-Instance Overrides. Verified against the real ai-docs/: the
 * heading set differs from the previous fingerprint's by exactly that one
 * added heading, none removed or renamed, and loadCoreDoc lists the new
 * section and returns its content via getSection. The same parser set
 * handles it.
 */
const EXTENDING_TOOLCRIB_FINGERPRINT = '1a785380ca9ea171a3da5fc205215b0daa17a0b4533620a39881556b3c8d137c';

/**
 * The fifth, added 2026-11-13 (issue #926): CORE.md gained an
 * "### App-specific slices" subsection under Theme Slices. Verified against
 * the real ai-docs/: the heading set differs from the previous fingerprint's
 * by exactly that one added heading, none removed or renamed (its code
 * examples contain no `#`-prefixed lines the line-based splitter could
 * mistake for a heading), and loadCoreDoc returns the whole new section via
 * getSection. The same parser set handles it.
 */
const APP_SPECIFIC_SLICES_FINGERPRINT = '49ad8f67c5da1f4cf996c17ac19bd7c9a15eb31098f4df36eeaef1205c59db0d';

/**
 * The sixth, added 2026-12-08 (issue #1221, campaign #1202 phase 3): CORE.md
 * gained a "### Sizing scale" subsection under Theme Slices. Verified against
 * the real, regenerated ai-docs/: removing only that heading line from a copy
 * yields the previous (fifth) fingerprint, so the heading set differs by
 * exactly that one added heading, none removed or renamed. loadManifestIndex,
 * loadCoreDoc and loadExamples all parse the repo's ai-docs/, and loadCoreDoc
 * lists the new section and returns its content via getSection. The same
 * parser set handles it.
 */
const SIZING_SCALE_FINGERPRINT = '10e71aa8e47c2c86cdd059f3cca19329c4d81aaf39c2e07fa76ee0178221ad7c';

/**
 * Maps a known schema fingerprint to the loader functions verified to
 * parse it correctly. Every real toolcrib release through v0.13.0 shares
 * `LEGACY_FINGERPRINT`; v0.14.0 introduced real, verified drift (see
 * `V0_14_0_FINGERPRINT`'s own comment) — new entries get added only once
 * a real schema change both ships and gets verified against, never
 * speculatively. Growing this map over time is how compatibility widens;
 * nothing already here is ever removed, since an older vendored install
 * doesn't stop being real just because a newer schema was also verified.
 *
 * Deliberately one-way: this file (and `computeSchemaFingerprint`) is the
 * only place a fingerprint value exists anywhere. A consumer's own
 * vendored `ai-docs/` never carries one, computed or otherwise — every
 * fingerprint here is derived fresh from real file content each time
 * `checkCompatibility` runs, which is exactly what lets it work
 * identically for a release that predates this mechanism's own existence.
 */
export const PARSER_MAP = new Map([
  [LEGACY_FINGERPRINT, { loadManifestIndex, loadCoreDoc, loadExamples }],
  [V0_14_0_FINGERPRINT, { loadManifestIndex, loadCoreDoc, loadExamples }],
  [VERIFIED_GUARANTEES_FINGERPRINT, { loadManifestIndex, loadCoreDoc, loadExamples }],
  [EXTENDING_TOOLCRIB_FINGERPRINT, { loadManifestIndex, loadCoreDoc, loadExamples }],
  [APP_SPECIFIC_SLICES_FINGERPRINT, { loadManifestIndex, loadCoreDoc, loadExamples }],
  [SIZING_SCALE_FINGERPRINT, { loadManifestIndex, loadCoreDoc, loadExamples }],
]);

/**
 * Computes the real fingerprint of whatever is actually vendored at
 * `vendoredRoot` and looks it up in `parserMap`. A match returns the
 * exact parsers verified for that shape and no warning. No match falls
 * back to the newest known parser set (today, the only one) plus a
 * warning -- results may be inaccurate if the real schema changed in a way
 * that parser doesn't handle, but a best-effort answer beats a hard
 * refusal outright: an ai-docs shape change is often additive, so an
 * unverified newer version may well still work fine served by the same
 * parsers. Never throws -- a failure computing the fingerprint itself
 * (e.g. component-manifest.json missing or malformed) degrades the same
 * way, rather than taking down server startup entirely.
 *
 * `parserMap` defaults to the real, module-level PARSER_MAP -- every real
 * call site (server.js) calls this with one argument and gets that. The
 * parameter exists so tests can inject a small, purpose-built map keyed
 * on a test fixture's own computed fingerprint, rather than depending on
 * a fake fixture coincidentally matching real production content (it
 * shouldn't, and doesn't need to, to be a meaningful test).
 */
export function checkCompatibility(vendoredRoot, parserMap = PARSER_MAP) {
  let fingerprint;
  try {
    fingerprint = computeSchemaFingerprint(vendoredRoot);
  } catch (err) {
    return {
      fingerprint: null,
      parsers: newestParsers(parserMap),
      warning: `Could not determine the vendored install's schema shape: ${err.message}. Results may be inaccurate.`,
    };
  }

  if (parserMap.has(fingerprint)) {
    return { fingerprint, parsers: parserMap.get(fingerprint), warning: null };
  }

  return {
    fingerprint,
    parsers: newestParsers(parserMap),
    warning:
      `toolcrib-mcp doesn't recognize this vendored install's exact schema shape (fingerprint ${fingerprint.slice(0, 12)}...) -- ` +
      "serving it with the newest known parser set. Results may be inaccurate if the real schema changed in a way that parser doesn't handle.",
  };
}

function newestParsers(parserMap) {
  return [...parserMap.values()].at(-1);
}
