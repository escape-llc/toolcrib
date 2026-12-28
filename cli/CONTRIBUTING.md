# Contributing to the toolcrib CLI

This file is for people working **on** this CLI (`cli/`), not people using it
in their own project — if that's you, see [README.md](README.md) instead
(what actually ships to npm).

## Local development / running without publishing

Three ways to run this CLI against your own changes, in increasing order
of fidelity to what a real published install behaves like.

### 1. Run the file directly — fastest iteration

```bash
node src/index.js init
node src/index.js apply
```

Good for quick iteration on logic. Skips the `bin`/shebang/executable-
permission resolution path entirely, so it won't catch packaging issues.

### 2. `npm link` — live global command, best for active development

```bash
cd cli
npm link                 # once
toolcrib init             # now works from anywhere on your machine
```

This creates a real global symlink back to this folder — edits to `src/`
take effect immediately, no relinking needed. Exercises the actual `bin`
entry and shebang, unlike option 1.

```bash
npm unlink -g toolcrib    # when done
```

### 3. `npm pack` + real global install — closest simulation of a real publish

```bash
cd cli
npm pack                                   # produces toolcrib-<version>.tgz
npm install -g ./toolcrib-<version>.tgz    # a real install: real deps, real files[] whitelist applied
toolcrib init                              # exactly what an end user would type
```

This is the only option of the three that actually respects the `files`
field in `package.json` (see below) — it's the real tarball a publish
would produce, not a symlink to your live source tree. Worth running once
before an actual `npm publish` as a final sanity check.

```bash
npm uninstall -g toolcrib   # when done
```

## Testing

### Unit tests

```bash
npm install
npm test
```

Covers the pure-logic modules without any network access:
- `test/patches.test.js` — `PendingChanges` (patch generation, idempotency,
  line-ending normalization, new-file vs. modification detection)
- `test/deps.test.js` — semver-based dependency classification (add /
  compatible / conflict), including the `workspace:*`-style unrecognized-
  specifier case
- `test/project.test.js` — `.gitignore` proposal idempotency, lock file
  read/write, and a regression test for a real bug (see below)
- `test/github.test.js` — checksum verification (match / mismatch /
  missing-checksum-asset), version resolution, release listing — all with
  `fetch` mocked, no real network calls
- `test/provenance.test.js` / `provenance.checks.test.js` — Sigstore bundle
  verification against the real v0.17.0 bundle in `test/fixtures/` and the
  trusted-root snapshot in `src/lib/sigstore-trusted-root.json`, offline

A `vitest.config.js` is present in this folder specifically so vitest
doesn't walk up to the repo root's `vite.config.ts` (the toolkit's own dev
app config, which needs `vite` — not installed here, since this is a
separate Node CLI project).

### End-to-end integration test (real network-shaped, no GitHub release required)

This exercises the full `init` → `apply` pipeline for real — real zip
download, real sha256 verification, real extraction, real `git apply` —
against a genuine `npm init`'d project, without needing a published
GitHub release. It works by running a tiny local server
(`integration-test/mock-github-server.js`) that serves a real release zip
built from this repo's own toolkit source, shaped exactly like GitHub's
API and release-asset URLs.

**1. Build a real release from the toolkit source (repo root, not cli/)**

```bash
cd ..                         # repo root, alongside src/, ai-docs/, scripts/
node scripts/build-release.js
node scripts/package-release.js
```

This produces `toolcrib.zip` and `toolcrib.zip.sha256` in the repo root.

**2. Serve it locally**

```bash
cd cli
mkdir -p integration-test/releases
cp ../toolcrib.zip ../toolcrib.zip.sha256 integration-test/releases/
node integration-test/mock-github-server.js
```

Leave this running in its own terminal — it listens on `localhost:9999`.

**3. Run the real CLI against a real dummy project**

In another terminal — either via `node src/index.js` directly, or via
`npm link` (see above) for the real `toolcrib` command:

```bash
mkdir /tmp/dummy-project && cd /tmp/dummy-project
npm init -y

TOOLCRIB_API_BASE=http://localhost:9999/api \
TOOLCRIB_RELEASES_BASE=http://localhost:9999/releases \
toolcrib init --version 0.16.0

TOOLCRIB_API_BASE=http://localhost:9999/api \
TOOLCRIB_RELEASES_BASE=http://localhost:9999/releases \
toolcrib apply
```

