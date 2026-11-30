import { describe, it, expect } from 'vitest';
import ts from 'typescript';
import { annotationSlotNames, attachedSlots, checkSlotContract } from './slotContract.js';

// Same shape findComponentDeclarations() hands the contract: the exported
// variable declaration's name, annotation and initializer.
function check(source, name = 'Card') {
  const sourceFile = ts.createSourceFile('Fixture.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let decl = null;
  for (const stmt of sourceFile.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const d of stmt.declarationList.declarations) {
      if (ts.isIdentifier(d.name) && d.name.text === name) decl = { name, type: d.type, initializer: d.initializer };
    }
  }
  return checkSlotContract(sourceFile, decl ?? { name });
}

const GOOD = `
const CardRoot: React.FC<CardProps> = () => null;
const CardHeader: React.FC<HProps> = () => null;
export const Card: React.FC<CardProps> & { Header: React.FC<HProps> } =
  /* @__PURE__ */ Object.assign(CardRoot, {
    Header: /* @__PURE__ */ Object.assign(CardHeader, { displayName: 'Card.Header' }),
    displayName: 'Card',
  });
`;

describe('slot contract (#1033)', () => {
  it('accepts the target form', () => {
    expect(() => check(GOOD)).not.toThrow();
  });

  it('reads slot names from the annotation, excluding displayName', () => {
    const sf = ts.createSourceFile('x.tsx', 'let a: React.FC<P> & { A: X; B: Y; displayName: string };', ts.ScriptTarget.Latest, true);
    const type = sf.statements[0].declarationList.declarations[0].type;
    expect(annotationSlotNames(type)).toEqual(['A', 'B']);
  });

  it('reads attached slots from the Object.assign object, excluding displayName', () => {
    const sf = ts.createSourceFile('x.tsx', 'const a = Object.assign(R, { A, B: C, displayName: "a" });', ts.ScriptTarget.Latest, true);
    const init = sf.statements[0].declarationList.declarations[0].initializer;
    expect([...attachedSlots(init).keys()]).toEqual(['A', 'B']);
  });

  it('fails when a slot is attached but missing from the annotation', () => {
    const src = GOOD.replace('displayName: \'Card\',', "Footer: /* @__PURE__ */ Object.assign(CardHeader, {}), displayName: 'Card',");
    expect(() => check(src)).toThrow(/Card .*attached by Object\.assign but missing from the annotation: Footer/);
  });

  it('fails when a slot is annotated but not attached', () => {
    const src = GOOD.replace('{ Header: React.FC<HProps> }', '{ Header: React.FC<HProps>; Footer: React.FC<HProps> }');
    expect(() => check(src)).toThrow(/Card .*annotated but not attached by Object\.assign: Footer/);
  });

  it('fails on a remaining top-level Component.Slot = assignment', () => {
    expect(() => check(GOOD + '\nCard.Footer = () => null;')).toThrow(/Card .*top-level statement `Card\.Footer = \.\.\.`/);
  });

  it('fails on a remaining top-level Component.displayName = assignment, including a nested one', () => {
    expect(() => check(GOOD + "\nCard.displayName = 'Card';")).toThrow(/`Card\.displayName = \.\.\.`/);
    expect(() => check(GOOD + "\nCard.Header.displayName = 'Card.Header';")).toThrow(/`Card\.Header\.displayName = \.\.\.`/);
  });

  it('fails on an Object.assign without a leading @__PURE__', () => {
    const src = GOOD.replace('/* @__PURE__ */ Object.assign(CardRoot', 'Object.assign(CardRoot');
    expect(() => check(src)).toThrow(/Card .*Object\.assign without a leading \/\* @__PURE__ \*\//);
  });

  it('fails on a nested slot Object.assign without its own @__PURE__', () => {
    const src = GOOD.replace('Header: /* @__PURE__ */ Object.assign(CardHeader', 'Header: Object.assign(CardHeader');
    expect(() => check(src)).toThrow(/without a leading \/\* @__PURE__ \*\//);
  });

  it('fails on a forwardRef/memo inside the initializer without its own @__PURE__ (#1058)', () => {
    const wrapped = (inner) => `
export const Card: React.FC<CardProps> & { Header: React.FC<HProps> } =
  /* @__PURE__ */ Object.assign(${inner}, {
    Header: /* @__PURE__ */ Object.assign(CardHeader, { displayName: 'Card.Header' }),
    displayName: 'Card',
  });
`;
    expect(() => check(wrapped('React.forwardRef<HTMLDivElement, P>((p, ref) => null)'))).toThrow(/forwardRef call without a leading/);
    expect(() => check(wrapped('forwardRef((p, ref) => null)'))).toThrow(/forwardRef call without a leading/);
    expect(() => check(wrapped('React.memo(CardRoot)'))).toThrow(/memo call without a leading/);
    expect(() => check(wrapped('/* @__PURE__ */ React.forwardRef<HTMLDivElement, P>((p, ref) => null)'))).not.toThrow();
    expect(() => check(wrapped('/* @__PURE__ */ React.memo(CardRoot)'))).not.toThrow();
  });

  it('ignores a forwardRef call inside a function body (render time, not import time)', () => {
    const src = `export const Card: React.FC<P> = /* @__PURE__ */ Object.assign(() => { const X = React.forwardRef(() => null); return X; }, {});`;
    expect(() => check(src)).not.toThrow();
  });

  it('accepts a plain component with no slots and no Object.assign', () => {
    expect(() => check('export const Card: React.FC<CardProps> = () => null;')).not.toThrow();
  });

  it('applies the statement guard to a component with no variable declaration (function components)', () => {
    expect(() => check('export function Form() {}\nForm.X = 1;', 'Form')).toThrow(/top-level statement `Form\.X = \.\.\.`/);
  });
});
