'use client';

/**
 * The generic Theme Editor control (#1308): the widget and its options come from each group's `control` descriptor,
 * the rows, their labels, order and overrides from the editor's spec table (`sliceSpecs.ts`). Nothing here knows
 * which slice it draws.
 */
import { Fragment, useId, type ReactNode } from 'react';
import { FieldHelp, FieldRow } from './ThemeEditorFieldRow';
import { Slider } from '../Form/Slider';
import { Switch, Checkbox } from '../Form/FormComponents';
import { type GroupControl } from '../../theme/groupedSlice';
import { type Edge, type EdgeWidth } from '../../theme/groups/edgeGroup';
import { SIZE5_STEPS } from '../../theme/scale';
import { type ControlSpec, type SliceSpec } from './sliceSpecs';

interface DerivableGroup {
  readonly control: GroupControl;
  normalize(input: unknown): any;
}

/** What the emitter reads of a grouped slice. */
export interface Derivable {
  readonly groups: Readonly<Record<string, DerivableGroup>>;
  readonly moves: { set(group: string, value: any): any };
  compile(moves: any[]): any;
}

type SumControl = Extract<GroupControl, { type: 'sum' }>;

const HAIRLINE = 'hairline';

/** The one control for an `Edge` value: a line switch, and the width only while the line is solid. */
export function EdgeControl({ label, tooltip, edge, widths = SIZE5_STEPS, onChange }: { label: string; tooltip?: string; edge: Edge; widths?: readonly string[]; onChange: (next: Edge) => void }) {
  return (
    <>
      <FieldRow
        label={label}
        tooltip={tooltip}
        value={edge.line}
        onChange={val => onChange(val === 'none' ? { line: 'none' } : { line: 'solid', width: edge.line === 'solid' ? edge.width : HAIRLINE })}
        options={[
          { label: 'None', value: 'none' },
          { label: 'Solid', value: 'solid' },
        ]}
      />
      {edge.line === 'solid' && (
        <FieldRow
          label={`${label} Width`}
          value={edge.width}
          onChange={val => onChange({ line: 'solid', width: val as EdgeWidth })}
          // The hairline is the implementation-defined width, not a step, and leads the list.
          options={[{ label: 'hairline (thin)', value: HAIRLINE }, ...widths.filter(w => w !== HAIRLINE).map(w => ({ label: w, value: w }))]}
        />
      )}
    </>
  );
}

/**
 * A labelled slider with a readout. The spec's range and step are in value units; `scale` turns a value into the
 * slider's integer position.
 */
function SliderRow({ spec, title, value, min, max, disabled, onChange }: { spec: ControlSpec; title: string; value: number; min: number; max: number; disabled?: boolean; onChange: (next: number) => void }) {
  const helpId = useId();
  const { label, tooltip, step, scale, unit, decimals, commitOnRelease, compact } = spec;
  const position = (n: number) => (scale === undefined ? n : Math.round(n * scale));
  const amount = (at: number) => (scale === undefined ? at : at / scale);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '0.25rem' : '0.375rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: compact ? '0.75rem' : '0.875rem', fontWeight: compact ? undefined : 'var(--ai-font-weight-semibold, 600)' }}>
        <span>{title}</span>
        {tooltip && <FieldHelp label={label} tooltip={tooltip} id={helpId} />}
        <span>{`${decimals === undefined ? value : value.toFixed(decimals)}${unit ?? ''}`}</span>
      </div>
      <Slider
        aria-label={label}
        aria-describedby={tooltip ? helpId : undefined}
        getAriaValueText={unit === undefined ? undefined : at => `${amount(at)}${unit}`}
        min={position(min)}
        max={position(max)}
        step={step === undefined ? undefined : position(step)}
        value={position(value)}
        disabled={disabled}
        commitOnRelease={commitOnRelease}
        onChange={at => onChange(amount(at))}
      />
    </div>
  );
}

interface Row {
  control: GroupControl;
  spec: ControlSpec;
  /** The slider's visible title; the label where the spec names none. */
  title: string;
  value: any;
  disabled?: boolean;
  set: (next: unknown) => void;
}

