# Contributing to Toolcrib

Toolcrib expects to be contributed to through an AI-guided session, not a
human editing files freehand and opening a PR from memory. Point an AI
coding agent (Claude Code or an equivalent) at this repo and let it work
from the instructions already written into the repo for exactly that
purpose — the same instructions any AI session working on this codebase is
already required to follow:

- **[AGENTS.md](AGENTS.md)** — the component library itself: the
  `ThemeSlice` pattern, how to add a component correctly (slice + tests +
  manifest entry), the JSDoc tagging conventions the manifest/docs
  generation pipeline depends on, and the generate → review →
  apply-what-review-missed → taste-check workflow this repo's history
  already follows.
- **[cli/CONTRIBUTING.md](cli/CONTRIBUTING.md)** — the `toolcrib` CLI
  (`cli/`) specifically: local development, the integration test harness,
  and publishing. A separate, independently-versioned npm package from the
  toolkit itself — see `AGENTS.md`'s own note on why they aren't merged.
- **[mcp/CONTRIBUTING.md](mcp/CONTRIBUTING.md)** — the `toolcrib-mcp`
  local MCP server (`mcp/`) specifically: local development, the
  in-process/subprocess test setup, and publishing. Also its own
  independently-versioned npm package, with its own release cadence
  decoupled from toolcrib's own content releases — see `AGENTS.md`'s MCP
  section for why.
- **[WORKFLOW.md](WORKFLOW.md)** — how a real change actually gets from
  idea to merged: issue, branch, PR, CI-green, squash-merge, close, sync.
  The process this repo expects every real change to follow, not just a
  style preference.
- **[SESSION_SUMMARIES.md](SESSION_SUMMARIES.md)** — how a session closes
  out: posting an honest writeup (including friction) of what changed to
  GitHub Discussions, so the next session — and anyone watching the
  project — has a real record to work from.
- **[TEST_FIRST.md](TEST_FIRST.md)** — the standing test-first policy:
  tests come from independent authors with expected answers from outside
  the code, an implementer never edits them, and disputes are settled on
  proof. Read in full before any change that adds or changes tests.
- **[LAWS.md](LAWS.md)** — the register of laws `TEST_FIRST.md` asks
  for: each law the code must obey, its source outside the code, and
  whether a test checks it generally, by example, or not at all.
- **[design/README.md](design/README.md)** — the format of the `design/`
  docs, which describe each subsystem in the present tense, and of
  `KITS.md`; `npm run lint-design-refs` checks both.
- **[RELEASING.md](RELEASING.md)** — the full version-bump/tag/publish
  sequence, split out of `AGENTS.md` since it's invoked at exactly one
  specific, rare, maintainer-initiated moment. Read only when the
  maintainer explicitly asks for a version bump.

If you're building an app that *uses* Toolcrib rather than working on
Toolcrib itself, this is also the wrong file — see `ai-docs/CORE.md` after
running `toolcrib init`.