`--version 0.16.0` is required: the mock reports that unsigned version as
latest, and the CLI refuses a "latest" older than v0.17.0, the first signed
release (#1016).

Then inspect `/tmp/dummy-project` — `toolcrib/` should contain every
vendored file, `package.json` should have the real peer dependencies
added, `.gitignore` should have `/toolcrib-patches/`, and
`toolcrib/.toolcrib-lock.json` should record the installed version.

`TOOLCRIB_API_BASE` / `TOOLCRIB_RELEASES_BASE` are the only two overrides
this CLI recognizes — unset, everything targets real GitHub. They exist
specifically to make this kind of test possible without a published
release or real network access.

**Testing `merge` specifically needs a second, differently-versioned
fixture** — the flat single-zip layout above serves identical content for
every requested version, so `merge`'s real cross-version diff logic has
nothing to detect against it. See
[`integration-test/README.md`](integration-test/README.md#testing-merge-for-real-multi-version-fixtures)
for the versioned-subfolder layout that fixes this.

**Testing `--with-tests` needs `toolcrib-tests.zip`/`.sha256` dropped
alongside the core zip** in the same `releases/` fixture directory (build it
the same way: `node scripts/build-tests-release.js && node
scripts/package-tests-release.js` from the repo root). No mock-server code
change is needed for this — `mock-github-server.js`'s asset route already
resolves `assetName` generically from the request URL's own final path
segment, the same mechanism that already serves the core zip. Run `toolcrib
init --with-tests` against the same dummy project above and confirm
`toolcrib/__tests__/` contains real test files, the test suite's peer deps
landed in `devDependencies` (not `dependencies`), and
`toolcrib/.toolcrib-lock.json` has both `version` and `testsVersion`.

**Then actually run the vendored suite — don't stop at "the files landed
and the peer deps registered."** Install real deps (`npm install`) and add
a minimal `vitest.config.ts`/`vite.config.ts` `test` block pointing
`setupFiles` at `./toolcrib/__tests__/setup.ts`, then `npx vitest run`.
This is not optional ceremony: confirmed live, running a real
`toolcrib init --with-tests` provisioning test before the v0.15.0 release,
that stopping at "files landed + peer deps registered" is not the same
thing as "the suite actually runs" — `setup.ts`'s own `vitest-axe` import
(shared `setupFiles`, so it broke all 106 vendored test files at once) and
the 2 property-test files' `fast-check` import were both missing from
`TEST_PEER_DEP_NAMES` (`scripts/build-tests-release.js`), and nothing
short of a real `vitest run` surfaced it — the checklist above, run alone,
reported a fully successful install right up until the point someone
actually tried to use it.

### Bugs this integration test has already found

Worth keeping this test around — it already found four real issues that
unit tests, by construction, couldn't have caught:

1. **Hang on error** — a failed fetch left `@clack/prompts`' spinner
   interval alive, so the process never exited even after printing the
   error. Fixed by calling `process.exit(1)` explicitly in the CLI's
   top-level error handler rather than only setting `process.exitCode`.
2. **Crash in non-interactive environments** — `p.confirm()` throws a raw
   libuv TTY error (not a catchable message) when stdin/stdout aren't a
   real terminal (CI, scripts, sandboxes). Fixed by detecting
   `process.stdin.isTTY` and defaulting to "yes" for the (safe,
   recoverable) `git init` prompt when non-interactive.
3. **`git apply` rejected the lockfile patch** — its path was built with a
   leading `./`, which `git apply` treats as invalid even though every
   other file's path (built without the leading `./`) applied fine. Fixed
   by dropping the leading `./`; a regression test now locks this in.
4. **`--with-tests`'s own peer-dependency list under-enumerated** —
   `vitest-axe` and `fast-check`, both real imports of real vendored test
   files, were missing from `TEST_PEER_DEP_NAMES`, so a fresh
   `toolcrib init --with-tests` install never got them added to
   `devDependencies` and the vendored suite failed outright the first time
   anyone actually ran it. Found running a real provisioning test (this
   section's own "then actually run the vendored suite" step, added
   because of this exact incident) before the v0.15.0 release. Fixed by
   adding both, plus a new regression test
   (`scripts/build-tests-release.test.js`) that scans every real file
   under `src/__tests__/` for bare-specifier imports and asserts each is
   covered by `TEST_PEER_DEP_NAMES` or the toolkit's own base
   `peerDependencies` — so a future missing entry fails `npm test` in this
   repo directly, rather than waiting for the next person to actually run
   the vendored output.

## Refreshing the bundled Sigstore trust root

`src/lib/sigstore-trusted-root.json` is the fallback the CLI verifies release provenance against when it can't reach Sigstore's TUF repository (see README's "Download verification"). It only matters offline or behind a firewall, but it goes stale when Sigstore rotates its Fulcio or Rekor keys, and then those users can't install a signed release. Refresh it before each CLI release, from `cli/`:

```bash
node -e "import('@sigstore/tuf').then(async ({getTrustedRoot}) => { const {TrustedRoot} = await import('@sigstore/protobuf-specs'); require('fs').writeFileSync('src/lib/sigstore-trusted-root.json', JSON.stringify(TrustedRoot.toJSON(await getTrustedRoot()), null, 2)); })"
```

`getTrustedRoot()` checks the TUF metadata's signatures, so the file it writes is as trustworthy as an online fetch. Review the diff (new keys appear as added `tlogs`/`certificateAuthorities` entries; old ones stay with an end date) and run `npm test`: `test/provenance.test.js` verifies the real v0.17.0 bundle against this file.

## Publishing

Only when the maintainer explicitly asks for a version bump:

```bash
cd cli
npm version <patch|minor|major> --no-git-tag-version   # see below re: --no-git-tag-version
npm test               # full suite green
npm pack --dry-run    # confirm exactly what would ship — should be
                       # package.json, README, LICENSE + src/ only
npm publish --dry-run  # same validation a real publish runs (bin-script
                        # checks, package.json normalization), no network write
git add package.json package-lock.json && git commit -m "Bump toolcrib CLI to vX.Y.Z"
git push -u origin <branch>   # main is a protected branch -- direct push is rejected
# Open a PR, wait for every required check to go fully green, then squash-merge
# (the standard issue/branch/PR/CI-green/merge sequence from contributing/WORKFLOW.md --
# not a special case for a release commit)
git checkout main && git pull --ff-only
git tag cli-vX.Y.Z && git push origin cli-vX.Y.Z   # on the merge commit; this push publishes
```

**Pushing the tag publishes; nobody runs `npm publish` by hand (#957).** `.github/workflows/publish.yml` runs on a pushed `cli-v*` tag. It fails before publishing if:
- the tag's version doesn't match `cli/package.json`;
- the tagged commit isn't on `main`, so only content CI already verified gets published;
- `npm test` fails.

It then runs `npm publish --provenance` with npm trusted publishing (OIDC): there's no npm token, and npm shows a signed provenance statement on the version's page. The package's trusted publisher on npmjs.com names this repo, `publish.yml` and the `npm-publish` environment; a publish from anywhere else is rejected. Check the workflow run went green before announcing the release. A failed run leaves the tag pointing at an unpublished version: fix the cause in a PR, then delete the tag locally and on the remote (`git tag -d cli-vX.Y.Z && git push origin :refs/tags/cli-vX.Y.Z`) and tag the new merge commit, since the version was never published.

The ordering rule from before still holds, just enforced by the workflow now: nothing is published before the version-bump commit is on `main` and CI has verified it (found 2026-09-10, when an earlier checklist published ahead of CI).

**Always pass `--no-git-tag-version` on the `npm version` step itself** — that command's own default behavior creates and pushes a bare `vX.Y.Z` tag, and git tags in this repo are a single, shared, repo-wide namespace, not scoped per npm package: the root `toolcrib` package has already claimed every `v0.1.0`–`v0.13.0` (see `contributing/RELEASING.md`), so a bare `npm version`-created tag would collide with (or worse, silently shadow) a real root release tag.

**Tag `cli-vX.Y.Z` explicitly instead, added 2026-09-08** — a git-level record of exactly which commit a given `toolcrib` CLI publish was built from, and since #957 the trigger for that publish. `release.yml`'s trigger (`on.push.tags: ['v*']`) only matches tags starting with the literal character `v`, so `cli-v0.6.0` can't trigger it; `publish.yml` matches only `cli-v*`/`mcp-v*`. Push only the one specific tag (`git push origin cli-vX.Y.Z`), never a blanket `git push --tags` — this repo's tag namespace has other packages' tags in it too (`mcp-vX.Y.Z`, see `mcp/CONTRIBUTING.md`; plain `vX.Y.Z` for the root package), and a blanket push has no way to push just this package's own.

### What the `files` field is for

`package.json`'s `files` array is an explicit whitelist of what
`npm publish`/`npm pack` include in the published package — everything
else in this folder (tests, the integration-test mock server, this file,
`package-lock.json`) is left out even though it's sitting right here in
the repo. Without it, npm defaults to "include everything not
gitignored," which would have shipped `test/`, `vitest.config.js`, and
`package-lock.json` to every installer for no reason. `["src"]` was
chosen by actually running `npm pack --dry-run` and confirming it's the
complete, correct set — `package.json`, `README.md`, `LICENSE`, and the
`bin` entry are always included automatically regardless of what's listed.
