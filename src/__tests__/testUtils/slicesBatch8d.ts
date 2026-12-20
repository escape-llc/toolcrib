/// <reference types="vite/client" />
/**
 * Helpers of #1308 step 8, batch 8d (manifest per-token entries). See `slicesBatch8d.law.test.tsx`.
 *
 * The expected entries come from the running objects: the registry's built-in slices, their `ownedVars`, and the
 * `kinds` of the grouped slice with the same id. Every helper throws on an empty or partial read.
 */
import manifestJson from '../../../ai-docs/component-manifest.json';
import { globalThemeSliceRegistry } from '../../theme/slice';
import { ensureThemeSlicesRegistered } from '../../theme/registerThemeSlices';

export interface TokenEntry {
  name: string;
  kind: string;
  slice: string;
  group: string;
}

export const manifest = manifestJson as unknown as {
  themeSystem: { cssVariables: string[]; slices: { id: string; name: string }[]; tokens?: TokenEntry[] };
};

/** The manifest's per-token entries; throws while there are none. */
export function tokens(): TokenEntry[] {
  const list = manifest.themeSystem.tokens;
  if (!Array.isArray(list) || list.length === 0) throw new Error('the manifest has no themeSystem.tokens entries');
  return list;
}

const MODULES = import.meta.glob(['../../theme/*.{ts,tsx}', '../../components/**/*Slice.tsx'], { eager: true }) as Record<string, Record<string, unknown>>;

interface Grouped {
  id: string;
  groups: Record<string, { vars: readonly string[]; kinds: Readonly<Record<string, string>> }>;
}

export interface BuiltIn {
  id: string;
  /** Repo path of the file that exports the grouped slice. */
  file: string;
  ownedVars: Readonly<Record<string, readonly string[]>>;
  grouped: Grouped;
}

/** Every built-in slice in registration order, with its grouped export. */
export function builtIns(): BuiltIn[] {
  ensureThemeSlicesRegistered();
  const found = new Map<string, { file: string; grouped: Grouped }>();
  for (const [key, mod] of Object.entries(MODULES)) {
    for (const [name, value] of Object.entries(mod)) {
      const id = (value as Partial<Grouped> | undefined)?.id;
      if (name.endsWith('Grouped') && typeof id === 'string') found.set(id, { file: key.replace('../../', 'src/'), grouped: value as Grouped });
    }
  }
  const slices = globalThemeSliceRegistry.getAll();
  if (slices.length === 0) throw new Error('the registry is empty');
  return slices.map((slice) => {
    const hit = found.get(slice.id);
    if (!hit) throw new Error(`no grouped export for the slice ${slice.id}`);
    if (!slice.ownedVars || Object.keys(slice.ownedVars).length === 0) throw new Error(`the slice ${slice.id} owns nothing`);
    return { id: slice.id, ownedVars: slice.ownedVars as BuiltIn['ownedVars'], ...hit };
  });
}

/** One entry per owned variable: slices in registration order, groups in declaration order, variables in `vars` order. */
export function expectedTokens(): TokenEntry[] {
  return builtIns().flatMap(({ id, ownedVars, grouped }) =>
    Object.entries(ownedVars).flatMap(([group, names]) =>
      names.map((name) => {
        const kind = grouped.groups[group]?.kinds[name];
        if (!kind) throw new Error(`no kind for ${id}.${group} ${name}`);
        return { name, kind, slice: id, group };
      }),
    ),
  );
}

const SOURCES = import.meta.glob(['../../theme/**/*.{ts,tsx}', '../../components/**/*.{ts,tsx}'], { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

/**
 * The theme-level scan as `generate-manifest.js`'s header and the contract define it, written from that definition:
 * every complete `--ai-*` name under src/theme and src/components. A match followed by `-` is the head of an
 * interpolated name and is not a name.
 */
export function scannedNames(): string[] {
  if (Object.keys(SOURCES).length === 0) throw new Error('no sources read');
  const names = new Set<string>();
  for (const text of Object.values(SOURCES)) {
    for (const [name] of text.matchAll(/--ai-[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*(?![a-zA-Z0-9-])/g)) names.add(name);
  }
  return [...names].sort();
}
