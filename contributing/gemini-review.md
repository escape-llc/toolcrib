# Gemini PR review and the weekly audit

Index: [AGENTS.md](../AGENTS.md). Read this before merging any PR, and before changing `gemini-review.yml` or `gemini-audit.yml`.

## Gemini PR review

`.github/workflows/gemini-review.yml` posts a best-effort review comment on every same-repo, non-Dependabot PR (#176). Before a change beyond a trivial one, check recent PRs for an unactioned comment: `gh pr list --state all --limit 15 --json number,title,comments`. A finding worth acting on is filed as an issue and fixed through the normal issue -> branch -> PR cycle, never edited into a merged PR. A "nothing to flag" comment on an open PR still gets a resolution reply with `findings: []` (below).

**Gemini review rules:**
- The `review` job is a required status check on `main` (#283; supersedes #176's "not required"). Real runs finish in about a minute, so requiring it costs no wait.
- The job never fails on Gemini's free-text judgment: a finding and a "nothing to flag" both report success. It does fail on a genuine tool/API error (quota, auth, infra, timeout); the `Run Gemini review` step has no `continue-on-error`. Reason: otherwise an API failure is indistinguishable from "reviewed, nothing to flag", which defeats the required check. The evaluate-and-reply discipline below does the real gating.
- Read and evaluate every Gemini finding before merging, whatever the rest of CI says. A true finding ignored because CI was green is as bad as a false one repeated (#283: a real path-traversal gap, `path.basename('..') === '..'` slipping past `mock-github-server.js`'s `path.basename(x) !== x` guard, fixed in `64cb68e`; #278: a false markdown-indentation claim).
- Post every resolution back onto the same PR thread ("verified false positive, because ...", "fixed in `<commit>`", "not applicable because ..."). The workflow feeds each run the PR's prior comment history, so a settled finding is not repeated only if the resolution is in that history. A silently-rejected finding is regenerated on the next push (#278).
- Each Gemini review comment opens with a collapsed **Review metadata** `<details>` block holding fenced YAML (`kind: gemini-review`, model, PR, head SHA, run id, input sizes) (#541). It is visible, not a hidden HTML comment, by the maintainer's call. A resolution reply opens with a matching block (one entry per finding), then the prose, so accuracy per model is a join on `run_id`. The prose is what later Gemini runs read; the block is what analysis reads:

````
<details><summary>Resolution metadata</summary>

```yaml
kind: review-resolution
schema: 2
review_run_id: "36244736133"    # the run_id from the gemini-review block being answered
author_model: claude-opus-5-5   # the model writing this reply (the resolver, not the reviewer)
findings:
  - verdict: confirmed          # confirmed | false-positive | not-applicable | duplicate | missed
    behavioural: true           # the finding claims the code's output or runtime behaviour is wrong
    fixed_in: "64cb68e"         # commit, when confirmed and fixed
  - verdict: false-positive
    behavioural: true
    evidence: test              # test | citation | argument (TEST_FIRST step 7)
    probe: contract-test        # contract-test | pinned-only | none | n/a: what failed when the suggested change was applied
    third_agent: T              # T | F | U, only when a third agent was run
    misreading: comment-only-intent   # short class slug for a refuted finding (the misreading corpus)
  - verdict: not-applicable
    behavioural: false
    probe: n/a
```

</details>
````

- **Schema 2 fields** (#1275). Schema 1 replies stay valid; they carry only `verdict` and `fixed_in`.
  - `evidence` and `probe` record TEST_FIRST step 7's probe of a refuted behavioural finding. A refutation with `evidence: argument` is unknown, not closed.
  - `misreading` classes the refuted finding by how the reviewer misread the code, for example `css-keyword-as-literal`, `comment-only-intent` or `stale-dependency-knowledge`. Reuse an existing slug when one fits. The classes brief future step-0b misreaders.
  - When a refutation later proves wrong, a new reply restates every finding with `overturned: true` on that entry. A later reply always replaces the earlier one for analysis, so it repeats every finding, not only the changed one.
  - Quote SHAs and run ids. Unquoted, YAML can read an all-digit SHA, or one like `3e45678`, as a number.
- A "nothing to flag" review still gets a reply, with `findings: []`, so every review joins to a resolution. When a careful pass found something it missed, list `verdict: missed` entries describing the miss instead.
- Only a fenced `yaml` block inside `<details>` is metadata. A fence outside `<details>`, or a block quoted inside a longer fence as here, is documentation. `scripts/collect-metadata.js` collects the blocks (see `contributing/TEST_FIRST.md`, "Process metadata").
- **`no-reviewer` label** (#543): an explicit, visible opt-out for a PR under rapid exploratory iteration, to avoid spending real Gemini API budget on guesses. `gemini-review.yml`'s `if:` skips the job when the PR carries it (`review` reports skipped, not failing, so it is not a silent bypass). Apply it before a push you know is not the final diff: `gh pr edit <n> --add-label no-reviewer`.
  1. The `if:` reads the triggering push's own event snapshot. A label added or removed after a push does not affect that push's run; add it as early as possible (ideally before the first push that needs it).
  2. Removing the label does not retrigger a review: the workflow listens only for `pull_request: [opened, synchronize]`. Remove the label before the final push, then push for real (an empty commit, `git commit --allow-empty`, is fine). That final push's review is the one read before merge.

## Weekly scheduled Gemini codebase audit

`.github/workflows/gemini-audit.yml` (#407) reviews one fixed segment of the repo per week on a 13-week rotation and files a normal GitHub issue only when it finds something real; triage is the standard issue -> branch -> PR cycle. It exists because the PR review only sees one diff, so merged code is otherwise never looked at again, and a whole-repo review would be shallow or an untriaged dump.

- **Segments:** `scripts/lib/auditSegments.js`'s `SEGMENTS` (13). They follow `@manifestCategory`'s five-way split, with Data Display and Form Controls each split in two, plus non-component subsystems (theme engine, event bus/observer, CLI, MCP, build tooling, test infra/demo).
- **Selection:** `(ISO week number - 1) mod 13`. Deterministic from the calendar; there is no persisted rotation state.
- **File lists:** a component-shaped segment's list is never hand-typed. `scripts/audit-segment.js` resolves it at run time with the same TypeScript-Compiler-API scan `generate-manifest.js` uses (`scripts/lib/extract.js`'s `listSourceFiles`/`parse`/`findComponentDeclarations`). Only the two categories' sub-split (which component is in which half) is hand-maintained; `findCategorySplitDrift()` cross-checks it against the manifest each run and logs a warning (never a hard failure) for an unassigned component. A directory-shaped segment resolves via `git ls-files`, filtered to a reviewable-text extension allowlist (an unfiltered walk hands Gemini binaries and lockfiles).
- **Trust model** is `gemini-review.yml`'s: Gemini gets one tool (`read_file`), no shell/write access, and never acts on its own. Issue creation is a separate code-controlled step keyed on Gemini's plain-text output; a literal `NO_FINDINGS` first line files nothing.
- **Prompt:** points Gemini at the "Standing rules" in [lessons.md](lessons.md) and the topic files of `contributing/` as a checklist of known defect shapes. It must require confirming the mechanism from the bundled source and naming the concrete failure, because the checklist produces false positives otherwise (#852, #860: 3 of 4 failed findings matched a rule's code shape where its mechanism did not operate, e.g. an explicit `undefined` where the Base UI part owns no value to erase, `flex-shrink` on an item whose minimum size cannot resolve to 0). Keep that requirement whenever a rule is added to the list.
- **Labels:** every filed issue carries `gemini-audit` and `reviewed`. Treat such an issue as this workflow's output: verify each finding against current source before acting, and reply/close per finding.
- **Failures:** the Gemini audit step fails the job on a genuine tool/API error (quota, auth, infra, timeout), never on Gemini's free-text judgment; a `NO_FINDINGS` week stays a clean success. Reason: a swallowed error would burn a whole rotation slot with no trace, and a failed scheduled run is what reliably reaches a maintainer. The workflow has two separate trailing steps so the two outcomes cannot collapse into one log line.
