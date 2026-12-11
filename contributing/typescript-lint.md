# TypeScript and linting

Index: [AGENTS.md](../AGENTS.md). Read this before bumping a dependency, editing ESLint config, or changing a workflow file.

## TypeScript

Full TypeScript coverage on everything (it keeps a consuming AI from hallucinating props or types). Run `npx tsc` (root; `noEmit`) before considering a change done.

- **Root `typescript` is `7.x`; `scripts/` is pinned separately to `6.0.3` in `scripts/package.json`.** Reason: TypeScript 7's package export is only `{ version, versionMajorMinor }`; `createSourceFile`, `ScriptTarget`, `isVariableStatement` and the rest of the classic Compiler API that `scripts/lib/extract.js` uses for manifest/docs generation are absent (removed, not renamed). `extract.js` was the only breakage in a whole-repo trial. Node resolves `import ts from 'typescript'` from the importing file's directory, so `scripts/generate-manifest.js` gets `6.0.3` from `scripts/node_modules` with no workspace tooling.
- `scripts/` needs its own `npm install`, separate from root's; a fresh clone or CI job running only root's `npm ci` lacks `scripts/node_modules`. A second `scripts/` dependency goes in `scripts/package.json`, not root's.
- Do not bump `scripts/package.json`'s `typescript` past `6.x` without confirming `extract.js`'s classic-API surface still exists in the target version.

## Linting

`npm run lint` (root) runs ESLint on `src/`/`demo/`, scoped to `eslint-plugin-react-hooks`' rules (rules-of-hooks, exhaustive-deps, and the v7 "Rules of React" set: set-state-in-effect, refs, purity, ...), plus the repo's own rules in `eslint-rules/`. It deliberately excludes `typescript-eslint`'s and `eslint-plugin-react`'s recommended presets: a trial gave 229 findings, mostly `no-explicit-any` (a style opinion, redundant with `noUnusedLocals`/`noUnusedParameters`) and `react/no-unescaped-entities`. Adding either back is a legitimate future decision, triaged separately.

**`eslint`/`typescript-eslint` live in `scripts/package.json`, not root's.** `typescript-eslint` hard-fails against TS 7 (`"typescript-eslint does not support TS 7.0"`; the same Compiler-API removal as `extract.js`), so it joined `scripts/`' isolated `typescript@6.x`. Root's `"lint"` script invokes `node scripts/node_modules/eslint/bin/eslint.js --config scripts/eslint.config.js src demo` directly, not `npm --prefix scripts`. Two facts, both documented in `scripts/eslint.config.js`'s header:
1. With `--config <path>`, flat config resolves its base path (what `files`/`ignores` match against) from `cwd`, not the config's location (`basePath = cwd` unconditionally in eslint's `config-loader.js`). Running with cwd = `scripts/` silently ignored every root `src/`/`demo/` file. Keep cwd at root; the config file lives in `scripts/` only so its `import 'typescript-eslint'` resolves from that directory's `node_modules` (module resolution follows the importing file, independent of cwd).
2. A leading `../` in a `files`/`ignores` glob is unreliable, and so is an absolute path built with `path.join`/`path.resolve` on Windows: `@eslint/config-array` matches by `path.relative(basePath, fullPath)` so an absolute pattern never matches, and Windows backslashes are glob escape characters that neuter `**`/`*`. Keep new entries plain relative-to-root strings (`'src/**/*.{ts,tsx}'`).

If a genuine finding cannot be fixed without real behavioral risk (e.g. a legitimate "subscribe to an external system" effect that also needs an eager initial read), use a targeted `eslint-disable-next-line` with a comment explaining why. The directive must be the line immediately before the flagged code, not the first line of a multi-line comment block: otherwise ESLint disables the wrong line and reports the directive as unused.

**A new or edited `.github/workflows/*.yml` has its own lint, not covered by `npm run lint`.** `ci.yml`'s `actionlint` job runs `npx --yes github-actionlint@<pinned version>` (real GitHub Actions semantics, plus `shellcheck` on every `run:` block on `ubuntu-latest`). Run the same command locally, matching the version pin in `ci.yml`, before pushing a workflow change. Example: `gemini-audit.yml` first failed CI on shellcheck SC2129 (four separate `>> "$GITHUB_OUTPUT"` redirects instead of one grouped `{ ... } >> "$GITHUB_OUTPUT"` block), which `npm test`/`tsc` cannot see.

## Cutting a release

Only when the maintainer explicitly asks for a version bump; never proactively. **Before touching `package.json`'s version, running `npm version`, or pushing a `v*` tag, read [RELEASING.md](RELEASING.md) in full; it is the procedure.** It is separate because it is invoked at one rare, maintainer-initiated moment.
