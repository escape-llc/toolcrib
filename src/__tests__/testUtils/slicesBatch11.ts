// Helper for the #1308 step 11 laws (`slicesBatch11.law.test.tsx`): the node slots of every component that takes
// `overrides`, read from the exported prop types with the compiler's type checker. TypeScript 6 comes from
// `scripts/node_modules` (see `ladderScan.ts`).
import path from 'node:path';
import { REPO_ROOT, createProgram, loadTs, type TsApi } from './ladderScan';

const SRC = path.join(REPO_ROOT, 'src').split(path.sep).join('/') + '/';
const NODE_NAMES = new Set(['ReactElement', 'ReactPortal', 'Element', 'ReactNode']);

/**
 * `component -> slot paths`. A component is every export of `entry` whose first argument has an `overrides` property,
 * plus `X.Member` components whose own props have one. A compound's other member components are parts of it: their
 * slots are listed under it as `Member.prop`.
 *
 * A slot is a property whose type admits a React element, or a function (render function, component type) whose
 * result does. Paths: `a.b` a property, `a[]` an array element, `a()` a function's result. Objects declared under
 * `src/` are walked into; `overrides` itself is not. Throws when nothing is found.
 */
export function nodeSlots(entry = path.join(REPO_ROOT, 'src', 'index.ts')): Record<string, string[]> {
  const ts: TsApi = loadTs();
  const program = createProgram(ts, [entry]);
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(entry.split(path.sep).join('/'));
  if (!source) throw new Error(`not in the program: ${entry}`);

  const parts = (t: any): any[] => (t.isUnion() || t.isIntersection() ? t.types : [t]);
  const inSrc = (t: any): boolean =>
    !!(t.aliasSymbol ?? t.symbol)?.declarations?.some((d: any) => d.getSourceFile().fileName.startsWith(SRC));
  const isElement = (t: any): boolean => {
    const symbol = t.symbol ?? t.aliasSymbol;
    if (!symbol || !NODE_NAMES.has(symbol.name)) return false;
    return !!symbol.declarations?.some((d: any) => /@types\/react\//.test(d.getSourceFile().fileName));
  };
  const admitsNode = (t: any): boolean => parts(t).some(isElement);

  function walk(type: any, at: string, out: Set<string>, seen: Set<any>): void {
    if (admitsNode(type)) out.add(at);
    for (const t of parts(type)) {
      if (isElement(t) || seen.has(t)) continue;
      const next = new Set(seen).add(t);
      if (checker.isArrayType(t) || checker.isTupleType(t)) {
        for (const item of checker.getTypeArguments(t)) walk(item, `${at}[]`, out, next);
        continue;
      }
      const signatures = [...t.getCallSignatures(), ...t.getConstructSignatures()];
      for (const s of signatures) walk(s.getReturnType(), `${at}()`, out, next);
      if (signatures.length === 0 && t.flags & ts.TypeFlags.Object && inSrc(t)) {
        for (const p of t.getProperties()) walk(checker.getTypeOfSymbolAtLocation(p, source), `${at}.${p.name}`, out, next);
      }
    }
  }

  /** The props of a component value: the first parameter of each call signature, when the result admits a node. */
  const propsOf = (type: any): any[] =>
    type
      .getCallSignatures()
      .filter((s: any) => s.parameters.length > 0 && admitsNode(s.getReturnType()))
      .map((s: any) => checker.getTypeOfSymbolAtLocation(s.parameters[0], source));
  const takesOverrides = (props: any[]) => props.some((p) => parts(p).some((t) => !!t.getProperty('overrides')));
  const slotsOf = (props: any[], prefix: string, out: Set<string>) => {
    for (const whole of props) {
      for (const member of whole.isUnion() ? whole.types : [whole]) {
        for (const p of member.getProperties()) {
          if (p.name !== 'overrides') walk(checker.getTypeOfSymbolAtLocation(p, source), prefix + p.name, out, new Set());
        }
      }
    }
  };

  const found: Record<string, Set<string>> = {};
  for (let symbol of checker.getExportsOfModule(checker.getSymbolAtLocation(source))) {
    const name = symbol.name;
    if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    if (!(symbol.flags & ts.SymbolFlags.Value) || !/^[A-Z]/.test(name)) continue;
    const type = checker.getTypeOfSymbolAtLocation(symbol, source);
    const props = propsOf(type);
    const members = type
      .getProperties()
      .map((p: any) => ({ name: p.name as string, props: propsOf(checker.getTypeOfSymbolAtLocation(p, source)) }))
      .filter((m: { name: string; props: any[] }) => /^[A-Z]/.test(m.name) && m.props.length > 0);
    const root = takesOverrides(props);
    if (root) slotsOf(props, '', (found[name] ??= new Set()));
    for (const m of members) {
      if (takesOverrides(m.props)) slotsOf(m.props, '', (found[`${name}.${m.name}`] ??= new Set()));
      else if (root) slotsOf(m.props, `${m.name}.`, found[name]);
    }
  }
  if (Object.keys(found).length === 0) throw new Error('no component with an overrides prop: the scan is vacuous');
  return Object.fromEntries(Object.entries(found).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, [...v].sort()]));
}
