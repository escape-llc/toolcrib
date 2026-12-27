/**
 * Scanners for the scale-phase-3 laws (#1221). A test helper, not production code.
 *
 * Law A (census): a compiler walk, with the type checker, over every exported
 * interface named `*SliceState`. A field is an ENUM when its resolved type (aliases and
 * inline unions flattened, `undefined` removed) is a union of two or more string
 * literals. It is ON A LADDER when that literal set is exactly Size5, Size3, or
 * either of those plus 'none' (set equality).
 *
 * Law B (rem ratchet): the TypeScript AST is walked and only string / template /
 * JSX-text tokens are searched, so comments can never count and `${}` holes in
 * template literals cannot break the match.
 *
 * TypeScript: TS 7's main export has no classic Compiler API, so the AST walks go through
 * the `scripts/lib/ts.js` facade (the one the generators use) over `typescript/sync`.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
// @ts-expect-error scripts/lib/ts.js is plain JavaScript with no declaration file.
import facade, { API, JsxEmit, ModuleKind, ModuleResolutionKind, ScriptTarget, SymbolFlags, TypeFlags } from '../../../scripts/lib/ts.js';

export { SymbolFlags, TypeFlags };

export const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const SRC = path.join(REPO_ROOT, 'src');

export type TsApi = any;

export function loadTs(): TsApi {
  return facade;
}

// ------------------------------------------------------------------ AST scaffold

/** A parsed source file, with parents set. The file name picks the parse mode: TSX when it ends in `.tsx`, else TS. */
export function parseSource(fileName: string, text: string): any {
  const kind = /\.tsx$/.test(fileName) ? facade.ScriptKind.TSX : facade.ScriptKind.TS;
  return facade.createSourceFile(fileName, text, facade.ScriptTarget.Latest, true, kind);
}

/** Calls `visit` on `node` and then on every descendant, depth first. */
export function walkAst(node: any, visit: (n: any) => void): void {
  visit(node);
  facade.forEachChild(node, (child: any) => walkAst(child, visit));
}

/** The node kinds that carry text a scan reads: string, template and JSX text tokens. Comments are never among them. */
export const TEXT_KINDS: ReadonlySet<number> = new Set([
  facade.SyntaxKind.StringLiteral,
  facade.SyntaxKind.NoSubstitutionTemplateLiteral,
  facade.SyntaxKind.TemplateHead,
  facade.SyntaxKind.TemplateMiddle,
  facade.SyntaxKind.TemplateTail,
  facade.SyntaxKind.JsxText,
]);

/** The name a call or `new` expression invokes: an identifier's text, a property access's member name, else null. */
export function calleeName(call: any): string | null {
  const c = call.expression;
  const K = facade.SyntaxKind;
  return c.kind === K.Identifier ? c.text : c.kind === K.PropertyAccessExpression ? c.name.text : null;
}

// ---------------------------------------------------------------- file listing

export interface ListFilesOptions {
  /** Matched against the file name; omitted, every file qualifies. */
  ext?: RegExp;
  /** True to drop a file; receives its path relative to `root`, with `/` separators. */
  skipFile?: (rel: string) => boolean;
  /** True to skip a directory, by name. `node_modules` and `.git` are always skipped. */
  pruneDir?: (name: string) => boolean;
  /** False lists only the files directly in `root`. Default true. */
  recursive?: boolean;
}

/**
 * Every file under `root`, as absolute paths, depth-first in `readdirSync` order (no sort, so a test
 * registers in the order its own walker did). A file `root` lists as itself; a missing `root` lists nothing.
 */
