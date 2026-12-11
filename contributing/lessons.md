# Writing and keeping lessons

Index: [AGENTS.md](../AGENTS.md). Read this before adding a rule to any contributor doc.

## Generalizing lessons in this file

Write each rule as the underlying mechanism, not the one component or prop where it surfaced. Put it in the topic file for its root cause (not a chronological log). Fold a recurrence into the existing entry instead of adding a disconnected one. Never put entries in generated files (`ai-docs/CORE.md`, `llms*.txt`) or in docs that ship to consumers. "A trailing `{...props}` spread silently overrides anything set before it" ([theme.md](theme.md), "Theme overrides") is the model: found in two unrelated components, recognized the second time because it was written as the mechanism.

**Entry format (#1263, replacing the three-part dated format of #887):**
- The rule, as a fact or instruction, in plain sentences.
- One line of reason, only when it prevents a plausible wrong fix.
- A pointer to where the history lives: an issue (`#123`), a PR or a short commit hash. If none is known, omit it; never invent one.

No incident stories, dates, "updated" paragraphs, superseded reasoning, or who flagged what. A procedure file (`WORKFLOW.md`) keeps its numbered steps at the top and its entries under a closing **Operational Log & Run-Time Guidance** section; it still uses the old format until it is converted.

`SESSION_SUMMARIES.md` is the per-checkpoint prompt for posting a short, honest session writeup (including friction) to GitHub Discussions. `WORKFLOW.md` is the issue -> branch -> PR -> CI-green -> merge -> close -> summary sequence.

## Standing rules

- A wide rename is gated by a repo-wide grep at the end, not by a hand-authored file checklist, which under-enumerates (`SlideOut`->`Drawer`, `d11308e`, found six more occurrences after following the checklist).
- Verify a planning or hand-off document's concrete, checkable claims (field counts, file paths, proposed names) against current source before implementing from it, even when its reasoning is sound.
- Never cite the maintainer's private plans folder in a tracked file. Cite the GitHub issue, PR or Discussion that carries the decision, or a contributor-doc heading. `scripts/check-private-refs.js` (`npm run lint-private-refs`, in `ci.yml`'s `test` job) fails on any tracked line naming that folder, exempting only `.gitignore` and `scripts/usage-report.js` (which uses it as local data storage).
- Contributor docs are an index plus topic files: `AGENTS.md` stays at or under 6144 bytes, and every relative link in `AGENTS.md`, `CONTRIBUTING.md` and `contributing/*.md` must resolve. `npm run lint-contributor-docs` (`scripts/check-contributor-docs.js`, in `ci.yml`'s `test` job) enforces both. A new topic file needs a row in `AGENTS.md`'s table and a line in `CONTRIBUTING.md`.
- Before citing a contributor-doc heading from another file, point at the topic file and heading (`contributing/theme.md`, "Theme overrides"); do not name a heading without its file.

## Reading what is already recorded

Before a change beyond a trivial/mechanical one:
- **Discussions.** Check the last several posts in the "AI Session Summaries" category. Skim titles and dates; fetch the full body (`bodyText`, or `node(id:"...") { ... on Discussion { bodyText } }`) only for relevant ones. A friction point already reported should not be rediscovered. Query with the cached IDs from `SESSION_SUMMARIES.md`:

```
gh api graphql -f query='
query {
  repository(owner: "escape-llc", name: "toolcrib") {
    discussions(categoryId: "DIC_kwDOTwhGaM4DDiVO", first: 10, orderBy: {field: CREATED_AT, direction: DESC}) {
      nodes { title url createdAt }
    }
  }
}'
```

- **Gemini PR reviews.** See [gemini-review.md](gemini-review.md).
