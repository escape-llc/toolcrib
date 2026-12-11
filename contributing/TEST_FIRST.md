# Test-first by independent authors (standing policy)

Set by the maintainer on 2026-12-04 (issue #1073). It governs every change that adds or changes tests in this repo. `contributing/testing.md`'s "Testing" section works inside it: "write tests for anything you add" means tests written this way. `AGENTS.md` and `contributing/testing.md` carry a short summary and require reading this file in full before starting such a change.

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

The tier switches step 5b on or off. The arbiter may change it, with a reason in the issue. (Why two tiers: a measured comparison of independent, conventional and gap-filled suites found the methods converge on tight formulaic contracts and diverge on parsing and browser behaviour.)

## Sequence for new work (checklist)

Each step names its actor and the gate that lets you leave it. Leave a progress comment on the issue after every step (what was done, where the artifact is), so a resumed or replaced agent knows where things stand.

0. **Contract and laws** (arbiter). Write it as the issue: fields, exact defaults, fallbacks, out-of-scope rulings, tier, with owner rulings for anything that is a design choice. Then consult `LAWS.md`: read the section for each area the change touches, and search the register for every file, function and exported name the change affects. List the applicable laws in the issue by ID (`Laws: T03, C10`). For each, say whether the change preserves it, narrows it or changes it; a changed law needs an owner ruling and a register edit. Also list any new law the change introduces (a mathematical object, an invariant, a standard it must follow). If no law applies, say "Laws: none apply" and name the sections checked. Every value in the contract (default, factor, formula, fallback) names its outside source: a spec section, a real-browser measurement, the previous default, or an owner ruling. A value whose only source is the arbiter's judgement is marked "unsourced" and the tier is U. Also list the **update list**: every test, fixture, lint-rule message, generated file and doc that pins a value this change alters (find them by a repo-wide search for the old value, not from memory), and every reader of any shared table, constant or exported name the change touches. *Gate:* every checkable claim verified against current source; every design choice has a ruling; the `Laws:` line is present; every value has a source or an "unsourced" mark; the update list is present.
   - 0b. **Multi-view contract review** (mandatory on both tiers). Not a debate: three read-only agents with different jobs, each working alone, ideally on a different model tier from the arbiter. (a) *Reader:* sees only the contract text and lists every question it would need answered before implementing. (b) *Misreader:* writes three to five plausible wrong readings of the contract, each concrete enough to be applied as a code change; this list is frozen before any test exists and is used at step 5. (c) *Source auditor:* checks every concrete claim against current source (each file path, count, type name, the location of each control, the readers of each shared table, the update list) and each value's named source, and checks the premise itself: does the problem the contract solves exist as described, and does the proposed mechanism work where it will run? On tier F the reader and the misreader may be skipped; the source auditor never is. The arbiter rules on what they raise (the owner on design choices, and always when a premise fails) and amends the issue. *Gate:* the reader's questions and the auditor's findings each have a recorded ruling; the misreading list is committed to the issue. Why mandatory: in a 16-change campaign (see "What the campaign showed") the source audit found at least one defect in each of the 8 changes it reviewed, including 3 of the 4 high-severity defects, at the cost of editing a comment instead of reworking tests and code.
1. **Author the tests** (test author). From the contract and exported interfaces only; never open the implementation. First, independently re-read the `LAWS.md` sections for the touched areas and report any applicable law the arbiter's list missed. Write a law-style test (property or exhaustive, never only examples) for every listed law, and cite its ID in the test name or header. **Show each test fails for the right reason** (the missing behaviour, not a setup error). Report the source of each expected value, any API choices (names, fields, signatures; designing the API in tests is fine), any suspected contract error, and any listed law that cannot be tested as a law (and why). *Gate:* committed and pushed; helpers throw on an empty parse (no vacuous pass); every listed law has a test citing its ID.
2. **Review the tests** (arbiter). Are the expected values from outside the code? Are the API choices acceptable? Check each assertion for over-specification: does it check something the contract promises, or an incidental detail (exact message text, an arbitrary ordering, an internal name)? An incidental assertion is a false alarm waiting to happen; remove it or get the contract amended. Rule on every flag, including laws the author added or could not test, and confirm every ID on the `Laws:` line is cited by a test. *Gate:* each flag has a recorded ruling, included in the implementer's brief.
3. **Implement** (implementer). Make the tests pass without editing any test, helper or fixture. If it thinks a test is wrong, it stops and reports its **proof**. List every guess, and every existing test that now fails. *Gate:* new tests pass; `tsc`, lint and the generators are clean.
4. **Update existing tests** (test role). Update stale tests, e2e and demo, with expected values computed from formulas, not copied from output; fix defects in the new tests. A browser-visible change is measured in a real browser before a test is changed. Work from the step-0 update list and finish with a repo-wide search for the old value; the list is a start, the search is the gate. *Gate:* full suite passes twice with zero failures and zero unhandled errors, and the search finds no stale occurrence.
5. **Verify** (arbiter, own runs, quiet machine). Pull; `npx tsc`; `npm run lint`; `node scripts/build-engine.js check --all`; `cd cli && npm test` when `cli/` is touched; `cd mcp && npm test` when `mcp/` is touched; `npm run test-bundle-size`; the full suite; the Playwright e2e suite; mutation proofs (break the code, confirm the tests fail, restore; at least two, and when step 0b froze a misreading list, take them from it and apply as many as is practical). Run locally every check CI runs that can run locally: a regression that only CI sees (the bundle-size budget was one) is a gap in this list, not in the code. An agent's reported numbers are not evidence until reproduced. *Gate:* all green; every proof fails the tests; the restored tree passes.
   - 5b. **Gap-fill** (tier U; optional on F). Run mutation testing on the changed files. A tests-only agent may only add tests: it kills each survivor, or labels it equivalent or out-of-contract. Tests that pin current output go in `*.pinned.test.*` files and fail with the prefix "pinned behaviour: confirm the change was intended"; values are evaluated inside each `it` (a value computed at file scope is not attributed to the test by per-test coverage). *Gate:* every survivor classified, and the arbiter has audited the equivalent labels. The score is reported, not gated.
6. **CI** (arbiter). Open the PR (`Closes #N`). *Gate:* required checks green on the final head. Read a red check; root-cause timeouts and flakes instead of retrying or raising a limit. A failure of the environment itself (a browser download that times out) is cleared by re-running only the failed jobs and is recorded as infrastructure; a failure nobody can explain stays recorded as unknown, never as a flake.
7. **Review** (arbiter). Read the automated review. Verify each finding against source; fix confirmed ones (back to 3 or 4); answer false ones, including claims about code that is not in the diff, with a tagged resolution reply. Grade each confirmed finding by severity and by the earlier stage that should have caught it, and record both in the metrics line. *Gate:* every finding resolved on the thread.
8. **Merge** (arbiter). Merge, remove the worktree and branch, close the issue, rewrite the settled contract into the relevant `design/` doc as a present-tense description, and move each resolved Q entry to D in the same PR. In the same PR, update `LAWS.md`: set the Coverage column for every law the change tested, add the new laws from step 0 (with their source outside the code), and open a backlog entry for any law covered only by example. Only contract and law tests count toward Coverage; a pinned test never does, because it is derived from the code. The PR description carries one metrics line: disputes raised, tests corrected after implementation began, mutation survivors by class (killed, equivalent, out of contract), misreadings caught of those listed, and one entry per defect found after step 0 (its class, the stage that introduced it, the stage that first caught it, and its severity), so the next audit does not have to reconstruct them from comments. *Gate for merging:* the register edit is in the PR; a law whose coverage changed without a register edit blocks the merge.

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
| Unknown reported as a pass | three-valued evaluation; reproduce every claim | "Unknown is a value" |

The weakest row is the fourth: nothing here reduces the noise of the automated review or of the environment, only the cost of triaging it. Treat that as the open control gap.

## What the campaign showed (2026-12)

An audit of the theme-scale campaign (16 changes; 48 recorded defects, each tagged with its class, where it entered, which stage first caught it and its severity) shaped the rules above. Counts are estimates from the written record and will change as more is recorded.

- The written contract was the source of about half the defects (24 of 48); tests 10, implementation 8, the arbiter's own errors 2. Most contract defects were false claims about the existing source, which is why the source auditor is mandatory.
- The source audit caught 14 of the 34 defects recorded since it began, 3 of the 4 high-severity ones, and found something in every change it reviewed. It is the highest-yield step per unit cost.
- The implementer, forbidden to edit tests, caught all 4 wrong expected values in tests.
- About 105 mutants across ten changes left two survivors (both real test gaps in one change): mutation proofs mostly confirm that passing tests would fail on a broken implementation.
- CI caught 5 real defects, one of them (the bundle-size budget) a check missing from the local list. Browser-install timeouts in CI were the dominant infrastructure noise.
- The automated review found 2 real defects in 22 reviews, one high-severity and found by no other stage, and raised 11 findings of which 3 were confirmed. Keep it as a required check, and treat a claim about code outside the diff as a false positive.
- Limits: one team, one model family, one library, a consolidation refactor (the defect mix may not transfer to new features), first-catcher credit that hides overlap, and a thin record for the earliest phases.

## Existing code
Gets tests from a non-author, written from the relevant `design/` doc and the exported interface, never the implementation. A failing test there is a finding: keep it failing, report the counterexample, and fix the code (or the doc) through the normal flow.

## Where expected answers come from (oracles)
Owner rulings; specification section numbers (WAI-ARIA, WCAG, CSS); real captures/data cross-checked with an independent tool; file-format specs; a brute-force or reference implementation written from the definition; mathematical laws (prefer properties over examples: exhaustive over small domains, or generated inputs with a property-testing library and a fixed seed, as `fast-check` does in `src/__tests__/hsv.property.test.ts`). A doc sentence that only narrates what the code does is flagged, not encoded.

## Disputes are settled on proof
- When an implementer disputes a test, or a test author wants to change a test after implementation began, each side states its proof: a spec section, a rule, an owner ruling, an oracle, or a concrete failing case — **never "the code does this"**.
- If the other side agrees on the proof (e.g. plain arithmetic shows the test's own oracle is wrong), the test author fixes it; no further step.
- For a real disagreement, or anything touching safety, a rule or an oracle: a **third agent** (neither author nor implementer, read-only) is given both proofs and the docs — not either side's conclusion — verifies the facts each side relies on, and recommends a ruling with its reason. The arbiter decides, writes the ruling into the doc, and logs it for the owner. A claim nobody has reproduced is unknown, not established (see "Unknown is a value"): if the third agent cannot verify a side's proof, the answer is U, and it goes to the owner with what would settle it.
- A failing test means the code or the doc is wrong: say which. Never bend a test to the code without saying why.

## Hygiene learned the hard way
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

Every brief names: the worktree and branch; the `design/` doc to read first (format: `design/README.md`); the proposal/doc sections; for an implementer, the exact test files it must pass and that it may not edit them; the checks to run; "dispute only with proof"; commit and push rules. Test authors get the proposal, not the diff.
