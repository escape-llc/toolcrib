# DD-0003 Process metadata

## S. Scope

Process metadata is the structured record the contributor process leaves on GitHub, so that versions of the process can be compared by their outcomes. It covers the block format posted on issues, PRs and Discussions, the extraction of blocks from posted markdown, the summary counts, and the read-only collector that gathers them into a private local cache.

In scope:
- the block kinds `step-report`, `pr-metrics`, `review-resolution`, `gemini-review` and `session-summary`;
- `file:scripts/lib/metadataBlocks.js#extractBlocks` and `file:scripts/lib/metadataBlocks.js#summarize`;
- the collector `file:scripts/collect-metadata.js`.

Out of scope: the procedure that decides what each block's numbers are, which belongs to `contributing/TEST_FIRST.md` and `contributing/gemini-review.md`; the Gemini workflow that writes `gemini-review` blocks; and analysis beyond the summary counts, which runs over the cache.

## P. Parts

- **Block.** A fenced `yaml` block inside a collapsed `<details>` element, visible on the page. Its value is a mapping with a string `kind`, or a sequence of such mappings when one comment reports several steps.
- **Extraction.** `extractBlocks` scans lines. A fence opens with three or more backticks or tildes behind at most three spaces, and its content is opaque. A backtick fence whose info string is exactly `yaml`, opened outside any other fence while inside a `<details>` element, is a candidate (`law:X36`). A candidate that parses gives its kind records (`law:X37`); one that does not, or that is still open at end of input, gives one error record carrying its raw text (`law:X38`).
- **Summary.** `summarize` joins resolutions to reviews on run id and counts review accuracy per reviewer model, the refutation overturn rate, and the misreading sums from `pr-metrics` (`law:X39`).
- **Collector.** `collect-metadata.js` reads issue and PR bodies, their conversation comments, and the session-summary Discussions with their top-level comments through `gh`. It writes one JSONL line per record, with its source attached, to the path given with `--out`, and prints the summary.

## F. Flow

1. An agent or workflow posts a block with its comment, PR description or Discussion.
2. The collector pages through the repository's items, keeps those created at or after `--since`, and passes each body to `extractBlocks`.
3. Each record gains `source`: its type, the parent number, URL, author login and creation time.
4. The records are sorted by creation time, then URL, and written to a temporary file that is renamed onto `--out`, so a failed run leaves no partial file.
5. `summarize` runs over the records, and its result goes to standard output.

## L. Laws

- `law:X36`: which fences are blocks.
- `law:X37`: a block round-trips through extraction.
- `law:X38`: an unparseable block is kept as an error, never guessed.
- `law:X39`: the summary counts.

## D. Decisions

- **Visible blocks, not hidden comments** (`issue:1275`). A block sits in a collapsed `<details>` element so a reader can open it. A fence outside `<details>` is documentation; that is how an issue can show a template without its example counting as data.
- **Fence content is opaque.** A template quoted inside a longer fence, as the contributor docs do, is not data, even when it contains `<details>`.
- **The latest resolution replaces earlier ones.** A reply that changes a verdict, or marks a refutation `overturned`, restates every finding, so analysis reads one reply per review.
- **Reviewer model from the review.** A resolution's `author_model` names the resolver. The reviewer model comes only from the joined `gemini-review` block, and a resolution without one counts under `unjoined`.
- **Missing is not zero.** A `pr-metrics` field that is absent or not a non-negative integer is counted as missing for that field. Older PRs carry prose metrics and contribute only to `missing`.
- **Ids compare as strings.** YAML types an unquoted run id or SHA as a number, so the templates quote them and `summarize` compares `String` values.
- **The output path has no default.** The cache is private and untracked. No tracked file names its location, so `--out` is required.
- **Extraction trusts position, not author.** Every record keeps its author login, so an analysis can filter by author. Contributors follow the same workflow, so no author is privileged at extraction.
- **Known extraction gap.** A `<details>` tag inside inline code or an HTML comment still counts toward the depth. No posted item has one.

## Q. Questions
