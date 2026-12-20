'use client';

/**
 * The generic Theme Editor control (#1308): the widget and its options come from each group's `control` descriptor,
 * the labels, order and visibility from the editor's spec table (`sliceSpecs.ts`).
 */
import { Fragment, type ReactNode } from 'react';
import { FieldRow } from './ThemeEditorFieldRow';
import { Slider } from '../Form/Slider';
import { type GroupControl } from '../../theme/groupedSlice';
import { type Edge, type EdgeWidth } from '../../theme/groups/edgeGroup';
import { SIZE5_STEPS } from '../../theme/scale';
import { type SliceSpec } from './sliceSpecs';

/** What the emitter reads of a grouped slice. */
interface Derivable {
  readonly groups: Readonly<Record<string, { readonly control: GroupControl }>>;
  readonly moves: { set(group: string, value: any): any };
  compile(moves: any[]): any;
}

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

interface Row {
  control: GroupControl;
  label: string;
  tooltip?: string;
  names?: Readonly<Record<string, string>>;
  value: any;
  set: (next: unknown) => void;
}

function rows({ control, label, tooltip, names, value, set }: Row): ReactNode {
  const option = (v: string) => ({ value: v, label: names?.[v] ?? v });
  const at = (field: string | null) => (field === null ? value : value[field]);
  const wrap = (field: string | null, v: unknown) => (field === null ? v : { [field]: v });
  switch (control.type) {
    case 'choice':
    case 'step':
      return (
        <FieldRow
          label={label}
          tooltip={tooltip}
          value={at(control.field)}
          onChange={v => set(wrap(control.field, v))}
          options={(control.type === 'choice' ? control.options : control.values).map(option)}
        />
      );
    case 'tier':
      return <FieldRow label={label} tooltip={tooltip} value={value.base} onChange={base => set({ ...value, base })} options={control.values.map(option)} />;
    case 'edge':
      return <EdgeControl label={label} tooltip={tooltip} edge={value} widths={control.widths} onChange={set} />;
    case 'number':
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', fontWeight: 'var(--ai-font-weight-semibold, 600)' }}>
            <span>{label}</span>
            <span>{at(control.field)}</span>
          </div>
          <Slider aria-label={label} min={control.min} max={control.max} value={at(control.field)} onChange={n => set(wrap(control.field, n))} />
        </div>
      );
    case 'sum': {
      const current = control.cases.find(c => c.tag === value[control.tag]);
      return (
        <>
          <FieldRow
            label={label}
            tooltip={tooltip}
            value={String(value[control.tag])}
            // `normalize` fills the new case's fields.
            onChange={v => set({ [control.tag]: control.cases.find(c => String(c.tag) === v)!.tag })}
            options={control.cases.map(c => option(String(c.tag)))}
          />
          {Object.entries(current?.fields ?? {}).map(([name, field]) => (
            <Fragment key={name}>
              {rows({ control: field, label: `${label} ${name}`, value: value[name], set: next => set({ ...value, [name]: next }) })}
            </Fragment>
          ))}
        </>
      );
    }
    default:
      return null;
  }
}

/**
 * The editor control of a grouped slice. With a spec, its keys are the shown groups in display order; without one,
 * every group is shown in key order under its own name. `unit` and `custom` groups draw nothing.
 */
export function deriveControls(grouped: Derivable, spec?: SliceSpec): (state: any, onChange: (patch: any) => void) => ReactNode {
  return (state, onChange) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {Object.keys(spec ?? grouped.groups).map(group => (
        <Fragment key={group}>
          {rows({
            control: grouped.groups[group]!.control,
            label: spec?.[group]?.label ?? group,
            tooltip: spec?.[group]?.tooltip,
            names: spec?.[group]?.options,
            value: state[group],
            set: next => onChange(grouped.compile([grouped.moves.set(group, next)])),
          })}
        </Fragment>
      ))}
    </div>
  );
}
