# Test-first by independent authors (standing policy)

Standing policy (#1073). It governs every change that adds or changes tests in this repo. `contributing/testing.md`'s "Testing" section works inside it: "write tests for anything you add" means tests written this way. `AGENTS.md` and `contributing/testing.md` carry a short summary and require reading this file in full before starting such a change.

Goal: no self-affirming tests. A test proves something only if its expected answer comes from outside the code it tests, and it was written by someone who did not write (and does not see) that code.

## Roles
- **Owner**: the human (the maintainer). Rules on design questions; their rulings are recorded in the docs.
- **Arbiter**: the orchestrating session. Settles the proposal, briefs agents, rules on disputes, merges. Never writes the tests or the code of the same change itself; when it does a small fix itself, the tests must be someone else's.
- **Test author**: a subagent that writes tests from the proposal/doc and exported interfaces only, never from the implementation's bodies.
- **Implementer**: a different subagent that makes those tests pass **without editing them**.
- **Third agent**: a fresh, read-only subagent used to advise on disputes (below).

## Tier (tick one at step 0)

- [ ] **F, formulaic:** the contract states exact values or formulas, the code is small and regular, and no real-browser or parser behaviour decides correctness.
- [ ] **U, uncertain:** values left open, behaviour depends on a real browser, a parser or the file system, or an earlier change in this area was wrong.

The tier switches step 5b on or off. The arbiter may change it, with a reason in the issue. (Why two tiers: the test methods converge on tight formulaic contracts and diverge on parsing and browser behaviour.)

## Sequence for new work (checklist)

Each step names its actor and the gate that lets you leave it. Leave a progress comment on the issue after every step (what was done, where the artifact is), so a resumed or replaced agent knows where things stand. Each progress comment carries a `step-report` block (see "Process metadata").

0. **Contract and laws** (arbiter). Write it as the issue: fields, exact defaults, fallbacks, out-of-scope rulings, tier, with owner rulings for anything that is a design choice. Then consult `LAWS.md`: read the section for each area the change touches, and search the register for every file, function and exported name the change affects. List the applicable laws in the issue by ID (`Laws: T03, C10`). For each, say whether the change preserves it, narrows it or changes it; a changed law needs an owner ruling and a register edit. Also list any new law the change introduces (a mathematical object, an invariant, a standard it must follow). If no law applies, say "Laws: none apply" and name the sections checked. Then survey `KITS.md`: for each oracle, collector, formula or helper the work will need, check the register's "Reach for it when" column and list the kits that fit by slug (`Kits: theme-grid, css-evaluators`), or say "Kits: none apply". A listed kit is used, not re-implemented; a retired kit is never listed, its replacement is. Every value in the contract (default, factor, formula, fallback) names its outside source: a spec section, a real-browser measurement, the previous default, or an owner ruling. A value whose only source is the arbiter's judgement is marked "unsourced" and the tier is U. Also list the **update list**: every test, fixture, lint-rule message, generated file and doc that pins a value this change alters (find them by a repo-wide search for the old value, not from memory), and every reader of any shared table, constant or exported name the change touches. *Gate:* every checkable claim verified against current source; every design choice has a ruling; the `Laws:` and `Kits:` lines are present; every value has a source or an "unsourced" mark; the update list is present.
   - 0b. **Multi-view contract review** (mandatory on both tiers). Not a debate: three read-only agents with different jobs, each working alone, ideally on a different model tier from the arbiter. (a) *Reader:* sees only the contract text and lists every question it would need answered before implementing. (b) *Misreader:* writes three to five plausible wrong readings of the contract, each concrete enough to be applied as a code change; this list is frozen before any test exists and is used at step 5. (c) *Source auditor:* checks every concrete claim against current source (each file path, count, type name, the location of each control, the readers of each shared table, the update list) and each value's named source, and checks the premise itself: does the problem the contract solves exist as described, and does the proposed mechanism work where it will run? On tier F the reader and the misreader may be skipped; the source auditor never is. The arbiter rules on what they raise (the owner on design choices, and always when a premise fails) and amends the issue. *Gate:* the reader's questions and the auditor's findings each have a recorded ruling; the misreading list is committed to the issue. Why mandatory: the source audit is the highest-yield step per unit cost: it finds defects (including high-severity ones) at the cost of editing a comment instead of reworking tests and code. Most contract defects are false claims about the existing source.
1. **Author the tests** (test author). From the contract and exported interfaces only; never open the implementation. First, independently re-read the `LAWS.md` sections for the touched areas and report any applicable law the arbiter's list missed; likewise re-read `KITS.md`, build on the listed kits, and report any kit the list missed and every new helper, oracle or fixture generator it wrote that later work could reuse. Write a law-style test (property or exhaustive, never only examples) for every listed law, and cite its ID in the test name or header. **Show each test fails for the right reason** (the missing behaviour, not a setup error). Report the source of each expected value, any API choices (names, fields, signatures; designing the API in tests is fine), any suspected contract error, and any listed law that cannot be tested as a law (and why). *Gate:* committed and pushed; helpers throw on an empty parse (no vacuous pass); every listed law has a test citing its ID.
2. **Review the tests** (arbiter). Are the expected values from outside the code? Are the API choices acceptable? Check each assertion for over-specification: does it check something the contract promises, or an incidental detail (exact message text, an arbitrary ordering, an internal name)? An incidental assertion is a false alarm waiting to happen; remove it or get the contract amended. Rule on every flag, including laws the author added or could not test, and confirm every ID on the `Laws:` line is cited by a test. *Gate:* each flag has a recorded ruling, included in the implementer's brief.
3. **Implement** (implementer). Make the tests pass without editing any test, helper or fixture. If it thinks a test is wrong, it stops and reports its **proof**. Use the listed kits rather than writing a second version of one. List every guess, every existing test that now fails, and every new helper, oracle or pattern it wrote that later work could reuse. *Gate:* new tests pass; `tsc`, lint and the generators are clean.
4. **Update existing tests** (test role). Update stale tests, e2e and demo, with expected values computed from formulas, not copied from output; fix defects in the new tests. A browser-visible change is measured in a real browser before a test is changed. Work from the step-0 update list and finish with a repo-wide search for the old value; the list is a start, the search is the gate. *Gate:* full suite passes twice with zero failures and zero unhandled errors, and the search finds no stale occurrence.
5. **Verify** (arbiter, own runs, quiet machine). Pull; `npx tsc`; `npm run lint`; `node scripts/build-engine.js check --all`; `cd cli && npm test` when `cli/` is touched; `cd mcp && npm test` when `mcp/` is touched; `npm run test-bundle-size`; the full suite; the Playwright e2e suite; mutation proofs (break the code, confirm the tests fail, restore; at least two, and when step 0b froze a misreading list, take them from it and apply as many as is practical). Run locally every check CI runs that can run locally: a regression that only CI sees (the bundle-size budget was one) is a gap in this list, not in the code. An agent's reported numbers are not evidence until reproduced. *Gate:* all green; every proof fails the tests; the restored tree passes.
   - 5b. **Gap-fill** (tier U; optional on F; a reporting step, not a merge gate). Once the change's tests pass, run Stryker on the changed source files only.
     - A tests-only agent sees the survivors and the source, writes no source, and writes tests that kill the survivors.
     - The arbiter triages each survivor as killed, equivalent or out-of-contract, and audits the equivalent labels.
     - Out-of-contract kills go in a `*.pinned.test.ts` file, under "Pinned tests" below. Each assertion's message starts with "pinned behaviour: confirm the change was intended", and every value is evaluated inside its `it` (a value computed at file scope is not attributed to the test by per-test coverage).
     - Stryker is not a merge gate (standing project rule). *Gate:* every survivor classified. The score is reported, not gated.
6. **CI** (arbiter). Open the PR (`Closes #N`). *Gate:* required checks green on the final head. Read a red check; root-cause timeouts and flakes instead of retrying or raising a limit. A failure of the environment itself (a browser download that times out) is cleared by re-running only the failed jobs and is recorded as infrastructure; a failure nobody can explain stays recorded as unknown, never as a flake.
7. **Review** (arbiter). Read the automated review. Verify each finding against source; fix confirmed ones (back to 3 or 4); answer false ones, including claims about code that is not in the diff, with a tagged resolution reply (schema 2, `contributing/gemini-review.md`). Grade each confirmed finding by severity and by the earlier stage that should have caught it, and record both in `pr-metrics`. The automated review stays a required check.
   - **Probe every refuted behavioural finding.** A finding is behavioural when it claims the code's output or runtime behaviour is wrong; comment wording, version facts and style are not, and get `probe: n/a`. Apply the finding's suggested change, run the full suite, and restore the files (`git checkout -- <files>`). Record what failed: `contract-test`, `pinned-only` or `none`.
   - **Evidence level of each refutation**, strongest first: `test` (a contract or law test fails under the probe); `citation` (a fresh read-only agent verified the spec section or `file:line` the refutation relies on); `argument` (anything else). An `argument` refutation is U under "Unknown is a value" and does not close the finding. Settle it with a third agent (read-only, on a different model or tier from the arbiter, given the finding and the arbiter's proof but neither side's conclusion), which returns T, F or U, or by having the test author write a contract test for the disputed behaviour. A U goes to the owner: raise it on the PR and list it in the session summary.
   - **A probe caught by a pinned test or by nothing is a coverage gap.** Add a contract test in this PR (through the test author) or open an issue for one.
   - Checking is spent on refutations, not acceptances: a wrong refutation ships a bug, while a wrong acceptance costs a change that the tests still guard.
   - Review misreadings are counted apart from the step-0b list, in `pr-metrics` `review_misreadings` (probed, caught by a contract test). The step-0b list stays frozen before tests and measures how well the contract foresaw misreadings; review misreadings come after.
   *Gate:* every finding resolved on the thread; no refutation left at `argument` without a third-agent verdict or a contract test.
8. **Merge** (arbiter). Merge, remove the worktree and branch, close the issue, rewrite the settled contract into the relevant `design/` doc as a present-tense description, and move each resolved Q entry to D in the same PR. In the same PR, update `LAWS.md`: set the Coverage column for every law the change tested, add the new laws from step 0 (with their source outside the code), and open a backlog entry for any law covered only by example. Also in the same PR, propose kits: for each reusable helper, oracle or pattern the work produced (from the implementer's and test author's reports and the arbiter's own read of the diff), either add a `KITS.md` row or say in the PR description why it is not a kit (used once, too narrow, or already covered by a kit). A kit a change replaced is marked retired with a pointer to its replacement. Only contract and law tests count toward Coverage; a pinned test never does, because it is derived from the code. The PR description carries a `pr-metrics` block (see "Process metadata"): disputes raised, tests corrected after implementation began, mutation survivors by class (killed, equivalent, out of contract), misreadings caught of those listed, review misreadings probed and caught, kits listed, reused, missed, proposed and retired, and one entry per defect found after step 0 (its class, the stage that introduced it, the stage that first caught it, and its severity), so the next audit does not have to reconstruct them from comments. *Gate for merging:* the register edit is in the PR; a law whose coverage changed without a register edit blocks the merge; every reusable piece the work produced is either a `KITS.md` row or named in the PR description with the reason it is not.

### Loops (where to return to)

- **Contract defect or ambiguity** (raised at 0b, 1, 2 or 3): the arbiter rules (the owner for design choices), amends the issue, and returns to the step that raised it. Neither side resolves it alone. A false premise raised at 0b is the expensive case: stop, rewrite the contract, and take the revised design to the owner before any test is written.
- **Disputed test** (raised at 3 or 4): see "Disputes are settled on proof" below. Return to the step that raised it.
- **Suspended** (owner instruction or a rate limit): note the step and any uncommitted work in the issue. Resume at the same step, and treat work from before the suspension as unreviewed.

### Standing rules

1. One agent per working tree; agents commit only their own paths; no stash across worktrees.
2. The implementer never edits a test; the test role never edits source.
3. A failing check is root-caused: read the log, name the cause, fix the cause.
4. Every step leaves an artifact (a commit, a report, or a recorded ruling). A step with no artifact has not been completed.

### Pinned tests

A pinned test records what the code does today rather than what a contract demands. They are wanted: they catch regressions of behaviour that is currently right. They are labelled, not pre-verified, and a wrong pinned value is corrected like any other test when other work refutes it. Because they are derived from the code, they are evidence of change, never of correctness: they do not set a `LAWS.md` Coverage entry and a mutation score earned by them is not a claim the behaviour is right.

### Unknown is a value (three-valued evaluation)

Every evaluation in this procedure is **T** (established), **F** (refuted) or **U** (unknown), and a U is never silently reported as T. Combine them with Kleene's strong connectives, on the ordering T > U > F: AND is the minimum and OR the maximum of its inputs, and NOT swaps T and F and leaves U alone. So an AND is F if any input is F, T only if every input is T, and U otherwise; NOT U is U. One failure decides regardless of unknowns, and one unknown stops a result being T.

| Evaluation | T | F | U |
|---|---|---|---|
| Contract value | has an outside source | contradicted by its source | unsourced |
| Contract as a whole | every value T | any value F | any value U (tier U) |
| A test | passes and checks something | fails | vacuous, skipped, timed out, flaky, or an unhandled error |
| Mutant | killed | survived and not equivalent | equivalent but not proven so, or timed out |
| `LAWS.md` Coverage | covered by a law test | not covered | covered only by example |
| Third-agent verdict | proof holds | proof fails | cannot be verified |
| Merge gate | every gate T | any gate F | any gate U (blocks, like F) |

Consequences:
- Report a mutation score as an interval: the lower bound counts every U mutant as a miss, the upper counts it as caught. The equivalence audit is the act of turning a U into a T or an F.
- A vacuous test is U, not a pass.
- A dispute may end in U ("cannot be verified yet"). That goes to the owner with what would settle it; it is not resolved by default in either direction.
- Evidence is weighed by its value: an F from a reproduced run outweighs any number of U, and an agent's unreproduced claim is U until the arbiter reproduces it.
- This is a reporting convention, not tooling: a table and an AND rule.

### Why these rules (error vocabulary)

Treat the suite as a detector for "is this code wrong?". A *Type I* error is a false alarm (a test fails though the code is right); a *Type II* error is a miss. A suite derived from the code has misses that are correlated with the code's own mistakes; an independent suite's misses are omissions, which mutation testing lists. So independence guards the correlated miss, the gap-fill guards the omission, and labelling and the over-specification check manage the false alarm. The contract is the one place where errors stay correlated, hence the sourced values and the multi-view review at step 0.

Why correlation matters more than the miss rate: let two detectors miss a defect with probabilities a and b, and let ρ be the correlation of their miss indicators. The chance that both miss is ab + ρ√(a(1−a)b(1−b)). Independent detectors (ρ = 0) multiply their miss rates; detectors that share a source (ρ near 1) leave the joint rate near the smaller one, so the second adds almost nothing. Each rule below is a control aimed at one error class:

| Error | Control | Where |
|---|---|---|
| Type II, correlated with the code or contract | outside source for every value; contract review | step 0, 0b |
| Type II, uncorrelated (an omission) | mutation proofs and gap-fill; local gates that mirror CI | steps 5, 5b |
| Type I from a test (a wrong expectation, over-specification) | implementer cannot edit tests; over-specification check; labelled pinned tests | steps 2, 3 |
| Type I from outside the tests (review noise, environment failures) | verify each finding against source and answer with a tagged reply; re-run only failed infrastructure jobs and record them | steps 6, 7 |
| Type II hidden by a wrong refutation of a review finding | probe each refuted behavioural finding; grade the evidence; a third agent or a contract test settles an `argument` | step 7 |
| Unknown reported as a pass | three-valued evaluation; reproduce every claim | "Unknown is a value" |

The weakest row is the fourth. The step 7 probe checks the arbiter's refutations of review findings, but nothing reduces the noise of the environment, and accepted findings are not probed. Treat those as the open control gap.

## Process metadata

This procedure is itself under study (#1275), so its outcomes are posted as data next to the prose. Each block is a fenced `yaml` block inside a collapsed `<details>` element with a `<summary>`, visible on the page. A fence outside `<details>`, or one quoted inside a longer fence as below, is documentation, not data. Quote SHAs, run ids and step names: unquoted, YAML reads `1234567` or `3e45678` as a number and `1` as an integer.

| `kind` | Where | Carries |
|---|---|---|
| `step-report` | each step's progress comment on the issue; a YAML list when one comment reports several steps | who did the step, at what cost, under which process version and condition, and the step's own counts |
| `pr-metrics` | the PR description | the step 8 metrics |
| `review-resolution` | the PR's reply to the automated review | per-finding verdicts and step 7 probe results (`contributing/gemini-review.md`) |
| `gemini-review` | written by `gemini-review.yml` | the reviewer model and run id the resolution joins on |
| `session-summary` | the Discussions post | model, harness, PRs and issues (`contributing/SESSION_SUMMARIES.md`) |

````
<details><summary>Step report</summary>

```yaml
kind: step-report
schema: 1
issue: 1275
step: "0b-audit"        # "0", "0b-reader", "0b-misreader", "0b-audit", "1" ... "5b", "6", "7", "8"
role: source-auditor    # arbiter | test-author | implementer | misreader | reader | source-auditor | third-agent
model: claude-sonnet-5-5
tokens: 134871          # the arbiter adds this and the next two from the harness usage report; on arbiter steps see the second bullet below
tool_uses: 40
duration_ms: 417803
process: "1b3c057"      # short SHA of main when the step ran: the process version
condition: baseline     # experiment arm; baseline unless an experiment says otherwise
tier: U
outcome: {claims: 28, findings: {F: 2}}   # the step's own counts
artifact: "<commit SHA or comment URL>"
```

</details>
````

````
<details><summary>PR metrics</summary>

```yaml
kind: pr-metrics
schema: 1
issue: 1275
process: "1b3c057"
condition: baseline
tier: U
disputes: {raised: 2, upheld: 2, by: implementer, class: test-defect}
tests_corrected_after_implementation_began: 3
over_specifications_removed_at_review: 1
step0b:
  audit_findings: {T: 6, F: 6, U: 3}
  misreadings_listed: 9
  misreadings_applied: 9
  misreadings_caught: 8
  misreadings_equivalent: 1
mutation_proofs: {applied: 13, killed: 12, equivalent: 1, survived: 0}
gap_fill: not-run       # or {killed: n, equivalent: n, out_of_contract: n}
defects_after_step0:
  - {class: contract, introduced: step0, caught: step0b-misreader, severity: high, note: "..."}
review_misreadings: {probed: 0, caught_by_contract_test: 0}   # filled at step 7
kits: {listed: 2, reused: 2, missed: 0, proposed: 1, retired: 0}   # missed: a kit that fit but was not on the step-0 list
```

</details>
````

- `process` and `condition` make comparisons between versions of this procedure possible: a change to this file is a new `process`; a deliberate variation, such as skipping the misreader on tier F, is a `condition`.
- An arbiter step report (`role: arbiter`) carries `tokens` and a `cache_read_tokens: <n>` line too, so the arbiter's cost is visible next to its agents' (#1301). Both are the delta since the arbiter's previous step report, summed from the session transcript (`~/.claude/projects/<project>/<session>.jsonl`): over each distinct assistant message's `message.usage`, `tokens` is `input_tokens` + `output_tokens` + `cache_creation_input_tokens`, and `cache_read_tokens` is `cache_read_input_tokens`, kept apart because it is priced differently (the API reports the three input counts as disjoint, so the sum does not double-count). An agent's `tokens` is the harness usage-report figure and an arbiter's is this transcript sum, so compare them only approximately.
- An agent posts its `step-report` without usage. The arbiter edits that block to add `tokens`, `tool_uses` and `duration_ms` from the harness usage report, and posts no second block. Each brief states the `process` SHA. A re-run of a step reuses its `step` name, which is how repeated runs are counted.
- The step-0b misreading list and the arbiter's rulings stay prose; their counts go in the comment's `step-report`.
- `scripts/collect-metadata.js` reads every block from issues, PRs and session-summary Discussions through `gh` and writes them as JSONL to a path given with `--out`. Point it at the private local cache, never a tracked path. `scripts/metadata-report.js` reads that file (`--in <file>`, or stdin) and prints one JSON report: the summary counts (review accuracy per reviewer model, the refutation overturn rate, misreadings), cost, arbiter share, rework, first-time-through, yield, coverage, records missing required fields, and the same measures grouped by `process` and `condition`. Analysis runs over the cache. Agent transcripts are not archived, only the block numbers. A record that does not parse is kept as an error with its raw text, never guessed.

## Existing code
Gets tests from a non-author, written from the relevant `design/` doc and the exported interface, never the implementation. A failing test there is a finding: keep it failing, report the counterexample, and fix the code (or the doc) through the normal flow.

## Where expected answers come from (oracles)
Owner rulings; specification section numbers (WAI-ARIA, WCAG, CSS); real captures/data cross-checked with an independent tool; file-format specs; a brute-force or reference implementation written from the definition; mathematical laws (prefer properties over examples: exhaustive over small domains, or generated inputs with a property-testing library and a fixed seed, as `fast-check` does in `src/__tests__/hsv.property.test.ts`). A doc sentence that only narrates what the code does is flagged, not encoded.

## Disputes are settled on proof
- When an implementer disputes a test, or a test author wants to change a test after implementation began, each side states its proof: a spec section, a rule, an owner ruling, an oracle, or a concrete failing case — **never "the code does this"**.
- If the other side agrees on the proof (e.g. plain arithmetic shows the test's own oracle is wrong), the test author fixes it; no further step.
- For a real disagreement, or anything touching safety, a rule or an oracle: a **third agent** (neither author nor implementer, read-only) is given both proofs and the docs — not either side's conclusion — verifies the facts each side relies on, and recommends a ruling with its reason. The arbiter decides, writes the ruling into the doc, and logs it for the owner. A claim nobody has reproduced is unknown, not established (see "Unknown is a value"): if the third agent cannot verify a side's proof, the answer is U, and it goes to the owner with what would settle it.
- A failing test means the code or the doc is wrong: say which. Never bend a test to the code without saying why.

## Hygiene
- One agent per working tree at a time (use git worktrees). Two agents in one tree mix commits (`git add -A` sweeps the other's edits) and make test runs flaky. Agents commit only their own paths (`git add <paths>`). Never `git stash` across parallel worktrees: the stash list is shared by the whole repo.
- An implementer never edits tests, not even "mechanically" for a contract change: it reports, and the test author changes them (and reviews any such edit that slipped in).
- When an old fixture contradicts a new ruling, the fixture is wrong (fix it to keep its intent), not the code — but that change goes through the test author with the proof.
- Rewriting a proposal section into the `design/` doc breaks tests that cite it: the test author repoints the citations. Cite by stable ID (`dd:N#X`), which never changes.
- Prefer a positive witness over an inference from absence (e.g. a "refused" marker carried through the API contract, not "no 'reached' flag means refused").
- Before every push, run the full suite *and* the end-to-end drivers on a quiet machine; parallel jobs cause false failures, so rerun a failure alone before believing it.
- Keep a register of laws (`LAWS.md`; per area: the mathematical object, each law, its source outside the code, and whether a test checks it as a law or only by example); untested laws become backlog items.

## Briefing agents
Start every brief with this preamble, so documented gotchas aren't rediscovered:
- In a new worktree, run `npm ci` at the root and `npm --prefix scripts ci` before the first test run. If a run fails on `ts.ScriptTarget` or reads a stale file, clear `node_modules/.vite*` and `.vitest-cache`.
- No `git stash` across parallel worktrees.
- Change files with the editor tools, not scripts or heredocs: scripts can change line endings and encoding.
- Remove a `node_modules` junction with `cmd /c rmdir` before deleting a scratch copy.
- Use absolute paths; the shell's working directory persists between calls.
- Read the issue only by comment: `gh api repos/<owner>/<repo>/issues/comments/<id> -q .body`, with the id the brief gives. Never run `gh issue view`, `gh issue view --comments` or `gh api .../issues/<n>/comments` on a work item: a long item's whole thread costs more with every step, a single comment costs the same however long the thread is. If a brief lacks an id you need, ask the arbiter for it; do not list the thread.
- Post your full report as a comment on the issue, with its `step-report` block in the "Process metadata" template (a fenced `yaml` block inside `<details>`, opening with `kind: step-report` and `schema: 1`), leaving out `tokens`, `tool_uses` and `duration_ms` (the arbiter adds them) and taking `process` from the brief. Return to the arbiter at most 60 words: status, commit hash, pass and fail counts, that comment's URL (or a scratch report file's path), and one line naming anything that needs a ruling. Tables, mutation lists, doubts and file lists go in the comment or file, never in the return. The arbiter reads the comment when a detail is needed.

Why the short return: the arbiter's context holds the whole change, and full reports pasted back into it cost more than the steps that produce them. The issue keeps every report, so nothing is lost. For the same reason the arbiter's own progress comments stay short: the `step-report` block carries the numbers, and the prose says only what was done, what was ruled and where the artifact is. The arbiter's replies to the owner are short too: the outcome, what needs a decision, what runs next. It does not restate an agent's report. A brief that follows an earlier brief of the same shape points to it ("same as step N, except ...") instead of repeating it.

**Briefs live in issue comments (#1284).** The arbiter posts each brief as a comment titled `Step N brief: <role>`, so it is written once and a resumed or replaced agent finds it on the issue. The agent prompt is only a pointer: worktree, branch, the brief's comment URL, and this section's preamble rules. A brief is self-contained: it names the contract comment, laws, design doc sections and test files it needs, and never says "read the whole thread". The test author's brief names only the contract and interfaces, never implementation. Handoffs between steps are one-line comments: the next step, the artifact SHA and any open rulings. Why: a brief inlined in a prompt and also recorded is paid for twice, and an inline brief is lost on a restart.

Every brief names: the worktree and branch; the `process` SHA; the `design/` doc to read first (format: `design/README.md`); the proposal/doc sections; the `Kits:` line from step 0; for an implementer, the exact test files it must pass and that it may not edit them; the checks to run; "dispute only with proof"; commit and push rules. Test authors get the proposal, not the diff.
