/**
 * #1246 contract point 2: `--ai-radius-full` is emitted by getRadiusVariables (value `999rem`)
 * and Badge reads it bare. Oracle: the revised contract and arbiter ruling.
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { getRadiusVariables } from '../theme/radius';
import { Badge } from '../components/Badge/Badge';
import { readStyle } from './testUtils/ruleReads';

describe('--ai-radius-full', () => {
  it.each(['none', 'xs', 'sm', 'md', 'lg', 'xl'] as const)('getRadiusVariables(%s) emits --ai-radius-full as 999rem', (mode) => {
    expect(getRadiusVariables(mode)['--ai-radius-full']).toBe('999rem');
  });

  it('Badge paints its corner radius as the bare var(--ai-radius-full)', () => {
    render(<Badge>pill</Badge>);
    expect(readStyle(screen.getByText('pill')).borderRadius).toBe('var(--ai-radius-full)');
  });
});
