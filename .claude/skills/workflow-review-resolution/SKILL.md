---
name: workflow-review-resolution
description: Read and resolve the automated Gemini review on a toolcrib PR before merge, and post the tagged resolution reply. Thin runner over contributing/WORKFLOW.md and contributing/gemini-review.md.
---

# Review resolution before merge

`contributing/WORKFLOW.md` (the sequence) and `contributing/gemini-review.md` are
the procedure, including the exact resolution-metadata template. Read both
fresh; this skill only orders the steps.

1. Fetch the review comment's actual text from the PR. A green `review` check
   means the workflow ran, not that its findings were read.
2. Verify each finding against the real code in the checked-out branch. A diff
   view hides surrounding context, so open the file and the callers before
   deciding. Do not accept or reject a finding from the comment alone.
3. Fix confirmed findings in the normal way (new commit on the PR branch).
4. Post a reply on the same PR thread, even when no code changed. Start it with
   the resolution-metadata block using the template in `contributing/gemini-review.md` (copy it
   from there, with one entry per finding and a verdict for each), then a short
   prose explanation, so a later review run does not repeat a settled finding.
5. A review that reports nothing to flag needs no reply unless your own pass
   found something it missed; then reply with a `missed` verdict.
6. Merge only after CI is green and every finding is resolved or answered.
