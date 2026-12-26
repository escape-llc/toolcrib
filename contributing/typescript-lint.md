# TypeScript and linting

Index: [AGENTS.md](../AGENTS.md). Read this before bumping a dependency, editing lint config, or changing a workflow file.

## TypeScript

Full TypeScript coverage on everything (it keeps a consuming AI from hallucinating props or types). Run `npx tsc` (root; `noEmit`) before considering a change done.

- **One TypeScript version, `7.x`, declared with the same range in root `package.json` and `scripts/package.json`.** `scripts/lib/typescriptUnified.test.js` fails if the two drift, or if `scripts/` regains `typescript-eslint`. A bump goes in both files, and both lockfiles.
- TypeScript 7's main export is only `{ version, versionMajorMinor }`; the classic Compiler API (`createSourceFile`, `forEachChild`, the `isXxx` guards) lives in `typescript/sync` (the parser and checker, run in a native child process) and `typescript/ast` (node guards, enums, scanner). `scripts/lib/ts.js` is the generators' one door to it: a facade that keeps the classic call shapes (`ts.createSourceFile`, `ts.forEachChild(node, cb)`, `ts.SyntaxKind`) so `scripts/lib/extract.js`, `slotContract.js` and `generate-demo-sources.js` read as they always did. Import `ts` from there, never from `'typescript'`.
- Three 7.x differences are not hidden by the facade and bite silently: a `PropertySignature`'s `?` is `postfixToken`, not `questionToken` (a `Parameter` keeps `questionToken`; a missed rename turns every optional prop required, which `scripts/lib/extractOptional.test.js` guards); `ts.isPropertySignature` and `ts.isStringLiteralLike` are `isPropertySignatureDeclaration` and `isStringLiteralLikeNode` in `typescript/ast` (the facade maps them); `ts.factory` is not on the main export (do not construct nodes).
- The tests that need a type checker (`src/__tests__/testUtils/ladderScan.ts`, `slicesBatch11.ts`) use `typescript/sync`'s `API.createProgram` directly. Its types, symbols and declarations are remote handles: use `type.getTypes()`, `type.isUnionType()`, `symbol.name`, `declarationOf(symbol.valueDeclaration)`, and read a property's type through its owner (`checker.getTypeOfPropertyOfType(owner, symbol.escapedName)`), because a synthetic symbol cannot be handed back to the checker by reference.
- `scripts/` needs its own `npm install`, separate from root's; a fresh clone or CI job running only root's `npm ci` lacks `scripts/node_modules` (the oxlint binary lives there). A `scripts/`-only dependency goes in `scripts/package.json`, not root's. Install normally; never `--legacy-peer-deps`.

## Linting

`npm run lint` (root) runs oxlint (`scripts/node_modules/oxlint`) on `src/` and `demo/` with the root `.oxlintrc.json`. It enforces:

- the React hooks rules: `react-hooks/rules-of-hooks` and `react-hooks/exhaustive-deps` natively, and the v7 "Rules of React" compiler set (set-state-in-effect, refs, purity, immutability, ...) from `eslint-plugin-react-hooks` loaded as a JS plugin under the alias `react-hooks-js` (oxlint reserves the name `react-hooks` for its native port, so a disable comment for a compiler rule reads `react-hooks-js/<rule>`; `react-hooks/exhaustive-deps` and `rules-of-hooks` keep the plain name);
- `no-restricted-globals` (`process`) and, in `demo/`, `no-restricted-imports` (no relative path into `src/`);
- the repo's own rules as JS plugins, through `scripts/lint-plugins/internal-plugin.js` (the `toolcrib-internal/*` rules from `scripts/eslint-rules/theme-tokens.js` and the vendored `eslint-rules/`) and `local-plugin.js` (`toolcrib-local/no-raw-style-writes`). Test files are switched off for these in the last override.

It deliberately does not turn on oxlint's `correctness` category or `eslint-plugin-react`'s recommended set: a trial gave 229 findings, mostly `no-explicit-any` (a style opinion, redundant with `noUnusedLocals`/`noUnusedParameters`) and `react/no-unescaped-entities`. Adding either back is a legitimate future decision, triaged separately. Running the compiler-rules plugin dominates lint time (about 6 s against 0.4 s without it); do not drop it for speed.

**Rule tests run under oxlint, not ESLint.** `npm run test-eslint-rules` runs each `scripts/eslint-rules/*.rule-check.mjs` as a plain `node` script. The per-rule checks use `scripts/eslint-rules/oxlintRuleTester.mjs`, a `RuleTester`-shaped harness: `new RuleTester(config).run(name, rule, { valid, invalid })` takes the same case tables ESLint's did (`code`, `options`, `filename`, `errors` as a message string or RegExp with optional `line`/`column`), writes each case to a temp file, lints the table with one oxlint process and compares. No `parser` means a `.jsx` file; `parser: typescriptParser` means `.tsx`. `await` each `run()`. `oxlint-repo-config.rule-check.mjs` proves every rule in `.oxlintrc.json` fires on a seeded violation and stays quiet on a clean case, through the real config and file scopes. `plugin.rule-check.mjs` also loads the vendored plugin through an ESLint flat config (the `eslint` in `scripts/package.json` exists for that check and as the peer of `eslint-plugin-react-hooks`).

If a genuine finding cannot be fixed without real behavioral risk (e.g. a legitimate "subscribe to an external system" effect that also needs an eager initial read), use a targeted `eslint-disable-next-line` (oxlint honours that spelling) with a comment explaining why. The directive must be the line immediately before the flagged code, not the first line of a multi-line comment block: otherwise it disables the wrong line and is reported as unused.

**A new or edited `.github/workflows/*.yml` has its own lint, not covered by `npm run lint`.** `ci.yml`'s `actionlint` job runs `npx --yes github-actionlint@<pinned version>` (real GitHub Actions semantics, plus `shellcheck` on every `run:` block on `ubuntu-latest`). Run the same command locally, matching the version pin in `ci.yml`, before pushing a workflow change. Example: `gemini-audit.yml` first failed CI on shellcheck SC2129 (four separate `>> "$GITHUB_OUTPUT"` redirects instead of one grouped `{ ... } >> "$GITHUB_OUTPUT"` block), which `npm test`/`tsc` cannot see.

## Cutting a release

Only when the maintainer explicitly asks for a version bump; never proactively. **Before touching `package.json`'s version, running `npm version`, or pushing a `v*` tag, read [RELEASING.md](RELEASING.md) in full; it is the procedure.** It is separate because it is invoked at one rare, maintainer-initiated moment.
