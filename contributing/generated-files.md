# Generated files: manifest, docs, barrel, build graph, advisories

Index: [AGENTS.md](../AGENTS.md). Read this before adding or documenting a component, changing a generator, or editing anything under `ai-docs/`, `src/index.ts`, `llms*.txt` or `security-advisories.json`. Generated files are never hand-edited: change the source or template, regenerate, review the diff and commit it with the change.

## Documenting a component for the manifest

`ai-docs/component-manifest.json` is **generated**: `npm run generate-manifest` (`node scripts/generate-manifest.js --write`) rebuilds it from JSDoc on component source via the TypeScript Compiler API. `npm run check-manifest` validates no drift and CI runs it on release. After any change below, regenerate, review the diff, and commit it with the source change. The same run regenerates `ai-docs/manifest/<slug>.json`, a per-`@manifestCategory` slice of the same data (also generated, never hand-edited).

**`@manifest` is required for a component to appear.** Put it in the JSDoc directly above the component's `export const X: React.FC<...> = ...` (or `export function X(...)`), not on the Props interface (some interfaces are shared: `VStack`/`HStack` both use `StackProps`, and each needs its own description):

```tsx
/** @manifest Slot-based container with automatic layout domain corner squaring */
export const Card: React.FC<CardProps> & { Header: ...; Content: ...; } = (...) => { ... };
```

**Props** come from the interface in the component's `React.FC<...>` type argument (for generic function components like `Form`/`DataTable`, the first parameter's type). Per property: plain JSDoc prose becomes `description`; `@default <value>` becomes `default`; no `?` becomes `"required": true`; `children` is never listed.

```tsx
export interface CardProps {
  /**
   * Layout mode. `'auto'` enables flex fill + corner squaring.
   * @default 'default'
   */
  layout?: 'default' | 'auto';
}
```

**Slots** (`Card.Header`, `Modal.Body`, ...) are declared in the component's type annotation and attached with a pure `Object.assign` (#1033). Each root and slot is its own const; the `@manifest` JSDoc sits on the final export, which comes after them:

```tsx
export const Card: React.FC<CardProps> & { Header: React.FC<CardHeaderProps> } =
  /* @__PURE__ */ Object.assign(CardRoot, {
    Header: /* @__PURE__ */ Object.assign(CardHeader, { displayName: 'Card.Header' }),
    displayName: 'Card',
  });
```

- Never write `Card.Header = ...` or `Card.displayName = ...` as a top-level statement. Reason: a bundler cannot drop a module containing one, so an unused component still ships.
- The annotation's intersection members (minus `displayName`) are the slot list. Generation fails, in `--check` and `--write`, when: the `Object.assign` keys differ from that list (naming component and slot); a top-level `Component.X = ...` remains; any `Object.assign` (nested slot calls included) lacks its own leading `/* @__PURE__ */`; or a module-scope `forwardRef`/`memo` call in the initializer lacks its own `/* @__PURE__ */` (`Object.assign(/* @__PURE__ */ React.forwardRef(...), {...})`; the outer annotation does not cover it, and eight unannotated ones kept the barrel at 144 KB instead of 9.5 KB, #1058). `scripts/lib/slotContract.js` holds the checks; `npm run test-bundle-size` is the size backstop.
- A slot's own props (`slotProps`) come from the `Object.assign` value when it names a component (`Panel: Object.assign(TabPanel, ...)`), else from the annotation (the only place an inline-arrow slot's props type is named), so declare slot types there with a named Props interface or inline type literal. A slot's description (`slotDescriptions`) is its JSDoc on the annotation member if present, else its Props interface's JSDoc minus the "Props for the `<X.Y>` slot." lead. The Catalog spec sheet shows both.

**`@manifestCategory <name>` is required**: one of `Layout Primitives`, `Containers`, `Overlays`, `Data Display`, `Form Controls` (`VALID_CATEGORIES` in `scripts/lib/extract.js`). Generation fails if a `@manifest` component lacks it or uses another value. It groups CORE.md's generated Component Reference tables.

