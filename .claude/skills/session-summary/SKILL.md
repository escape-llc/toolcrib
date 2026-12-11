---
name: session-summary
description: Post the end-of-checkpoint session summary to this repo's GitHub Discussions. Thin runner over contributing/SESSION_SUMMARIES.md. Use at a work checkpoint or when asked to post a session summary.
---

# Session summary - runner

`contributing/SESSION_SUMMARIES.md` is the procedure: the prompt, the cached category and
repository IDs, and when to trigger. Read it fresh now and follow it. This skill
only fixes the one step that keeps breaking.

1. Read `contributing/SESSION_SUMMARIES.md` in full. Take the IDs and the summary
   structure from there; do not rely on any copy of them elsewhere.
2. Write the summary body to a file in a scratch directory, with a file-writing
   action, never through shell redirection or a heredoc.
3. Post it with the GraphQL mutation from `contributing/SESSION_SUMMARIES.md`, passing the
   body as a file field (`-F body=@<file>`) and keeping the query itself free of
   markdown. Never paste multi-paragraph markdown inline into the query: shell
   quoting breaks it.
4. End with the visible `session-summary` metadata block and the footer line
   that document asks for, then report the discussion URL.