export function listFiles(root: string, opts: ListFilesOptions = {}): string[] {
  const { ext, skipFile, pruneDir, recursive = true } = opts;
  const out: string[] = [];
  if (!fs.existsSync(root)) return out;
  if (fs.statSync(root).isFile()) return [root];
  const visit = (dir: string, relDir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      const r = relDir ? `${relDir}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (recursive && e.name !== 'node_modules' && e.name !== '.git' && !pruneDir?.(e.name)) visit(p, r);
      } else if ((!ext || ext.test(e.name)) && !skipFile?.(r)) out.push(p);
    }
  };
  visit(root, '');
  return out;
}

/** The non-test toolkit source filter: `.ts`/`.tsx` except `.d.ts` and `*.test.*`, with `__tests__` pruned. */
export const SOURCE_FILES: ListFilesOptions = {
  ext: /\.tsx?$/,
  skipFile: (r) => /\.d\.ts$|\.test\.tsx?$/.test(r),
  pruneDir: (name) => name === '__tests__',
};

export const rel = (p: string) => path.relative(SRC, p).split(path.sep).join('/');

/**
 * Every non-test .ts/.tsx source file under src/ (#1273 D1): skips `__tests__`, `*.test.*`,
 * `.d.ts` and `node_modules`. Throws on an empty list so a broken walk can't pass vacuously.
 */
export function srcFiles(): string[] {
  const files = listFiles(SRC, SOURCE_FILES);
  if (files.length === 0) throw new Error('srcFiles found zero source files: vacuous scan refused.');
  return files;
}

/** Files Law A walks: every non-test source file under src/components and src/theme. */
export function lawAFiles(): string[] {
  const files = [...listFiles(path.join(SRC, 'components'), SOURCE_FILES), ...listFiles(path.join(SRC, 'theme'), SOURCE_FILES)];
  if (files.length === 0) throw new Error('Law A found zero source files: vacuous scan refused.');
  return files;
}

/** Files Law B scans: components/**\/*Slice.tsx and every non-test source file in theme/ except scale.ts. */
export function lawBFiles(): string[] {
  const comps = listFiles(path.join(SRC, 'components'), SOURCE_FILES).filter((p) => /Slice\.tsx$/.test(p));
  const theme = listFiles(path.join(SRC, 'theme'), SOURCE_FILES).filter((p) => path.basename(p) !== 'scale.ts');
  const files = [...comps, ...theme];
  if (files.length === 0) throw new Error('Law B found zero files: vacuous scan refused.');
  return files;
}

/** Files Law C scans (#1228): every non-test .ts/.tsx source file under src/components, slices included. */
export function lawCFiles(): string[] {
  const files = listFiles(path.join(SRC, 'components'), SOURCE_FILES);
  if (files.length === 0) throw new Error('Law C found zero files: vacuous scan refused.');
  return files;
}

// ------------------------------------------------------------------- Law A

let checkerApi: API | undefined;

/**
 * A program with a type checker, from TypeScript 7's `typescript/sync` API (the checker runs in a
 * native child process; nodes, types and symbols are remote handles). The API is closed at exit.
 */
export function createProgram(_ts: TsApi, rootFiles: string[]) {
  if (!checkerApi) {
    checkerApi = new API({ cwd: REPO_ROOT });
    process.on('exit', () => {
      try {
        checkerApi?.close();
      } catch {
        /* child already gone */
      }
    });
  }
  const program = checkerApi.createProgram(
    rootFiles.map((f) => f.split(path.sep).join('/')),
    {
      target: ScriptTarget.ES2020,
      module: ModuleKind.ESNext,
      moduleResolution: ModuleResolutionKind.Bundler,
      jsx: JsxEmit.ReactJSX,
      strict: true,
      skipLibCheck: true,
      noEmit: true,
      allowImportingTsExtensions: true,
      resolveJsonModule: true,
      types: [],
    }
  );
  return {
    getTypeChecker: (): any => program.getProject().checker,
    getSourceFile: (file: string): any => program.getSourceFile(file.split(path.sep).join('/')),
    getSourceFileNames: (): string[] => [...program.getSourceFileNames()],
  };
}

/** The (remote) node a symbol declaration handle points at. */
export const declarationOf = (handle: any): any => handle?.resolve();

export interface CensusField {
  /** The resolved literal members, sorted, when the field is an enum; null otherwise. */
  members: string[] | null;
}
export interface Census {
  /** interface name -> field name -> info. */
  interfaces: Map<string, { file: string; fields: Map<string, CensusField> }>;
}

export function censusSliceStates(ts: TsApi, program: any, inScope: (file: string) => boolean): Census {
  const checker = program.getTypeChecker();
  const interfaces: Census['interfaces'] = new Map();
  for (const fileName of program.getSourceFileNames() as string[]) {
    if (/\.d\.[cm]?ts$/.test(fileName) || !inScope(fileName)) continue;
    const sf = program.getSourceFile(fileName);
    if (!sf) continue;
    ts.forEachChild(sf, (node: any) => {
      const isInterface = ts.isInterfaceDeclaration(node);
      // A grouped slice's state is an exported type alias (`SliceState<groups>`, #1307); the generic `SliceState<D>` itself is not a slice.
      const isGroupedAlias = ts.isTypeAliasDeclaration(node) && !node.typeParameters;
      if (!(isInterface || isGroupedAlias) || !/SliceState$/.test(node.name.text)) return;
      const exported = (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export) !== 0;
      if (!exported) return;
      const declared = checker.getTypeAtLocation(node.name);
      const fields = new Map<string, CensusField>();
      for (const prop of checker.getPropertiesOfType(declared)) {
        const decl = declarationOf(prop.valueDeclaration ?? prop.declarations?.[0]) ?? node;
        const t = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(prop, decl));
        if (isGroupedAlias) {
          // Each group is a record or a sum of records: its leaves are fields keyed `group.leaf`, merged across the variants.
          // A leaf that is itself a record (or a union of records, such as an `Edge` inside a sum variant) is walked the
          // same way, so its fields are keyed `group.leaf.field` (#1308 step 5).
          const walk = (path: string, variants: any[]) => {
            const leaves = new Map<string, { members: Set<string>; other: boolean; records: any[] }>();
            for (const v of variants) {
              for (const leaf of checker.getPropertiesOfType(v)) {
                const lt = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(leaf, declarationOf(leaf.valueDeclaration ?? leaf.declarations?.[0]) ?? node));
                const acc = leaves.get(leaf.name) ?? { members: new Set<string>(), other: false, records: [] };
                const parts: any[] = lt.isUnionType() ? lt.getTypes() : [lt];
                for (const p of parts) {
                  if ((p.flags & TypeFlags.StringLiteral) !== 0) acc.members.add(String(p.value));
                  else {
                    acc.other = true;
                    if ((p.flags & TypeFlags.Object) !== 0) acc.records.push(p);
                  }
                }
                leaves.set(leaf.name, acc);
              }
            }
            for (const [leaf, acc] of leaves) {
              if (acc.records.length > 0) walk(`${path}.${leaf}`, acc.records);
              else fields.set(`${path}.${leaf}`, { members: !acc.other && acc.members.size >= 2 ? [...acc.members].sort() : null });
            }
          };
          walk(prop.name, t.isUnionType() ? t.getTypes() : [t]);
        } else {
          fields.set(prop.name, { members: enumMembers(ts, t) });
        }
      }
      interfaces.set(node.name.text, { file: sf.fileName, fields });
    });
  }
  if (interfaces.size === 0) throw new Error('Law A found zero *SliceState interfaces: vacuous scan refused.');
  return { interfaces };
}

function enumMembers(_ts: TsApi, t: any): string[] | null {
  if (!t.isUnionType()) return null;
  const parts: any[] = t.getTypes();
  if (parts.length < 2 || !parts.every((p) => (p.flags & TypeFlags.StringLiteral) !== 0)) return null;
  return parts.map((p) => String(p.value)).sort();
}

export const SIZE5 = ['xs', 'sm', 'md', 'lg', 'xl'];
export const SIZE3 = ['sm', 'md', 'lg'];
const eqSet = (a: string[], b: string[]) => a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i]);

export type LadderName =
  | 'Size5' | 'Size3'
  | 'Size5|none' | 'Size3|none'
  | 'Size5|hairline' | 'Size3|hairline'
  | 'Size5|none|hairline' | 'Size3|none|hairline';

/**
 * Which ladder a resolved literal set is exactly equal to, or null (#1228): Size5, Size3,
 * each alone, plus 'none', plus 'hairline', or plus both. Set equality, nothing looser.
 */
export function ladderOf(members: string[]): LadderName | null {
  const sets: Array<[LadderName, string[]]> = [
    ['Size5', SIZE5],
    ['Size3', SIZE3],
    ['Size5|none', [...SIZE5, 'none']],
    ['Size3|none', [...SIZE3, 'none']],
    ['Size5|hairline', [...SIZE5, 'hairline']],
    ['Size3|hairline', [...SIZE3, 'hairline']],
    ['Size5|none|hairline', [...SIZE5, 'none', 'hairline']],
    ['Size3|none|hairline', [...SIZE3, 'none', 'hairline']],
  ];
  for (const [name, set] of sets) if (eqSet(members, set)) return name;
  return null;
}

export const CATEGORIES_A = ['css-passthrough', 'kind', 'animation-kind', 'color-role', 'font-choice', 'mode', 'list-ladder'] as const;
export interface RegisterEntry {
  /** `<InterfaceName>.<field>`, e.g. `ButtonSliceState.fontWeight`. */
  key: string;
  category: string;
  reason: string;
}

/** Every problem the register and the census disagree on; empty means Law A holds. */
export function checkLadderLaw(census: Census, register: readonly RegisterEntry[]): string[] {
  const problems: string[] = [];
  const keys = new Set<string>();
  for (const e of register) {
    if (keys.has(e.key)) problems.push(`duplicate register entry ${e.key}`);
    keys.add(e.key);
    if (!(CATEGORIES_A as readonly string[]).includes(e.category)) problems.push(`${e.key}: unknown category '${e.category}'`);
    if (typeof e.reason !== 'string' || e.reason.trim() === '') problems.push(`${e.key}: empty reason`);
    const dot = e.key.indexOf('.');
    const iface = e.key.slice(0, dot);
    const field = e.key.slice(dot + 1); // a grouped slice's leaf is `group.leaf`
    const info = census.interfaces.get(iface);
    const f = info?.fields.get(field);
    if (!info) problems.push(`${e.key}: stale, interface ${iface} no longer exists`);
    else if (!f) problems.push(`${e.key}: stale, field no longer exists`);
    else if (!f.members) problems.push(`${e.key}: stale, field is no longer an enum`);
    else if (ladderOf(f.members)) problems.push(`${e.key}: now on a ladder (${ladderOf(f.members)}), remove the entry`);
  }
  for (const [iface, info] of census.interfaces) {
    for (const [field, f] of info.fields) {
      if (f.members && !ladderOf(f.members) && !keys.has(`${iface}.${field}`)) {
        problems.push(`${iface}.${field}: enum field (${f.members.join('|')}) is neither on a ladder nor in NOT_ON_A_LADDER`);
      }
    }
  }
  return problems;
}

/** Builds an in-memory program from `{ 'a.ts': source }` (written to a temp dir) and censuses it. */
export function censusOfSources(ts: TsApi, sources: Record<string, string>): Census {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ladderscan-'));
  try {
    const roots = Object.entries(sources).map(([name, text]) => {
      const p = path.join(dir, name);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, text);
      return p;
    });
    const program = createProgram(ts, roots);
    const norm = (p: string) => p.split(path.sep).join('/').toLowerCase();
    return censusSliceStates(ts, program, (f) => norm(f).startsWith(norm(dir)));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------------- Law B

const REM_RE = /(?<![\w.])-?(?:\d+\.?\d*|\.\d+)rem\b/g;

/** literal text -> occurrences, counting only code string/template/JSX text (never comments). */
export function scanRemLiterals(_ts: TsApi, text: string, fileName = 'x.tsx'): Record<string, number> {
  const sf = parseSource(fileName, text);
  const out: Record<string, number> = {};
  walkAst(sf, (n) => {
    if (TEXT_KINDS.has(n.kind)) {
      for (const m of n.getText(sf).matchAll(REM_RE)) out[m[0]] = (out[m[0]] ?? 0) + 1;
    }
  });
  return out;
}

export type RemCounts = Record<string, Record<string, number>>;

export function scanFiles(ts: TsApi, files: string[]): RemCounts {
  if (files.length === 0) throw new Error('Law B scanned zero files: vacuous scan refused.');
  const out: RemCounts = {};
  for (const f of files) {
    const counts = scanRemLiterals(ts, fs.readFileSync(f, 'utf8'), f);
    if (Object.keys(counts).length) out[rel(f)] = counts;
  }
  return out;
}

export const CATEGORIES_B = ['hairline', 'typography', 'kind-depth', 'shape', 'passthrough', 'global-token'] as const;
export interface AllowEntry {
  /** Path relative to src/, forward slashes. */
  file: string;
  /** The exact token, e.g. `0.0625rem`. */
  literal: string;
  /** Exact occurrence count in that file. */
  count: number;
  category: string;
  reason: string;
}

/** Every problem the allowlist and the scan disagree on; empty means Law B holds. */
export function checkRemLaw(actual: RemCounts, allow: readonly AllowEntry[]): string[] {
  const problems: string[] = [];
  const seen = new Map<string, AllowEntry>();
  for (const e of allow) {
    const k = `${e.file}\u0000${e.literal}`;
    if (seen.has(k)) problems.push(`duplicate allowlist entry ${e.file} ${e.literal}`);
    seen.set(k, e);
    if (!(CATEGORIES_B as readonly string[]).includes(e.category)) problems.push(`${e.file} ${e.literal}: unknown category '${e.category}'`);
    if (typeof e.reason !== 'string' || e.reason.trim() === '') problems.push(`${e.file} ${e.literal}: empty reason`);
    if (!Number.isInteger(e.count) || e.count < 1) problems.push(`${e.file} ${e.literal}: count must be a positive integer`);
  }
  for (const [file, lits] of Object.entries(actual)) {
    for (const [lit, n] of Object.entries(lits)) {
      const e = seen.get(`${file}\u0000${lit}`);
      if (!e) problems.push(`${file}: unlisted literal ${lit} (x${n})`);
      else if (e.count !== n) problems.push(`${file}: ${lit} appears ${n} times, allowlist says ${e.count}`);
    }
  }
  for (const e of allow) {
    if (!actual[e.file]?.[e.literal]) problems.push(`${e.file}: stale allowlist entry ${e.literal} (not found)`);
  }
  return problems;
}
