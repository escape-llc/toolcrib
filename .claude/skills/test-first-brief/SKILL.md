---
name: test-first-brief
description: Draft test-author and implementer briefs for a change under the test-first policy. Thin runner over contributing/TEST_FIRST.md. Use when briefing a subagent to write tests or to make them pass.
---

# Test-first briefs

`contributing/TEST_FIRST.md` is the policy and says what every agent brief must name. Read
it in full, fresh, and build the briefs from it; do not work from memory.

1. Settle the proposal first (what changes, and where the expected answers come
   from: the oracle sources `contributing/TEST_FIRST.md` lists).
2. Emit two separate briefs, each opening with the standard preamble and
   required items from the "Briefing agents" section of `contributing/TEST_FIRST.md`, and
   each naming the `design/` doc to read first (format in `design/README.md`):
   - **Test author:** works from the proposal and exported interfaces only,
     never sees the implementation, and must show its tests fail for the right
     reason.
   - **Implementer:** a different agent, makes the tests pass, and never edits
     a test, helper or fixture.
   Post each brief as an issue comment titled `Step N brief: <role>` and give the
   agent only a pointer prompt (worktree, branch, comment URL, preamble rules);
   see "Briefs live in issue comments" in `contributing/TEST_FIRST.md`.
3. As arbiter, check whether any pre-existing test encodes the defect being
   fixed. If so, rule on it explicitly in the brief (keep, change, or delete,
   with the proof) so neither agent has to guess.
4. Give each agent its own working tree and tell it to commit only its own
   paths.

The arbiter never writes both the tests and the code of one change.
