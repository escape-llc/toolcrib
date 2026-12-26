# Contributing to Toolcrib

This file is for whoever (human or AI) works **on** this repo: adding components, fixing bugs, extending the CLI. It is an index: the non-negotiables below always hold, and the table says which file to read for the task at hand. If you are building an app that **uses** toolcrib, read `ai-docs/CORE.md` plus `ai-docs/NEW_APP.md` or `ai-docs/REFACTOR_APP.md` instead; those ship to consumers.

## What this is

`toolcrib` is a React component library built for AI code generation: slot-based components, a typed event bus, an HSV-derived CSS-variable theme system and a Zod-driven form engine. The toolkit (`src/theme`, `src/eventBus`, `src/observer`, `src/components/**`) is not an npm package; `toolcrib init` vendors it, plus `ai-docs/`, into a consumer's project as reviewable patches wired to a `#toolcrib` import. `src/` is only toolkit source; `demo/`, `index.html` and this file are the repo's own harness and are never vendored. `demo/` imports the toolkit only via `#toolcrib`, never a relative path into `src/`, so the demo breaks the way a consumer's build would when the barrel misses an export.

## Non-negotiables

- **Test-first:** read `contributing/TEST_FIRST.md` in full before any change that adds or changes tests.
- **Laws and kits:** every code change, tested or not, surveys `contributing/LAWS.md` and `contributing/KITS.md` and lists what applies on its issue (`contributing/WORKFLOW.md` step 1). A change that touches no tests is still bound by the laws, and still reuses kits rather than writing them again.
- **Workflow:** every change goes issue -> branch -> PR -> CI green -> merge (`contributing/WORKFLOW.md`), never a direct commit to `main`.
- **Windows:** run commands with PowerShell, not Bash; change files with the Edit/Write tools, never scripts or `Set-Content`.
- **No compat shims:** consumers get reviewed diffs, so breaking a vendored API is ordinary evolution.
- **No `style`/`className`** on any component; use `overrides` and the theme.
- **`'use client'`** is the first line of any file that uses hooks, context or browser APIs.
- **Generated files are never hand-edited:** change the source or template and regenerate (manifest, CORE.md, `llms*.txt`, `src/index.ts`, `security-advisories.json`).
- **Never cite the private plans folder** in a tracked file; cite an issue, PR, Discussion or contributor-doc heading.
- **Gemini review:** read every finding and post a tagged resolution reply on the PR before merging.
- **TypeScript:** one version (7.x) in root and `scripts/`; generators reach it through `scripts/lib/ts.js`; lint is oxlint (`.oxlintrc.json`).

## Core rules

Component, theme and event-bus rules for apps live in `ai-docs/CORE.md`; do not duplicate them here.

## When you are doing X, read Y

| When you are... | Read |
|---|---|
| Writing or changing any test | `contributing/testing.md`, `contributing/TEST_FIRST.md`, `contributing/LAWS.md`, `contributing/KITS.md` |
| Running commands or writing files on Windows | `contributing/windows.md` |
| Reviewing, resolving or merging a PR; touching the Gemini workflows | `contributing/gemini-review.md` |
| Adding or documenting a component, changing a generator, `src/index.ts` or `ai-docs/` | `contributing/generated-files.md` |
| Styling, theme slices, overrides, `{...props}` spreads, color roles | `contributing/theme.md` |
| Changing a public API, a Form control or `data-*` forwarding | `contributing/components.md` |
| Touching `cli/`, release packaging, `eslint-rules/`, `'use client'` | `contributing/distribution.md` |
| Bumping TypeScript or dependencies, editing lint config or a workflow | `contributing/typescript-lint.md` |
| Writing a new rule or lesson into a contributor doc | `contributing/lessons.md` |
| Starting work from a ticket, or closing a session | `contributing/WORKFLOW.md`, `contributing/SESSION_SUMMARIES.md` |
| Cutting a release (only when asked) | `contributing/RELEASING.md` |
| Registering a reusable internal pattern | `contributing/KITS.md` |
| Writing a design doc | `design/README.md` |
| Working in `cli/` or `mcp/` | `cli/CONTRIBUTING.md`, `mcp/CONTRIBUTING.md` |
