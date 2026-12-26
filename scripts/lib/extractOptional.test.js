import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

// Issue #1357, contract 4: an optional prop stays optional in the manifest.
// extract.js marks a prop `required: true` unless its member has no `?`
// (a `questionToken` on the classic Compiler API; the token is renamed on
// the TypeScript 7 API, and a missed rename is silent: every optional prop
// would turn required). Reads the committed manifest directly, for the
// reason extract.test.js documents (extract.js cannot load under Vitest), and
// anchors each expectation in the prop's declaration in src/.
const readJson = (rel) => JSON.parse(fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8'));
const readText = (rel) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');
const component = (name) => {
  const found = readJson('ai-docs/component-manifest.json').components.find((c) => c.name === name);
  if (!found) throw new Error(`component ${name} missing from the manifest`);
  return found;
};

describe('extract.js -- optional versus required props in the manifest', () => {
  it('keeps an optional prop (`size?: ControlSize`) optional: no `required` flag', () => {
    expect(readText('src/components/Form/FormComponents.tsx')).toMatch(/^\s+size\?: ControlSize;/m);
    const { size } = component('Button').props;
    expect(size).toBeDefined();
    expect(size.required).toBeUndefined();
  });

  it('marks a required prop (`label: string`) required', () => {
    expect(readText('src/components/Layout/AccessibleIcon.tsx')).toMatch(/^\s+label: string;/m);
    expect(component('AccessibleIcon').props.label.required).toBe(true);
  });

  it('flags some props required and leaves others unflagged (the rename cannot flip them all)', () => {
    const entries = readJson('ai-docs/component-manifest.json').components.flatMap((c) => Object.values(c.props ?? {}));
    expect(entries.filter((p) => p.required === true).length).toBeGreaterThan(0);
    expect(entries.filter((p) => p.required === undefined).length).toBeGreaterThan(entries.length / 4);
  });
});
