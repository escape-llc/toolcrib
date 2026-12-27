# Toolcrib — Contributor Workflow

How a real change to this repo actually gets from "idea" to "merged," for whoever (human or AI) is doing the work. This is process, not component conventions — see `AGENTS.md` and `contributing/` for those. Standing default, confirmed by the maintainer: every real change goes through this sequence, not a direct commit to `main`.

## Expected tools

Every step below assumes these are installed and working.

- **Verify `gh` (GitHub CLI) is authenticated before starting: `gh auth status`; run `gh auth login` first if it fails.** The sequence uses it for issue/PR creation and labeling, CI status, review comments and merging. No alternate path through the GitHub web UI is documented.
- **`git`, `node`, `npm`, and `npx` are assumed present and working, same as `gh`** — not called out per-step below. CI pins Node 24 (`.github/workflows/ci.yml`'s `node-version`; `cli/` and `mcp/` declare `^24.15.0 || >=26.0.0`); match that locally to avoid a version mismatch surfacing only in a GitHub Actions run rather than on your own machine. `cli/` and `mcp/` each have their own independent `package.json`/`node_modules` — a root `npm install` doesn't populate either; see `AGENTS.md`'s own notes on why they're deliberately isolated.

Situational, not needed for most changes — see the section named for each: `contributing/windows.md`'s "Dev machine is Windows" (PowerShell over Bash on this repo's primary dev machine) and its CRLF/line-ending notes (a `python3` one-liner is fine for read-only inspection, never for writing a file — see that section for why).

## The sequence

**A work item is one issue, one conversation and one PR.** Do not break it across several of any of these. Work found along the way that belongs to the item is added to its issue's scope, not filed as a follow-up; ask the maintainer before filing anything that looks unrelated. Subagents working within the conversation do not split it. (#1303)

1. **Open an issue** describing what's changing and why. Label it with whatever existing labels fit (`gh label list` for the current set) via `gh issue edit <N> --add-label "x,y"` — don't leave it unlabeled, and don't invent a new label without asking first. Every issue that changes code carries a `Laws:` line and a `Kits:` line, whether or not it adds tests: search `contributing/LAWS.md` and `contributing/KITS.md` for the files, functions and patterns the change touches, and list what applies by ID or slug, or "none apply". A change that adds or changes tests then follows `contributing/TEST_FIRST.md` step 0, which is the same survey in full.
2. **Branch off an up-to-date `main`** (`git checkout main && git pull --ff-only` first — never branch off a stale local copy).
3. **Make the change, verify it locally** before pushing — the relevant subset of: `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run check-manifest`/`check-docs`/`check-index`. Files that none of these validate (workflow YAML, docs) need their own check: see the Operational Log below.
4. **Commit**, message ending with the `Co-Authored-By` trailer this session's attribution requires. Reference the issue number in the commit body if it clarifies which change it's part of.
5. **Push, open a PR** referencing the issue. Body gets a `## Summary` and a `## Test plan` — the test plan should say what was actually verified, not just what should theoretically pass. Use `Closes #N` only when this PR is the *whole* fix (see the Operational Log below). Label it the same way as its issue (`gh pr edit <N> --add-label "x,y"`). **An AI-authored PR description ends with a visible model footer:** one line, exactly `Model: <model-id> · Harness: <harness>` (e.g. `Model: claude-opus-5-5 · Harness: Claude Code`), placed just before any attribution line. It is visible, not hidden, so readers see authorship directly, and its fixed format keeps it parseable for comparing sessions across models.
6. **Wait for CI to go green before merging — always.** Never merge on "the diff looks right" alone. Run `npm run ci-complete -- <PR> --timeout 1800`: it reads the required checks from branch protection and waits until every one has finished (exit 0 all passed, 1 one failed, 2 error or timeout). A tool's own watch command can return while required checks are still pending; this one cannot, and it needs no edit when a check becomes required.
7. **Squash-merge, delete the branch** (`gh pr merge <N> --squash --delete-branch`).
8. **Close the issue** if the merge didn't already auto-close it via `Closes #N`.
9. **Sync local `main`** (`git checkout main && git pull --ff-only`) and drop the now-merged local branch ref.
10. **Post a session summary to GitHub Discussions**, per `contributing/SESSION_SUMMARIES.md`'s own template and cadence — one per commit-worthy checkpoint, not one per session.

Not every one-line typo fix needs the full ceremony — but a real change (new behavior, a real bug fix, a config/infra change) does, by default. When in doubt, run the sequence; the cost of an extra issue/PR is low, the cost of an undocumented direct-to-`main` change is a future session with no idea why something is the way it is.

## A literal per-issue checklist, not just this file's prose

In a long session the numbered sequence stops being applied in full even though its text stays available, because recalling the right step at the right moment is a separate failure from the text being missing.

At the start of each issue's work, write a literal checklist file into the session's scratchpad directory (never into the repo; it is a personal tracking aid, not a project artifact) using the template below. Update it, rather than recalling it, at each real transition (CI going green, right before merging, right after posting the summary). A file that can be re-read anchors state better than re-deriving "where was I" from history, and it survives a mid-session compaction.

