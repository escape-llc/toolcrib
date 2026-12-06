# Test-first by independent authors (standing policy)

Set by the maintainer on 2026-12-04 (issue #1073). It governs every change that adds or changes tests in this repo. `AGENTS.md`'s "Testing" section works inside it: "write tests for anything you add" means tests written this way. `AGENTS.md` carries a short summary and requires reading this file in full before starting such a change.

Goal: no self-affirming tests. A test proves something only if its expected answer comes from outside the code it tests, and it was written by someone who did not write (and does not see) that code.

## Roles
- **Owner**: the human (the maintainer). Rules on design questions; their rulings are recorded in the docs.
- **Arbiter**: the orchestrating session. Settles the proposal, briefs agents, rules on disputes, merges. Never writes the tests or the code of the same change itself; when it does a small fix itself, the tests must be someone else's.
- **Test author**: a subagent that writes tests from the proposal/doc and exported interfaces only, never from the implementation's bodies.
- **Implementer**: a different subagent that makes those tests pass **without editing them**.
- **Third agent**: a fresh, read-only subagent used to advise on disputes (below).

## Sequence for new work
1. Settle the proposal (a doc of what will be built, normally the GitHub issue), with owner rulings for anything that is a design choice.
2. Test author writes tests from the proposal alone and **shows they fail for the right reason** (the missing behaviour, not a setup error). It reports each test with the source of its expected value, and any API choices it had to make (names, fields, signatures). Designing the API in tests is fine.
3. Arbiter reviews the tests: are the expected values from outside the code? Are the API choices acceptable? Resolve ambiguities the test author flagged *before* the implementer starts, and put the resolution in the implementer's brief.
4. Implementer makes them pass without editing any test (including helpers and fixtures). If it thinks a test is wrong, it stops and reports its **proof**.
5. Arbiter merges after the full checks, then moves the proposal text into the as-built doc. In this repo the full checks are `npx tsc`, `npm run lint`, `npm test`, `cd cli && npm test` when `cli/` is touched, `cd mcp && npm test` when `mcp/` is touched, the `check-*` generators (`node scripts/build-engine.js check --all`), and the Playwright e2e suite.

## Existing code
Gets tests from a non-author, written from the as-built doc and the exported interface, never the implementation. A failing test there is a finding: keep it failing, report the counterexample, and fix the code (or the doc) through the normal flow.

## Where expected answers come from (oracles)
Owner rulings; specification section numbers (WAI-ARIA, WCAG, CSS); real captures/data cross-checked with an independent tool; file-format specs; a brute-force or reference implementation written from the definition; mathematical laws (prefer properties over examples: exhaustive over small domains, or generated inputs with a property-testing library and a fixed seed, as `fast-check` does in `src/__tests__/hsv.property.test.ts`). A doc sentence that only narrates what the code does is flagged, not encoded.

## Disputes are settled on proof
- When an implementer disputes a test, or a test author wants to change a test after implementation began, each side states its proof: a spec section, a rule, an owner ruling, an oracle, or a concrete failing case — **never "the code does this"**.
- If the other side agrees on the proof (e.g. plain arithmetic shows the test's own oracle is wrong), the test author fixes it; no further step.
- For a real disagreement, or anything touching safety, a rule or an oracle: a **third agent** (neither author nor implementer, read-only) is given both proofs and the docs — not either side's conclusion — verifies the facts each side relies on, and recommends a ruling with its reason. The arbiter decides, writes the ruling into the doc, and logs it for the owner.
- A failing test means the code or the doc is wrong: say which. Never bend a test to the code without saying why.

## Hygiene learned the hard way
- One agent per working tree at a time (use git worktrees). Two agents in one tree mix commits (`git add -A` sweeps the other's edits) and make test runs flaky. Agents commit only their own paths (`git add <paths>`). Never `git stash` across parallel worktrees: the stash list is shared by the whole repo.
- An implementer never edits tests, not even "mechanically" for a contract change: it reports, and the test author changes them (and reviews any such edit that slipped in).
- When an old fixture contradicts a new ruling, the fixture is wrong (fix it to keep its intent), not the code — but that change goes through the test author with the proof.
- Moving a proposal section into the as-built doc breaks tests that cite it: the test author repoints the citations.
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

Every brief names: the worktree and branch; the proposal/doc sections; for an implementer, the exact test files it must pass and that it may not edit them; the checks to run; "dispute only with proof"; commit and push rules. Test authors get the proposal, not the diff.
