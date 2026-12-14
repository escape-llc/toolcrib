'use client';

import { TooltipWithBounds } from '@visx/tooltip';
import { useSurfaceOverlay } from '../../theme/SurfaceContext';
import { cornerRadius } from '../../theme/ruleReads';

export interface ChartTooltipRow {
  label: string;
  value: string;
  /** Series color, rendered as a short line-key beside the label (never a filled box — see dataviz interaction spec). */
  color?: string;
}

/**
 * Shared tooltip shell for `BarChart`/`LineChart`/`PieChart` — internal,
 * not part of the public manifest. Values lead (bold); labels follow
 * (regular weight) — the legend's hierarchy inverted, since here the
 * reader already has the series and wants the number. Both use
 * `--ai-color-text`, not a secondary/muted tone: at tooltip scale
 * (0.75rem) a muted label reads as low-contrast rather than "secondary
 * emphasis," so weight alone carries the distinction. Series identity
 * rides a short stroke beside each row, not a filled swatch.
 */
export function ChartTooltip({
  left,
  top,
  title,
  rows,
}: {
  left: number;
  top: number;
  title?: string;
  rows: ChartTooltipRow[];
}) {
  // Surface mode (from React context): level 2 with no border.
  const surface = useSurfaceOverlay();
  return (
    <TooltipWithBounds
      left={left}
      top={top}
      // visx drops the `style` below whenever `unstyled` is set, so in border mode (frozen byte-identical by
      // #1289's N4 fixture) the shell paints nothing today. Surface mode needs its level and edge, so it
      // lets the style through. Whether border mode should too is a separate decision.
      unstyled={!surface.surface}
      applyPositionStyle
      role="tooltip"
      data-ai-domain="surface"
      {...surface.attrs}
      style={{
        background: surface.background ?? 'var(--ai-color-surface)',
        border: `${surface.dropEdge ? 'var(--ai-edge-width, 1px)' : '1px'} solid var(--ai-color-border)`,
        ...cornerRadius('var(--ai-radius-sm)'),
        padding: '0.5rem 0.625rem',
        boxShadow: 'var(--ai-chart-tooltip-shadow)',
        pointerEvents: 'none',
        minWidth: '8rem',
      }}
    >
      {title && (
        <div style={{ fontWeight: 'var(--ai-font-weight-semibold, 600)', fontSize: '0.8125rem', color: 'var(--ai-color-text)', marginBottom: '0.25rem' }}>
          {title}
        </div>
      )}
      {rows.map((row, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', padding: '0.0625rem 0' }}>
          {row.color && (
            <span aria-hidden="true" style={{ display: 'inline-block', width: '0.75rem', height: '0.125rem', background: row.color, flexShrink: 0 }} />
          )}
          <span style={{ fontSize: '0.75rem', fontWeight: 'var(--ai-font-weight-normal, 400)', color: 'var(--ai-color-text)' }}>{row.label}</span>
          <strong style={{ fontSize: '0.8125rem', color: 'var(--ai-color-text)', marginLeft: 'auto', whiteSpace: 'nowrap' }}>{row.value}</strong>
        </div>
      ))}
    </TooltipWithBounds>
  );
}
