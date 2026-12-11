# Contributing to Toolcrib

Toolcrib expects to be contributed to through an AI-guided session, not a
human editing files freehand and opening a PR from memory. Point an AI
coding agent (Claude Code or an equivalent) at this repo and let it work
from the instructions already written into the repo for exactly that
purpose — the same instructions any AI session working on this codebase is
already required to follow.

**Start with [AGENTS.md](AGENTS.md)**: a short index of non-negotiables and a
table of which file to read for the task at hand. The detail lives in
`contributing/`:

- **[contributing/windows.md](contributing/windows.md)** — PowerShell over
  Bash, file-writing and line-ending traps on the Windows dev machine.
- **[contributing/gemini-review.md](contributing/gemini-review.md)** — reading
  and resolving the Gemini PR review, the `no-reviewer` label, and the weekly
  Gemini audit.
- **[contributing/generated-files.md](contributing/generated-files.md)** —
  documenting a component for the manifest, and the generated CORE.md,
  `llms*.txt`, `src/index.ts`, build graph and security advisories.
- **[contributing/theme.md](contributing/theme.md)** — color roles, style
  overrides, `{...props}` spread ordering, focus ring.
- **[contributing/components.md](contributing/components.md)** — no
  compatibility shims, the Form contract, `data-*` forwarding.
- **[contributing/testing.md](contributing/testing.md)** — the test-first
  summary, `act()`, jsdom, Base UI and React Aria tests, e2e waits.
- **[contributing/distribution.md](contributing/distribution.md)** — CLI path
  handling, zip entries, BOM, managed fences, `'use client'`, vendored lint rules.
- **[contributing/typescript-lint.md](contributing/typescript-lint.md)** — the
  root/`scripts/` TypeScript split, linting, and the pointer to releasing.
- **[contributing/lessons.md](contributing/lessons.md)** — how to write a new
  rule or lesson into a contributor doc.
- **[contributing/WORKFLOW.md](contributing/WORKFLOW.md)** — how a real change
  actually gets from idea to merged: issue, branch, PR, CI-green, squash-merge,
  close, sync.
- **[contributing/SESSION_SUMMARIES.md](contributing/SESSION_SUMMARIES.md)** —
  how a session closes out: posting an honest writeup (including friction) to
  GitHub Discussions.
- **[contributing/TEST_FIRST.md](contributing/TEST_FIRST.md)** — the standing
  test-first policy. Read in full before any change that adds or changes tests.
- **[contributing/LAWS.md](contributing/LAWS.md)** — the register of laws
  `TEST_FIRST.md` asks for, with each law's source and whether a test checks it.
- **[contributing/KITS.md](contributing/KITS.md)** — the register of reusable
  internal patterns (kits), by slug.
- **[contributing/RELEASING.md](contributing/RELEASING.md)** — the full
  version-bump/tag/publish sequence. Read only when the maintainer explicitly
  asks for a version bump.
- **[design/README.md](design/README.md)** — the format of the `design/` docs,
  which describe each subsystem in the present tense; `npm run lint-design-refs`
  checks them and `contributing/KITS.md`.
- **[cli/CONTRIBUTING.md](cli/CONTRIBUTING.md)** — the `toolcrib` CLI
  specifically: local development, the integration test harness, and
  publishing. A separate, independently-versioned npm package; see
  `contributing/testing.md` for why `cli/` is not merged into root.
- **[mcp/CONTRIBUTING.md](mcp/CONTRIBUTING.md)** — the `toolcrib-mcp` local MCP
  server specifically. Also its own independently-versioned npm package; see
  `contributing/generated-files.md` ("mcp/ parser check").

`npm run lint-contributor-docs` keeps `AGENTS.md` at or under 6144 bytes and
checks that every relative link in `AGENTS.md`, this file and `contributing/*.md`
resolves.

If you're building an app that *uses* Toolcrib rather than working on
Toolcrib itself, this is also the wrong file — see `ai-docs/CORE.md` after
running `toolcrib init`.
