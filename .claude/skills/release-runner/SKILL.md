---
name: release-runner
description: Walk a toolcrib release from contributing/RELEASING.md - release-state issue, CLI/MCP changed check, CI-complete check, consumer verification. User-invoked only, never run on the model's own initiative.
disable-model-invocation: true
---

# Release runner

`contributing/RELEASING.md` is the procedure. Read it in full, fresh, before doing anything,
and follow it step by step. This skill adds orchestration and one guardrail.

**Guardrail:** only run this when the maintainer asked for a release. Never
bump a version, merge, tag, push a tag, publish a package or post an
announcement without the maintainer's explicit go-ahead for that specific
action. Stop and ask at each of those points.

What to do, in order:

1. Open the release-state issue that `contributing/RELEASING.md` describes (before its step
   1) and keep its checklist current as steps complete.
2. Work the numbered steps from `contributing/RELEASING.md`. Where it names an audit skill or
   a script, run that rather than paraphrasing it.
3. For the version-bump PR (and before tagging), confirm every required check
   has finished with `node scripts/ci-complete.js <PR> --timeout 1800` (the
   `ci-complete` npm script; `contributing/WORKFLOW.md` step 6 describes it). Anything other
   than exit 0 is a stop.
4. For the consumer verification step, re-apply current `main` into each
   consumer app it names and report what differed.
5. After the tag step, do the CLI/MCP changed check it describes for each
   package, and report which need publishing; publishing itself needs the
   maintainer's go-ahead.

Report progress against the issue checklist, not from memory.
