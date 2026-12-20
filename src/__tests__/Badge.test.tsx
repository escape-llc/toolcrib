import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { stripColorFallbacks } from './testUtils/slicesBatch9c';
import { Badge } from '../components/Badge/Badge';
import { axe } from './testUtils/axe';

describe('Badge', () => {
  it('renders its children', async () => {
    render(<Badge>New</Badge>);
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('renders a neutral appearance with no subtheme', () => {
    render(<Badge>Neutral</Badge>);
    const badge = screen.getByText('Neutral');
    expect(stripColorFallbacks(badge.style.background)).toBe('var(--ai-color-surface-container)');
  });

  it.each(['error', 'success', 'warning', 'info'] as const)(
    'resolves the %s subtheme via the shared resolveSubtheme() variable family, matching Toast/DataTable row treatment',
    subtheme => {
      render(<Badge subtheme={subtheme}>{subtheme}</Badge>);
      const badge = screen.getByText(subtheme);
      expect(badge.style.background).toBe(`var(--ai-color-${subtheme}-bg)`);
      expect(badge.style.color).toBe(`var(--ai-color-${subtheme}-text)`);
    }
  );

  it('renders an icon before the label', () => {
    render(<Badge icon={<span data-testid="badge-icon">★</span>}>Starred</Badge>);
    expect(screen.getByTestId('badge-icon')).toBeInTheDocument();
    expect(screen.getByText('Starred')).toBeInTheDocument();
  });

  it('wraps the icon in a lineHeight:1 span, so a tall-glyph icon (e.g. a checkmark falling back to a different font) can\'t stretch the badge taller than an icon-less sibling (regression: "Verified" badge visibly taller than its size="md" siblings despite using size="sm")', () => {
    render(<Badge icon="✓">Verified</Badge>);
    const icon = screen.getByText('✓');
    expect(icon.tagName).toBe('SPAN');
    expect(icon.style.lineHeight).toBe('1');
  });

  it.each(['primary', 'secondary'] as const)('resolves the %s identity-color variant via the shared resolveColorVariant(), for a branded (non-status) badge', variant => {
    render(<Badge variant={variant}>{variant}</Badge>);
    const badge = screen.getByText(variant);
    expect(badge.style.color).toBe(`var(--ai-color-${variant}-readable)`);
  });

  it('subtheme wins over variant when both are set', () => {
    render(<Badge subtheme="success" variant="secondary">Both</Badge>);
    const badge = screen.getByText('Both');
    expect(badge.style.background).toBe('var(--ai-color-success-bg)');
  });

  it('appearance="solid" fills the badge instead of the default soft tint', () => {
    render(<Badge subtheme="error" appearance="solid">Failed</Badge>);
    const badge = screen.getByText('Failed');
    expect(badge.style.background).toBe('var(--ai-color-error)');
    expect(badge.style.color).toBe('var(--ai-color-on-error)');
  });

  it('appearance="outline" renders a hollow badge — transparent background, colored border, readable-on-surface text', () => {
    render(<Badge subtheme="info" appearance="outline">Draft</Badge>);
    const badge = screen.getByText('Draft');
    expect(badge.style.backgroundColor).toBe('transparent');
    expect(badge.style.border).toContain('var(--ai-color-info)');
    expect(badge.style.color).toBe('var(--ai-color-info-text)');
  });
});
