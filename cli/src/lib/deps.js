import semver from 'semver';

/**
 * Compare a control file's required peerDependencies against what's
 * already declared in the consumer's package.json, using real semver
 * range intersection rather than string equality.
 *
 * Four buckets (they partition the required names):
 *  - toAdd:      not present at all, safe to add
 *  - compatible: present and the user range is a subset of the required
 *                range (every version it admits satisfies it), leave alone
 *  - toRaise:    present and overlaps the required range but also admits
 *                versions outside it (e.g. ^1.20.0 vs ^1.23.0); propose
 *                raising it to the required range
 *  - conflicts:  present but no overlap (or an unrecognized specifier
 *                like "workspace:*" or a git URL) — needs a human decision
 */
export function resolveDependencyDecisions(userPkg, requiredDeps) {
  const userDeps = { ...(userPkg.dependencies || {}), ...(userPkg.devDependencies || {}) };

  const decisions = { toAdd: [], compatible: [], toRaise: [], conflicts: [] };

  for (const [name, requiredRange] of Object.entries(requiredDeps)) {
    const userRange = userDeps[name];

    if (!userRange) {
      decisions.toAdd.push({ name, range: requiredRange });
      continue;
    }

    if (!semver.validRange(userRange)) {
      decisions.conflicts.push({
        name,
        userRange,
        requiredRange,
        reason: 'unrecognized version specifier — cannot verify automatically',
      });
      continue;
    }

    if (semver.subset(userRange, requiredRange)) {
      decisions.compatible.push({ name, userRange, requiredRange });
    } else if (semver.intersects(userRange, requiredRange)) {
      decisions.toRaise.push({ name, userRange, requiredRange });
    } else {
      decisions.conflicts.push({ name, userRange, requiredRange, reason: 'version range mismatch' });
    }
  }

  return decisions;
}

/**
 * Produce the proposed package.json content (as an object) reflecting
 * toAdd and toRaise. `depsField` defaults to "dependencies" (core toolkit
 * peerDependencies); init.js's --with-tests path passes "devDependencies"
 * instead, since the test suite's own peer deps (vitest, testing-library,
 * jsdom — see toolcrib-tests.config.json) are dev tooling, not something a
 * consumer's production bundle should carry. `depsField` places toAdd
 * entries only.
 *
 * Each toRaise entry is rewritten to its requiredRange in every field
 * (dependencies, devDependencies) that declares the name, but only when
 * that field's own range is valid, intersects requiredRange and is not a
 * subset of it; any other field is left untouched (a stricter range is never
 * loosened, a non-overlapping or invalid one is never overwritten). Never mutates its input.
 */
export function buildProposedPackageJson(userPkg, toAdd, depsField = 'dependencies', toRaise = []) {
  const proposed = structuredClone(userPkg);
  if (toAdd.length > 0) proposed[depsField] ??= {};
  for (const { name, range } of toAdd) {
    proposed[depsField][name] = range;
  }
  for (const { name, requiredRange } of toRaise) {
    for (const field of ['dependencies', 'devDependencies']) {
      const own = proposed[field]?.[name];
      if (!own) continue;
      if (!semver.validRange(own)) continue;
      if (!semver.intersects(own, requiredRange) || semver.subset(own, requiredRange)) continue;
      proposed[field][name] = requiredRange;
    }
  }
  return proposed;
}

/**
 * Merge toolcrib's package.json "imports" subpath entry (e.g. `#toolcrib` ->
 * `./toolcrib/index.ts`) into a package.json object, leaving any other
 * "imports" entries the consumer already declared untouched.
 *
 * Returns `{ pkg, changed }` — `changed` is false when every entry is
 * already present with the exact value expected, so callers (init/merge)
 * can skip proposing a no-op patch.
 */
export function mergeImportsField(pkg, entry) {
  const current = pkg.imports || {};
  const alreadySet = Object.entries(entry).every(([key, value]) => current[key] === value);
  if (alreadySet) return { pkg, changed: false };

  const proposed = structuredClone(pkg);
  proposed.imports = { ...current, ...entry };
  return { pkg: proposed, changed: true };
}