/** One value drawn from its descriptor. A `custom` value is a slider or a select as the spec's range or options say. */
function rows({ control, spec, title, value, disabled, set }: Row): ReactNode {
  const { label, tooltip, options: names } = spec;
  if (spec.widget !== undefined) {
    const Toggle = spec.widget === 'checkbox' ? Checkbox : Switch;
    return <Toggle label={label} checked={value === true} onChange={set} />;
  }
  if (control.type === 'custom') {
    if (spec.min !== undefined) return rows({ control: { type: 'number', field: null, min: spec.min, max: spec.max! }, spec, title, value, disabled, set });
    if (names === undefined) return null;
    return rows({ control: { type: 'choice', field: null, options: Object.keys(names) }, spec, title, value, disabled, set });
  }
  const option = (v: string) => ({ value: v, label: names?.[v] ?? v });
  const at = (field: string | null) => (field === null ? value : value[field]);
  const wrap = (field: string | null, v: unknown) => (field === null ? v : { [field]: v });
  switch (control.type) {
    case 'choice':
    case 'step': {
      const current = at(control.field);
      return (
        <FieldRow
          label={label}
          tooltip={tooltip}
          value={String(current)}
          onChange={v => set(wrap(control.field, typeof current === 'boolean' ? v === 'true' : v))}
          options={(control.type === 'choice' ? control.options : control.values).map(option)}
          disabled={disabled}
        />
      );
    }
    case 'tier':
      return <FieldRow label={label} tooltip={tooltip} value={value.base} onChange={base => set({ ...value, base })} options={control.values.map(option)} />;
    case 'edge':
      return <EdgeControl label={label} tooltip={tooltip} edge={value} widths={control.widths} onChange={set} />;
    case 'number':
      return (
        <SliderRow
          spec={spec}
          title={title}
          value={at(control.field)}
          min={spec.min ?? control.min}
          max={spec.max ?? control.max}
          disabled={disabled}
          onChange={n => set(wrap(control.field, n))}
        />
      );
    default:
      return null;
  }
}

/** A sum's tag, as a select or a toggle, followed (unless `tagOnly`) by the current case's fields. */
function sumRows(control: SumControl, spec: ControlSpec, value: any, set: (next: unknown) => void): ReactNode {
  const { label, tooltip, options: names, widget, on = true, tagOnly } = spec;
  // The other fields are kept: the group's `normalize` drops what the new case lacks and fills what it adds.
  const to = (tag: string | boolean) => set({ ...value, [control.tag]: tag });
  const Toggle = widget === 'checkbox' ? Checkbox : Switch;
  const current = control.cases.find(c => c.tag === value[control.tag]);
  return (
    <>
      {widget !== undefined ? (
        <Toggle label={label} checked={value[control.tag] === on} onChange={checked => to(checked ? on : control.cases.find(c => c.tag !== on)!.tag)} />
      ) : (
        <FieldRow
          label={label}
          tooltip={tooltip}
          value={String(value[control.tag])}
          onChange={v => to(control.cases.find(c => String(c.tag) === v)!.tag)}
          options={control.cases.map(c => ({ value: String(c.tag), label: names?.[String(c.tag)] ?? String(c.tag) }))}
        />
      )}
      {!tagOnly &&
        Object.entries(current?.fields ?? {}).map(([name, field]) => (
          <Fragment key={name}>
            {rows({ control: field, spec: { label: `${label} ${name}` }, title: `${label} ${name}`, value: value[name], set: next => set({ ...value, [name]: next }) })}
          </Fragment>
        ))}
    </>
  );
}

/** One spec entry: a whole group, or one field of its value. */
function entryRows(group: DerivableGroup, spec: ControlSpec, value: any, set: (next: unknown) => void): ReactNode {
  const { control } = group;
  const { field } = spec;
  const sum = control.type === 'sum' ? control : undefined;
  const title = spec.titles?.[String(value[sum?.tag ?? ''])] ?? spec.title ?? spec.label;
  if (field === undefined) return sum ? sumRows(sum, spec, value, set) : rows({ control, spec, title, value, set });

  // A field the current value lacks is hidden, unless the spec shows the default of the case that has it.
  const present = field in value;
  if (!present && spec.absent === undefined) return null;
  const home = present ? sum?.cases.find(c => c.tag === value[sum.tag]) : sum?.cases.find(c => field in c.fields);
  const base = !present && sum && home ? { ...value, [sum.tag]: home.tag } : value;
  return rows({
    control: home?.fields[field] ?? { type: 'custom' },
    spec,
    title,
    value: present ? value[field] : group.normalize(base)[field],
    disabled: !present && spec.absent === 'disabled',
    set: next => set({ ...base, [field]: next }),
  });
}

/**
 * The editor control of a grouped slice. With a spec, its entries are the rows in display order; without one, every
 * group is shown in key order under its own name. `unit` and `custom` groups draw nothing unless the spec says how.
 */
export function deriveControls(grouped: Derivable, spec?: SliceSpec): (state: any, onChange: (patch: any) => void) => ReactNode {
  return (state, onChange) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {Object.entries(spec ?? Object.fromEntries(Object.keys(grouped.groups).map(name => [name, { label: name } as ControlSpec]))).map(([key, entry]) => {
        const name = entry.group ?? key;
        return (
          <Fragment key={key}>
            {entryRows(grouped.groups[name]!, entry, state[name], next => onChange(grouped.compile([grouped.moves.set(name, next)])))}
          </Fragment>
        );
      })}
    </div>
  );
}
