import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { structuredPatch } from 'diff';
import semver from 'semver';

const TESTS_DIRNAME = '__tests__';
const TESTS_CONFIG_FILENAME = '.toolcrib-tests-config.json';

/**
 * Recursively lists every file under `dir`, returning paths relative to it
 * with forward slashes regardless of host OS — matches the convention
 * cli/src/lib/zip.js's listFilesRecursive already established for the
 * identical reason (a relative path here becomes a lookup key a caller
 * might pass verbatim into a patch header or a cross-platform comparison).
 */
function listFilesRecursive(dir, base = dir) {
  let results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(listFilesRecursive(full, base));
    } else {
      results.push(relative(base, full).split('\\').join('/'));
    }
  }
  return results;
}

/**
 * `Button.test.tsx` -> `Button`; a path that doesn't match the
 * `X.test.ts(x)` convention (e.g. `testUtils/axe.ts`, a shared helper, not
 * a per-component test) returns `null` rather than a wrong guess.
 */
function inferComponentName(relPath) {
  const base = relPath.split('/').pop();
  const match = base.match(/^(.+)\.test\.tsx?$/);
  return match ? match[1] : null;
}

/**
 * Loads whatever `toolcrib init --with-tests` (or a later `toolcrib merge`
 * that kept it in sync) vendored under `<vendoredRoot>/__tests__/`, plus
 * the sibling `<vendoredRoot>/.toolcrib-tests-config.json` this server
 * needs to know the test suite's own declared peerDependencies -- neither
 * is present at all on an install that never opted in, which is a normal,
 * expected state (mirrors loadExamples' own missing-directory handling),
 * not an error.
 */
export function loadTestSource(vendoredRoot) {
  const testsDir = join(vendoredRoot, TESTS_DIRNAME);
  let files = [];
  try {
    files = listFilesRecursive(testsDir).filter((f) => statSync(join(testsDir, f)).isFile());
  } catch {
    files = [];
  }

  const configPath = join(vendoredRoot, TESTS_CONFIG_FILENAME);
  let config = null;
  try {
    config = JSON.parse(readFileSync(configPath, 'utf8'));
  } catch {
    config = null;
  }

  const entries = new Map(
    files.map((relPath) => [relPath, { path: relPath, componentName: inferComponentName(relPath) }])
  );

  return {
    /** True only when a --with-tests install is actually present. */
    isInstalled: files.length > 0,

    listTestSource() {
      return [...entries.values()];
    },

    getTestSource(relPath) {
      if (!entries.has(relPath)) return null;
      return readFileSync(join(testsDir, relPath), 'utf8');
    },

    /** The test suite's own declared peerDependencies, or null if unavailable. */
    getPeerDependencies() {
      return config?.peerDependencies ?? null;
    },

    /**
     * Computes a real unified diff proposing `peerDependencies` be added
     * to `packageJsonContent`'s `devDependencies` -- never applied by this
     * server itself (it has no write access to the consumer's project at
     * all; every other tool here is read-only too), just returned as data
     * for the calling agent to review and apply however it chooses,
     * mirroring cli/'s own "always propose a patch, never silently write"
     * convention (see cli/src/lib/patches.js's PendingChanges). A name
     * already declared whose range is a subset of the peer range is left
     * alone (a stricter pin is never loosened), as is one that doesn't
     * intersect it or isn't a valid range; one that intersects but admits
     * older versions is raised to the peer range, in each field that
     * declares it only when that field's own range is valid, intersects
     * the peer range and is not a subset of it.
     *
     * Returns null if there's nothing to propose (no config loaded, or
     * nothing to add or raise).
     */
    computeDevDependenciesPatch(packageJsonContent) {
      const peerDependencies = config?.peerDependencies;
      if (!peerDependencies || Object.keys(peerDependencies).length === 0) return null;

      // A leading UTF-8 BOM (PowerShell's default) is kept verbatim in the
      // patch's context line 1 but stripped before parsing.
      const stripped = packageJsonContent.replace(/^﻿/, '');
      let pkg;
      try {
        pkg = JSON.parse(stripped);
      } catch (err) {
        throw new Error(`package.json is not valid JSON: ${err.message}`);
      }
      if (pkg === null || typeof pkg !== 'object' || Array.isArray(pkg)) {
        throw new Error('package.json is not valid JSON: expected a top-level object');
      }

      const existing = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      const toAdd = Object.entries(peerDependencies).filter(([name]) => !existing[name]);
      // A declared range that intersects the peer range but is not a subset
      // of it admits older versions (#1412): raise it, field by field.
      const toRaise = Object.entries(peerDependencies).filter(([name, required]) => {
        const userRange = existing[name];
        return (
          userRange &&
          semver.validRange(userRange) &&
          !semver.subset(userRange, required) &&
          semver.intersects(userRange, required)
        );
      });
      if (toAdd.length === 0 && toRaise.length === 0) return null;

      const proposed = structuredClone(pkg);
      if (toAdd.length > 0) proposed.devDependencies ??= {};
      for (const [name, range] of toAdd) {
        proposed.devDependencies[name] = range;
      }
      for (const [name, required] of toRaise) {
        for (const field of ['dependencies', 'devDependencies']) {
          const own = proposed[field]?.[name];
          if (!own) continue;
          if (!semver.validRange(own)) continue;
          if (!semver.intersects(own, required) || semver.subset(own, required)) continue;
          proposed[field][name] = required;
        }
      }

      // Diff on LF-normalized text, then re-emit every context/removed line
      // with its own original ending (so git apply matches byte-for-byte)
      // and every added line with CRLF if the file has any, else LF.
      const indent = stripped.match(/^([ \t]+)"/m)?.[1] ?? 2;
      const trailingNewline = /\n$/.test(stripped);
      const useCRLF = stripped.includes('\r\n');
      const normalizedOld = stripped.replace(/\r\n/g, '\n');
      const normalizedNew = JSON.stringify(proposed, null, indent) + (trailingNewline ? '\n' : '');
      const structured = structuredPatch('a/package.json', 'b/package.json', normalizedOld, normalizedNew, 'package.json (current)', 'package.json (proposed)', { context: 3 });
      if (structured.hunks.length === 0) return null;

      // Raw original lines (BOM kept on line 1, per-line \r kept).
      const rawLines = packageJsonContent.split('\n');
      const addEnd = useCRLF ? '\r' : '';
      let out = `--- a/package.json\tpackage.json (current)\n+++ b/package.json\tpackage.json (proposed)\n`;
      for (const hunk of structured.hunks) {
        out += `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@\n`;
        let oldIdx = hunk.oldStart - 1;
        for (const line of hunk.lines) {
          const tag = line[0];
          if (tag === '\\') {
            out += `${line}\n`;
          } else if (tag === '+') {
            out += `+${line.slice(1)}${addEnd}\n`;
          } else {
            out += `${tag}${rawLines[oldIdx]}\n`;
            oldIdx++;
          }
        }
      }
      return out;
    },
  };
}
