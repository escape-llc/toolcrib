// Helper for the #1308 step 11 laws (`slicesBatch11.law.test.tsx`): the node slots of every component that takes
// `overrides`, read from the exported prop types with the compiler's type checker. The checker is TypeScript 7's
// `typescript/sync` API (see `ladderScan.ts`): types, symbols and declarations are remote handles.
import path from 'node:path';
import { REPO_ROOT, SymbolFlags, TypeFlags, createProgram, declarationOf, loadTs, type TsApi } from './ladderScan';

const SRC = path.join(REPO_ROOT, 'src').split(path.sep).join('/').toLowerCase() + '/';
const NODE_NAMES = new Set(['ReactElement', 'ReactPortal', 'Element', 'ReactNode']);
const fileOfDeclaration = (handle: any): string => String(declarationOf(handle)?.getSourceFile().fileName ?? '');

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
  const source = program.getSourceFile(entry);
  if (!source) throw new Error(`not in the program: ${entry}`);

  const parts = (t: any): any[] => (t.isUnionType() || t.isIntersectionType() ? [...t.getTypes()] : [t]);
  const symbolOf = (t: any) => t.getSymbol() ?? t.getAliasSymbol();
  const inSrc = (t: any): boolean =>
    !!(t.getAliasSymbol() ?? t.getSymbol())?.declarations?.some((d: any) => fileOfDeclaration(d).toLowerCase().startsWith(SRC));
  const isElement = (t: any): boolean => {
    const symbol = symbolOf(t);
    if (!symbol || !NODE_NAMES.has(symbol.name)) return false;
    return !!symbol.declarations?.some((d: any) => /@types\/react\//.test(fileOfDeclaration(d)));
  };
  const admitsNode = (t: any): boolean => parts(t).some(isElement);
  // A property of an instantiated generic is a synthetic symbol the remote checker cannot be handed back by
  // reference, so a property's type is read through its owner by name.
  const typeOfProperty = (owner: any, p: any): any =>
    checker.getTypeOfPropertyOfType(owner, p.escapedName) ?? checker.getTypeOfSymbolAtLocation(p, source);

  function walk(type: any, at: string, out: Set<string>, seen: Set<number>): void {
    if (admitsNode(type)) out.add(at);
    for (const t of parts(type)) {
      if (isElement(t) || seen.has(t.id)) continue;
      const next = new Set(seen).add(t.id);
      if (checker.isArrayType(t) || checker.isTupleType(t)) {
        for (const item of checker.getTypeArguments(t)) walk(item, `${at}[]`, out, next);
        continue;
      }
      const signatures = [...t.getCallSignatures(), ...t.getConstructSignatures()];
      for (const s of signatures) walk(s.getReturnType(), `${at}()`, out, next);
      if (signatures.length === 0 && t.flags & TypeFlags.Object && inSrc(t)) {
        for (const p of t.getProperties()) walk(typeOfProperty(t, p), `${at}.${p.name}`, out, next);
      }
    }
  }

  /** The props of a component value: the first parameter of each call signature, when the result admits a node. */
  const propsOf = (type: any): any[] =>
    type
      .getCallSignatures()
      .filter((s: any) => s.parameters.length > 0 && admitsNode(s.getReturnType()))
      .map((s: any) => checker.getParameterType(s, 0));
  const takesOverrides = (props: any[]) => props.some((p) => parts(p).some((t) => !!t.getProperty('overrides')));
  const slotsOf = (props: any[], prefix: string, out: Set<string>) => {
    for (const whole of props) {
      for (const member of whole.isUnionType() ? whole.getTypes() : [whole]) {
        for (const p of member.getProperties()) {
          if (p.name !== 'overrides') walk(typeOfProperty(member, p), prefix + p.name, out, new Set());
        }
      }
    }
  };

  const found: Record<string, Set<string>> = {};
  for (let symbol of checker.getExportsOfModule(checker.getSymbolAtLocation(source))) {
    const name = symbol.name;
    if (symbol.flags & SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    if (!(symbol.flags & SymbolFlags.Value) || !/^[A-Z]/.test(name)) continue;
    const type = checker.getTypeOfSymbolAtLocation(symbol, source);
    const props = propsOf(type);
    const members = type
      .getProperties()
      .filter((p: any) => /^[A-Z]/.test(p.name))
      .map((p: any) => ({ name: p.name as string, props: propsOf(typeOfProperty(type, p)) }))
      .filter((m: { name: string; props: any[] }) => m.props.length > 0);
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
