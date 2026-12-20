import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { stripColorFallbacks } from './testUtils/slicesBatch9c';
import { Spinner } from '../components/Spinner/Spinner';
import { axe } from './testUtils/axe';

describe('Spinner', () => {
  it('renders with a status role and accessible label', async () => {
    render(<Spinner />);
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('defaults to the theme primary colour with no subtheme', () => {
    render(<Spinner />);
    const spinner = screen.getByRole('status');
    expect(stripColorFallbacks(spinner.style.borderTopColor)).toBe('var(--ai-color-primary)');
  });

  it.each(['error', 'success', 'warning', 'info'] as const)(
    'resolves the %s subtheme, matching <Progress>\'s own colouring mechanism',
    subtheme => {
      render(<Spinner subtheme={subtheme} />);
      const spinner = screen.getByRole('status');
      expect(spinner.style.borderTopColor).toBe(`var(--ai-color-${subtheme})`);
    }
  );

  it('sizes the diameter via the size prop', () => {
    render(<Spinner size="lg" />);
    const spinner = screen.getByRole('status');
    expect(spinner.style.width).toBe('2.25rem');
    expect(spinner.style.height).toBe('2.25rem');
  });

  it('uses the shared ai-spin keyframe', () => {
    render(<Spinner />);
    const spinner = screen.getByRole('status');
    expect(spinner.style.animation).toContain('ai-spin');
  });
});
