# Design docs

`design/` holds one document per subsystem. Each describes the system as it is, in the present tense. The next session reads it to learn what the system is and why it is shaped that way. `npm run lint-design-refs` checks every rule below (CI runs it with `--online`).

This file is not a design doc: it is not numbered and the temporal rule does not apply to it.

## Documents

- A document is `design/DD-NNNN-slug.md`. `NNNN` runs 1..n with no gaps and never changes. The slug may change.
- A document that is no longer needed becomes a stub titled `# DD-NNNN (retired)` that points to its replacement with `dd:N`. The stub keeps its number.
- Link to a document by number (`dd:N`), never by file name.

## Template

Each section heading is `## X. Title`, where `X` is the first letter of the title. A document uses the sections it needs, in any order, each at most once.

| ID | Title | Holds |
|---|---|---|
| S | Scope | What the subsystem is and is not |
| P | Parts | The pieces and what each owns |
| F | Flow | How data and control move between the parts |
| L | Laws | The invariants, as `law:` references into `contributing/LAWS.md` |
| K | Kits | The kits this subsystem owns or relies on, as `kit:` references into `contributing/KITS.md` |
| D | Decisions | Each settled choice and its reason |
| Q | Questions | Open questions; empty when there are none |

A document may also use numbered sections, `## N. Title`, numbered 1..n with no gaps. A retired section keeps its number as `## N. (retired)`.

Section IDs are stable. A letter or number never moves to another section, so a reference to `dd:N#X` stays valid when text around it changes.

## References

A reference is an inline-code span that starts with a scheme: lowercase letters, digits or hyphens, then a colon. A span without that shape is ordinary code. Prose, fenced code blocks and Markdown links are never references. A span with a scheme not in the table is an error, so write `node:fs` outside a code span, or rephrase it.

| Scheme | Form | Resolves against |
|---|---|---|
| `law:` | `law:T27` | The ID column of a `contributing/LAWS.md` table row |
| `file:` | `file:src/theme/scale.ts`, `file:src/theme/scale.ts#name` | A tracked file; `#name` needs a declaration or export of that identifier, not a comment mention. Line numbers are not accepted |
| `token:` | `token:--ai-color-bg` | `themeSystem.cssVariables` in the component manifest |
| `component:` | `component:Card` | A component name in the manifest |
| `event:` | `event:theme:changed` | An event channel name in the manifest |
| `dd:` | `dd:3`, `dd:3#K`, `dd:3#2` | A design doc by number, and optionally one of its section IDs. A retired stub has no sections |
| `kit:` | `kit:frozen-oracle` | A slug in the first column of a `contributing/KITS.md` row |
| `agents:` | `agents:Testing` | A heading in `AGENTS.md` or any `contributing/*.md`, at any level |
| `issue:` | `issue:1258`, `issue:1258#4242` | This repository's issue; `#M` is a comment id |
| `pr:` | `pr:1255` | This repository's pull request |

`issue:N`, `pr:N` and `issue:N#M` stand for `https://github.com/escape-llc/toolcrib/issues/N`, `/pull/N` and `/issues/N#issuecomment-M`. Offline the checker requires positive integers. With `--online` it also asks GitHub whether the item exists.

## Rules

- **Numbering.** Document numbers and numbered section numbers run 1..n with no gaps. Letter IDs are unique within a document.
- **Present tense.** A design doc describes the system as it is. It has no editorial history and no dates. The checker rejects these words and phrases outside code: previously, was renamed, no longer, used to, formerly, legacy, old name, now, as-built. It also rejects a `YYYY-MM-DD` date outside code. Text inside an inline-code span or a fenced block is exempt, so a quoted identifier is safe.
- **Questions drain into Decisions.** A resolved question moves from Q to D in the same change that resolves it. The goal is an empty Q section.
- **GitHub items by reference only.** Cite an issue or pull request with `issue:`/`pr:`. Never restate its title or body, which would drift from the source.
- **No private references.** A design doc or `contributing/KITS.md` never mentions the private plans folder.
- **Kits.** A kit is a lower-level internal pattern (a formula, an emission helper, a test oracle) that new work reuses instead of re-implementing. `contributing/KITS.md` registers kits by slug; a slug appears once and is never reused, and a retired kit keeps its row, pointing to its replacement. A design doc's K section only references kits with `kit:<slug>`. The `file:` and `dd:` references in `KITS.md` are checked like those in a design doc.