**Other tags** (for facts that are not mechanically derivable):
- `@manifestConstraints <text>`: a structural requirement the type system cannot express (`Intended to be rendered once, at the root`). It may lead with whitespace-separated `key=value` tokens (each key once), then ` | `, then the text (`children=2 | Requires exactly 2 children`; `unbound=Panel | ...` for a slot that binds by id and may be placed anywhere). `parseManifestConstraints` (`scripts/lib/manifestContracts.js`) splits on the first ` | `; the manifest keeps `constraints` (text) and `constraintRules` (omitted when empty), which `eslint-rules/manifest-constraints.js` enforces in a consumer's app code. Keys: `children=<positive integer>`, `unbound=Name[,Name...]`. Generation fails, naming the component, on an unknown or repeated key, a bad count or slot name, or empty text.
- `@manifestChildren <Comma, Separated, Names>`: a curated "commonly used together" list (e.g. Form's child controls). Authored, not inferred.
- `@manifestStates <default, focused, disabled, invalid, read-only>`: the visual states a control supports. Three things read it: the Catalog's States card (one card per declared state, derived from one base example in `demo/stateExamples.tsx`: add the component to `STATE_BASE` there, never write per-state examples); generation, which fails on an unknown state, a missing `default`, or a state none of the component's own props can switch on (`scripts/lib/manifestContracts.js`); and `formControlContract.test.tsx`, which renders and proves every declared state, including that `invalid` paints the control itself in the error color, not just `aria-invalid`. Every Form control declares `default`, `disabled` and `invalid`.
- `@manifestAntiPatternDetect <lint:rule-name | free text>`: required whenever `@manifestAntiPatternAvoid`/`@manifestAntiPatternInstead` are present (generation fails, naming the component, if missing). `lint:<rule>` must name a rule in `eslint-rules/index.js` and renders "Covered by lint rule"; anything else is a grep or read to run. Static rows in `generate-docs.js`'s `STATIC_ANTI_PATTERNS` carry the same `detect` field. It feeds the generated `ai-docs/AUDIT_APP.md` (#1178).
- `@manifestGuarantees <form-contract>`: a behavior the component is held to, stated as a guarantee, not a test count (#623). The definition and check list live in `scripts/lib/manifestContracts.js`, which writes the manifest's top-level `guarantees`; CORE.md's "Verified Guarantees", `llms.txt`, the Catalog's "Verified on every push" line and the MCP `get_component` print it. Every declaration is checked against its test: the contract test takes its titles from that check list and fails unless exactly the controls it checks declare `form-contract`. A new guarantee needs a test that does the same, in both directions. Generation rejects an unknown guarantee, or `form-contract` on a component that does not declare the states it depends on.

**Custom/grouped import lines** (Form bundles ten related exports in one statement) are a `MANUAL_IMPORT_OVERRIDES` entry at the top of `scripts/generate-manifest.js`. Every other component defaults to `import { X } from '#toolcrib'`.

**Event bus channels** are read from the `AIEventMap` interface in `src/eventBus/eventBus.ts`; a new event appears in the manifest automatically, "payload" being the property's literal TS type. Keep payload types to one line (a multi-line type works but is whitespace-collapsed and comment-stripped).

**Event bus helper methods** (`aiBus.openModal(...)` etc.) are read from `AIEventBus`'s methods, excluding `on`/`off`/`emit`. "emits" is read from the first `this.emit('event:name', ...)` call in the body. Add `@manifestReturns <description>` to document a return value (e.g. `showToast`'s toast id); otherwise `returns` is omitted.

## CORE.md, AUDIT_APP.md, topic files, llms.txt

**`ai-docs/CORE.md` is generated**: `npm run generate-docs` (`node scripts/generate-docs.js --write`) renders `ai-docs/templates/CORE.md.hbs` against the same source-derived data as the manifest (shared via `scripts/lib/extract.js`). `npm run check-docs` validates no drift; CI runs both checks. Change generated sections (Component Reference, Z-Index table, Theme Slices list, Event Bus payload reference) by changing source and regenerating; change static prose (Root Setup, Core Principles, Anti-Patterns, escape hatches/overrides, code samples) by editing `CORE.md.hbs`, then regenerate. Never hand-edit the committed file.

**`ai-docs/AUDIT_APP.md` is generated** (#1178): `generate-docs.js` renders `ai-docs/templates/AUDIT_APP.md.hbs` from the same `assembleAntiPatternRows()` as CORE.md's Anti-Patterns table, adding each row's Detect column. It ships to consumers as-is and is deliberately not inlined in `llms-full.txt`.

**The same run also renders `ai-docs/core/<slug>.md` and `ai-docs/blocks/{core,new-app,refactor-app}.md`** (#1001). `core/` is CORE.md split at its `##` headings (slugs in `CORE_TOPIC_SLUGS`). `blocks/` holds what `toolcrib init`/`merge` write into a consumer's AGENTS.md (`MANAGED_DOCS` in `cli/src/lib/managedDocs.js`): `blocks/core.md` is a small index (import convention, non-negotiables, each anti-pattern row cut to its first clause, links to the topic files), held under 6KB by `check-docs`; the other two are one-line pointers to NEW_APP.md/REFACTOR_APP.md. Edit `ai-docs/templates/blocks/*.hbs` (or `CORE.md.hbs` for topic content), never the outputs. An install that predates `blocks/` has the full CORE.md in its block; `merge` reads that release's full doc as the "original" (`LEGACY_DOC_FILES`) so an unedited old block is replaced in place.

**`generate-docs.js` also renders `llms.txt`/`llms-full.txt`** at the repo root (same command and `--check`/`--write` contract; extra entries in its `targets` list). They are for an LLM meeting the project for the first time, not for an AI that already vendored toolcrib. `llms.txt` follows [llmstxt.org](https://llmstxt.org/) (H1, one blockquote, H2 link lists, an `## Optional` section) via `ai-docs/templates/llms-txt.hbs`, with source-derived facts (component count, categories, event channel count) interpolated so they cannot drift. `llms-full.txt` has no template: it is `README.md` + that run's CORE.md render + `NEW_APP.md` + `REFACTOR_APP.md`, each marked `<!-- ===== file.md ===== -->` (a bare `---` would clash with CORE.md's own dividers). Neither is vendored to consumers.
- Size budgets, checked in the same run: `LLMS_TXT_SIZE_BUDGET_BYTES` / `LLMS_FULL_TXT_SIZE_BUDGET_BYTES` in `generate-docs.js` (currently 8KB / 200KB, headroom over ~2.8KB / ~75KB; the spec sets no number). `--check` fails over budget; `--write` only warns. Reason: `llms.txt` is fetched under an agent's context budget. Raise a constant deliberately, with a reason in the commit; do not route around a failure.

**In `.hbs` templates, literal JSX double curlies break generation.** `noEscape: true` only disables HTML escaping; `{{...}}` is still parsed. Escape example text as `\{{ subtheme: 'success' }}` (grep existing templates for `\{{`).

## `mcp/` parser check

`mcp/`'s parsing code has no automated check keeping it in sync with the ai-docs shape; check it by hand whenever that shape changes. `check-manifest`/`check-docs`/`check-index` guard the generated artifacts against source drift, not the separate `toolcrib-mcp` package (`mcp/src/lib/manifestIndex.js`, `coreDoc.js`, `examples.js`), which reads their shape and has its own release cadence (`mcp/CONTRIBUTING.md`). Look at `mcp/src/lib/` when any of these change:
- A top-level `component-manifest.json` key (`themeSystem`, `zIndexScale`, `eventBus`, `components`): `manifestIndex.js` reads all four by name.
- `eventBus`'s shape (`channels`/`helperMethods` as arrays of `{name, payload}`/strings): `getEventChannels()` assumes it.
- A per-component field (`category`, `description`, `slots`, `props`): `searchComponents()`'s `fuse.js` index keys on `name`/`description`/`category`.
- `CORE.md`'s heading convention (`##`/`###` only, in `ai-docs/CORE.md.hbs`): `coreDoc.js`'s splitter is a plain regex on it.
- `ai-docs/examples/` file naming, or the "first non-heading line is the description" convention: `examples.js` assumes both.

The runtime backstop: `mcp/src/lib/schemaFingerprint.js` computes a deterministic fingerprint from a vendored install's real `ai-docs/` at request time, scoped to only the structural facts above (per-component `name`/`category`/`description`, `eventBus.channels[].name`/`helperMethods`, CORE.md's exact heading set, the examples convention). `mcp/src/lib/compatibility.js`'s `PARSER_MAP` maps each verified fingerprint to the parsers confirmed to handle it; an unknown fingerprint surfaces a `compatibilityWarning` in `get_install_info` and a one-line stderr message at startup (a warning, not a failure). After checking `mcp/src/lib/` against a new shape, add a `PARSER_MAP` entry (see `LEGACY_FINGERPRINT`'s comment in `compatibility.js`); never remove an existing entry.

## `scripts/build-engine.js` — the generation pipeline's dependency graph

The four generators (`manifest`/`docs`/`index`/`security-advisories`) have their input dependencies declared as data in `scripts/lib/build-graph.json`: one node per generator with `outputs` and `inputs` (`{pattern, reason}` pairs, e.g. why `manifest`/`docs` need `src/**` while `index` needs only four subdirectories). `scripts/lib/graphEngine.js` is the pure matching logic (`affectedNodes()`); `scripts/build-engine.js` is the CLI. The graph is the one place this lives; do not hand-document "if you change X, regenerate Y" elsewhere. Ask the tool:

```bash
node scripts/build-engine.js affected README.md        # which output(s) does this file affect, and why
node scripts/build-engine.js check docs                # run one generator's --check directly, by name
node scripts/build-engine.js check --all                # run every non-live generator's --check, concurrently
```

Keeping the graph current, in the same PR:
1. **A new generator** (a new `generate-X.js` with `check-X`/`generate-X` npm scripts): add a node. `scripts/lib/buildGraph.test.js` asserts every `check-*` script in `package.json` has a node, so a forgotten one fails the suite. A generator with no static inputs (only live external state, like `security-advisories`) gets `"inputs": [], "liveSource": true` (excluded from `--all`/`list`, still invocable by name).
2. **An existing generator's real inputs or outputs change** (it starts reading a new file, an `extract.js` function scans a new directory): update that node. This is **not** mechanically caught: `buildGraph.test.js` only proves every declared pattern exists on disk, not that every real dependency is declared. The graph is a manually-synced parallel to what the generators read (`build-graph.json`'s header says so).

It is deliberately not an incremental-build cache: no persisted hashes, no skip-if-unchanged state. Each generator's `--check`/`--write` stays the source of truth for staleness; `build-engine.js` only says which command is worth running. It does not replace `check-manifest`/`check-docs`/`check-index`/`check-security-advisories` or `src/__tests__/docsInSync.test.ts`.

## Keeping `src/index.ts` (the public `#toolcrib` barrel) in sync

`src/index.ts` is **generated**: `npm run generate-index` (`node scripts/generate-index.js --write`) scans every file under `src/theme`, `src/eventBus`, `src/observer` and `src/components/**` for exported declarations tagged `@manifest` or `@barrelExport` and re-exports the **whole file** (`export * from './path'`). `npm run check-index` validates no drift (CI runs it with `check-manifest`/`check-docs`).

- A component's `@manifest` tag already counts. For anything else public (a hook, a `ThemeSlice`, a context's exported types, a shared utility), tag one exported declaration in the file with `/** @barrelExport */`; one tag exports the whole file, so a tagged component's Props interface needs none.
- It is opt-in: an untagged new file is silently absent, no error. If something you added is not reachable via `#toolcrib`, check this first.
- Reason it exists: the hand-maintained barrel drifted (`Content`, `DataTableSlice`, `useSliceOverrides` shipped to every consumer but were unimportable).