```markdown
- [ ] Checked recent Discussions (AI Session Summaries category) and recent PRs' Gemini comments for anything relevant before starting
- [ ] Issue filed/labeled
- [ ] Branched off a freshly-synced main
- [ ] Change made; verified locally (npm test, npx tsc --noEmit, npm run lint, check-manifest/check-docs/check-index as relevant)
- [ ] Committed with the Co-Authored-By trailer, pushed
- [ ] PR opened (Closes #N only if this PR is the whole fix), labeled, `Model: … · Harness: …` footer present
- [ ] CI green
- [ ] Gemini's review CONTENT actually read (not just the review check's pass/fail) -- every finding evaluated and replied to on the thread; confirmed-true ones fixed, false positives replied to with the actual verification; each refuted behavioural finding probed (TEST_FIRST step 7) and the reply's schema-2 block filled in, `findings: []` when there were none
- [ ] Every `step-report` on the issue carries usage: each agent's block edited to add `tokens`, `tool_uses` and `duration_ms` from the harness report, and an arbiter block posted with `tokens` and `cache_read_tokens` (`contributing/TEST_FIRST.md`, "Process metadata"); a work item with no agents still gets the arbiter block
- [ ] Squash-merged, branch deleted, issue closed
- [ ] Local main synced
- [ ] Session summary posted to Discussions, back-link comment left on the PR
```

The checklist is a tracking aid only. The numbered sequence above (and `contributing/SESSION_SUMMARIES.md`'s template for the last step) stays the source of truth for what the steps are.

## Handling a Consumer Patches discussion

`toolcrib export-patches --post` (documented in `cli/README.md`) posts one consumer contribution per discussion, in the **Consumer Patches** category. The category is open-ended, so anyone can post to it. Cached ids: repository `R_kgDOTwhGaA`, category `DIC_kwDOTwhGaM4DKwRA` (also in `cli/src/lib/discussions.js`).

1. **Triage each `[consumer-patch]` discussion.** Read its metadata block and readiness checklist. Note the `base_version` and each file's `intent:` line.
2. **Review the patches against the release they were made from.** Create a detached worktree of `v<base_version>` (`git worktree add --detach <dir> v<base_version>`), then `git apply` the folder's patches in order inside it. Remove the worktree when you're done (`git worktree remove <dir>`).
3. **Rewrite the change against `main` instead of applying it.** Open an issue and follow the normal sequence above. The consumer is usually behind `main`, so the patch may not apply cleanly, and it may conflict with later changes even when it does.
4. **Reply on the discussion with a resolution block.** Put the block first, then a short prose explanation. Use `verdict: accepted` (merged as proposed), `adapted` (merged in a different form), or `declined` (not merged; say why). Set `issue` to the issue number. Set `shipped_in` only once that release is out.

````
<details><summary>Resolution metadata</summary>

```yaml
kind: patch-resolution
schema: 1
verdict: accepted        # accepted | adapted | declined
issue: 912
shipped_in: 0.17.0       # once released
```

</details>
````

5. **Consider the need before declining a `customization`.** A recurring `customization` usually means a missing theme override, slot or prop. Ask whether a general addition covers it before you decline.

## Operational Log & Run-Time Guidance

Rules this sequence has needed, one entry each, in the shape set by `contributing/lessons.md`. Fold a new lesson into an existing entry when it shares that entry's root cause.

- **Step 7 and repo settings: get explicit authorization for the specific change.** Repo secrets, PATs and branch-protection changes need the maintainer's explicit go-ahead on that specific change before you attempt it. A `gh api` branch-protection update or `gh pr merge --auto` was denied by the harness classifier without that go-ahead and succeeded with it, so do not cite "always blocked" as settled fact; check current behavior. Creating a PAT or toggling a setting through the web UI is not possible for an AI session. (#166, #173)

- **Step 3: find something that parses every file type `npm test`, `npm run lint` and `tsc` never touch.** `npm run lint` covers only `src`/`demo`, not `.github/workflows/*.yml` or the docs. CI's `actionlint` job (GitHub Actions schema and semantics, plus `shellcheck` on every `run:` block) and `link-check` job (`lychee`, dead cross-reference links in `AGENTS.md`/`WORKFLOW.md`/etc.) run on every push and PR. For a quick local check before pushing, `npx js-yaml <file>` still works. Do not let CI be a config file's first real validation. (#189)

- **Step 6: fix mechanical generated-file drift on the same branch.** If CI fails because a generated file fell behind its own source (e.g. `llms-full.txt`, which embeds `README.md` verbatim, after an unrelated README edit), regenerate it (`node scripts/generate-docs.js --write`) and commit to the same PR instead of opening a second one. Do this only when the fix is purely mechanical; never fold a second real behavior change into an unrelated PR. (#167)

- **Step 5: use `Closes #N` only when the PR is the whole fix.** Otherwise write `Part of #N`: `Closes` auto-closes the issue on merge regardless of what is left, for example a repo-settings change the maintainer applies separately. (#173)

- **Step 7: a green PR that `gh pr merge` refuses is out of date, so update the branch.** The error `4 of 4 required status checks are expected` with every check green means `main` advanced since the branch's required checks last ran (`strict: true` requires the branch itself to be current). The error does not name this cause. Expect it whenever PRs land in quick succession. Update the branch, wait for the fresh CI run to go green, then merge: `git fetch origin && git checkout <branch> && git merge origin/main --no-edit && git push`. Do not retry the merge. (#183, #198)

- **Step 6: do not assume a failed required check is a regression, and do not assume it is a flake.** Before re-running, (1) confirm the failing test has no plausible connection to the PR's diff, and (2) check whether the same test passed on other same-day `e2e` runs (`gh run view --log` on a recent run, grep the test name). Then re-run only the failed job: `gh run rerun <run-id> --failed`. Never bypass the required check. A second failure after a re-run means stop assuming flake and investigate (`contributing/testing.md`, "e2e: wait for a real signal, never a fixed sleep"). The example was the WebKit focus-visible-ring test in `e2e/interaction-states.spec.ts`, which used a fixed `waitForTimeout`.
