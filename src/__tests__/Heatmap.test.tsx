import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Heatmap } from '../components/Chart/Heatmap';
import { axe } from './testUtils/axe';

const columns = ['Mon', 'Tue', 'Wed'];
const rows = ['AM', 'PM'];
const values = [
  [1, 5, 9],
  [3, 7, 2],
];

describe('Heatmap', () => {
  it('renders one cell per row-column pair', async () => {
    const { container } = render(<Heatmap columns={columns} rows={rows} values={values} />);
    expect(container.querySelectorAll('[aria-roledescription="cell"]')).toHaveLength(6);
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('colors cells from the theme-tracking sequential ramp, not the fixed categorical palette', () => {
    const { container } = render(<Heatmap columns={columns} rows={rows} values={values} />);
    const cells = container.querySelectorAll('[aria-roledescription="cell"]');
    cells.forEach(cell => {
      expect(cell.getAttribute('fill')).toContain('color-mix');
      expect(cell.getAttribute('fill')).toContain('var(--ai-color-primary)');
    });
  });

  it('gives the highest-value cell more of the primary color mixed in than the lowest', () => {
    const { container } = render(<Heatmap columns={columns} rows={rows} values={values} />);
    const cells = Array.from(container.querySelectorAll('[aria-roledescription="cell"]'));
    const pctOf = (el: Element) => Number(el.getAttribute('fill')?.match(/primary\)\s*(\d+(?:\.\d+)?)%/)?.[1]);

    const lowCell = cells.find(c => c.getAttribute('aria-label')?.includes(': 1'))!;
    const highCell = cells.find(c => c.getAttribute('aria-label')?.includes(': 9'))!;
    expect(pctOf(highCell)).toBeGreaterThan(pctOf(lowCell));
  });

  it('shows row, column, and formatted value in the tooltip on hover', () => {
    const { container } = render(
      <Heatmap columns={columns} rows={rows} values={values} formatValue={v => `${v}h`} />
    );
    const cell = container.querySelector('[aria-label="AM, Mon: 1h"]')!;

    fireEvent.pointerMove(cell);
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toHaveTextContent('AM, Mon');
    expect(tooltip).toHaveTextContent('1h');

    fireEvent.pointerLeave(cell);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('is keyboard-focusable per cell, with the same tooltip on focus', () => {
    const { container } = render(<Heatmap columns={columns} rows={rows} values={values} />);
    const cell = container.querySelector('[aria-label="PM, Wed: 2"]')!;

    fireEvent.focus(cell);
    expect(screen.getByRole('tooltip')).toHaveTextContent('PM, Wed');
    fireEvent.blur(cell);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('is one Tab stop, navigated two-dimensionally with arrows, Home and End', () => {
    const { container } = render(<Heatmap columns={columns} rows={rows} values={values} />);
    const cells = Array.from(container.querySelectorAll('[aria-roledescription="cell"]'));
    const at = (label: string) => container.querySelector(`[aria-label="${label}"]`)!;
    expect(cells.filter(c => c.getAttribute('tabindex') === '0')).toEqual([at('AM, Mon: 1')]);

    fireEvent.keyDown(at('AM, Mon: 1'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(at('AM, Tue: 5'));
    expect(screen.getByRole('tooltip')).toHaveTextContent('AM, Tue');
    fireEvent.keyDown(at('AM, Tue: 5'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(at('PM, Tue: 7'));
    fireEvent.keyDown(at('PM, Tue: 7'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(at('PM, Tue: 7'));
    fireEvent.keyDown(at('PM, Tue: 7'), { key: 'ArrowUp' });
    expect(document.activeElement).toBe(at('AM, Tue: 5'));

    // Right stops at the row's end instead of wrapping to the next row.
    fireEvent.keyDown(at('AM, Tue: 5'), { key: 'ArrowRight' });
    fireEvent.keyDown(at('AM, Wed: 9'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(at('AM, Wed: 9'));
    expect(cells.filter(c => c.getAttribute('tabindex') === '0')).toEqual([at('AM, Wed: 9')]);

    fireEvent.keyDown(at('AM, Wed: 9'), { key: 'End' });
    expect(document.activeElement).toBe(at('PM, Wed: 2'));
    fireEvent.keyDown(at('PM, Wed: 2'), { key: 'Home' });
    expect(document.activeElement).toBe(at('AM, Mon: 1'));
  });

  it('renders a ScaleLegend covering the data\'s own min/max, formatted the same way as the tooltip', () => {
    render(<Heatmap columns={columns} rows={rows} values={values} formatValue={v => `${v}h`} />);
    expect(screen.getByRole('img', { name: 'Scale from 1h to 9h' })).toBeInTheDocument();
  });

  it('renders an empty state instead of a broken chart when there is no data', () => {
    const { container } = render(<Heatmap columns={[]} rows={[]} values={[]} />);
    expect(container.querySelector('svg')).not.toBeInTheDocument();
    expect(screen.getByText('No data to display')).toBeInTheDocument();
  });
});