## `security-advisories.json` — generated from real CodeQL alerts, disclosed to consumers via `doctor`

Toolcrib is vendored, so `npm audit`/Dependabot see nothing of it. CodeQL's Default Setup (`actions`/`javascript`/`javascript-typescript`/`typescript`, weekly and on push/PR; live repo config, not a workflow file) detects issues in this repo. `security-advisories.json` (repo root) lets `toolcrib doctor` tell a consumer why a newer version matters when it fixes a real vulnerability.

- **Generated, never hand-authored:** `npm run generate-security-advisories` (`node scripts/generate-security-advisories.js --write`); `npm run check-security-advisories` validates, in `ci.yml`'s `test` job. Its source is live GitHub state (code-scanning alerts + release history), so that CI step needs `security-events: read`, scoped to the `test` job only (least privilege).
- **The only human judgment is on GitHub before the generator runs:** dismiss a false positive (recorded as the alert's `dismissed_reason`) or leave a real one to be fixed (`state: "fixed"` after the fix lands and CodeQL re-scans). Everything else is derived: severity from `rule.security_severity_level` (fallback mapping from `rule.severity`), summary from `rule.description`, `fixedIn` as the earliest published release after the alert's `fixed_at` (an approximation, documented in the generator's header; exact commit ancestry would need a clone).
- **Scope filter:** only alerts whose fix is in a directory that ships to a consumer (`src/theme|eventBus|observer|components/`, `ai-docs/`, `eslint-rules/`, `cli/src/`, `mcp/src/`; `SHIPPED_PATH_PREFIXES` in `scripts/lib/securityAdvisories.js`). A dev-only fix (a fixture, a `scripts/` file) reaches no consumer. Alerts #1/#2 (`js/path-injection`, high, in `cli/integration-test/mock-github-server.js`, excluded from the npm package's `files[]`) are correctly excluded, which is why the file starts as `[]`.
- **`cli/src/lib/github.js`'s `fetchSecurityAdvisories()` fetches the file fresh from `main` on every `doctor` run**, never from the consumer's vendored copy (a frozen snapshot that cannot know about later advisories; the same reason `fetchLatestVersion` hits GitHub live). It is an unauthenticated public read (Contents API raw media type); only the generator needs a token. `doctor.js` enriches its "newer version available" check with the reason rather than replacing it.
- **Pure logic** lives in `scripts/lib/securityAdvisories.js`, unit-tested with plain fixtures and no network (`src/__tests__/securityAdvisories.test.ts`, including the real alerts #1/#2 as a negative control). A hand-written `scripts/lib/securityAdvisories.d.ts` lets that TS test import the plain `.js` module under root's `strict: true` without `allowJs`.
