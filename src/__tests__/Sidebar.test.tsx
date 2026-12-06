import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Sidebar, type SidebarItemData } from '../components/Sidebar/Sidebar';
import { LocaleProvider } from '../components/Locale/LocaleContext';
import { axe } from './testUtils/axe';

const items: SidebarItemData[] = [
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'settings', label: 'Settings', icon: '⚙️' },
  { id: 'locked', label: 'Locked', disabled: true },
];

describe('Sidebar', () => {
  it('renders every item label and icon', async () => {
    render(<Sidebar items={items} />);
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('🏠')).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('marks the active item with aria-current="page"', () => {
    render(<Sidebar items={items} activeId="settings" />);
    expect(screen.getByText('Settings').closest('a')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Home').closest('a')).not.toHaveAttribute('aria-current');
  });

  it('calls onItemClick with the clicked item id, and not for a disabled item', () => {
    const onItemClick = vi.fn();
    render(<Sidebar items={items} onItemClick={onItemClick} />);

    fireEvent.click(screen.getByText('Home'));
    expect(onItemClick).toHaveBeenCalledWith('home');

    fireEvent.click(screen.getByText('Locked'));
    expect(onItemClick).not.toHaveBeenCalledWith('locked');
  });

  it('manages its own collapsed state internally by default, toggled via its own button', () => {
    render(<Sidebar items={items} />);
    expect(screen.getByText('Home')).toBeInTheDocument(); // label visible, not collapsed

    fireEvent.click(screen.getByLabelText('Collapse sidebar'));
    // #1161: label stays in the DOM (visually hidden) so the link keeps its name.
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(screen.getByText('🏠')).toBeInTheDocument(); // icon still shown

    fireEvent.click(screen.getByLabelText('Expand sidebar'));
    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('supports a controlled collapsed state, calling onCollapsedChange instead of managing its own', () => {
    const onCollapsedChange = vi.fn();
    const { rerender } = render(<Sidebar items={items} collapsed={false} onCollapsedChange={onCollapsedChange} />);

    fireEvent.click(screen.getByLabelText('Collapse sidebar'));
    expect(onCollapsedChange).toHaveBeenCalledWith(true);
    // Still expanded -- the parent hasn't re-rendered with the new value yet.
    expect(screen.getByText('Home')).toBeInTheDocument();

    rerender(<Sidebar items={items} collapsed={true} onCollapsedChange={onCollapsedChange} />);
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
  });

  it('applies aria-label/aria-labelledby to the nav landmark', () => {
    const { container, rerender } = render(<Sidebar items={items} aria-label="Primary navigation" />);
    expect(container.querySelector('nav')).toHaveAttribute('aria-label', 'Primary navigation');

    rerender(<Sidebar items={items} aria-labelledby="sidebar-heading" />);
    expect(container.querySelector('nav')).toHaveAttribute('aria-labelledby', 'sidebar-heading');
  });

  it('narrows its own root width when collapsed, instead of staying at 100% with only the items re-centering', () => {
    const { container, rerender } = render(<Sidebar items={items} collapsed={false} />);
    const root = container.querySelector('nav') as HTMLElement;
    expect(root.style.width).toBe('100%');

    rerender(<Sidebar items={items} collapsed={true} />);
    expect(root.style.width).not.toBe('100%');
    expect(root.style.width).toMatch(/rem$/);
  });
});

// #1161: a collapsed item used to unmount its label, leaving an icon-only
// link with no accessible name (WCAG 4.1.2 / accname: a link's name comes
// from its content). The label now stays in the DOM, visually hidden.
describe('Sidebar collapsed accessible names (#1161)', () => {
  const nodeItems: SidebarItemData[] = [
    { id: 'inbox', label: (<span>Inbox <b>(3)</b></span>), icon: <svg aria-hidden="true" width="16" height="16" /> },
    { id: 'plain', label: 'Reports', icon: <svg aria-hidden="true" width="16" height="16" /> },
  ];

  it.each([
    ['controlled', { collapsed: true }],
    ['default', { defaultCollapsed: true }],
  ])('collapsed (%s): a ReactNode label is the link name, with no title', (_n, props) => {
    render(<Sidebar items={nodeItems} {...props} />);
    const link = screen.getByRole('link', { name: /Inbox/ });
    expect(link).not.toHaveAttribute('title');
  });

  it('collapsed: a string label is the link name and still carries title', () => {
    render(<Sidebar items={nodeItems} collapsed />);
    const link = screen.getByRole('link', { name: 'Reports' });
    expect(link).toHaveAttribute('title', 'Reports');
  });

  it('expanded: name is the label, label text appears exactly once', () => {
    render(<Sidebar items={nodeItems} collapsed={false} />);
    expect(screen.getByRole('link', { name: /Inbox/ })).toBeInTheDocument();
    expect(screen.getAllByText('Reports')).toHaveLength(1);
    expect(screen.getAllByText('(3)')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Reports' })).toBeInTheDocument();
  });

  it('toggling collapsed keeps every link named', () => {
    const { rerender } = render(<Sidebar items={nodeItems} collapsed={false} />);
    const names = () => screen.getAllByRole('link').map(l => l.textContent?.trim());
    expect(screen.getByRole('link', { name: /Inbox/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reports' })).toBeInTheDocument();
    rerender(<Sidebar items={nodeItems} collapsed />);
    expect(screen.getByRole('link', { name: /Inbox/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reports' })).toBeInTheDocument();
    rerender(<Sidebar items={nodeItems} collapsed={false} />);
    expect(screen.getByRole('link', { name: /Inbox/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reports' })).toBeInTheDocument();
    expect(names().every(Boolean)).toBe(true);
  });

  it('toggling via the built-in button keeps links named', () => {
    render(<Sidebar items={nodeItems} />);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(screen.getByRole('link', { name: /Inbox/ })).toBeInTheDocument();
  });
});

describe('Sidebar toggle button text comes from the locale layer (#1161)', () => {
  const strings = { sidebar: { expand: 'Ausklappen', collapse: 'Einklappen' } };

  it('custom strings name the toggle in both states', () => {
    const { rerender } = render(
      <LocaleProvider strings={strings}><Sidebar items={items} collapsed={false} /></LocaleProvider>
    );
    expect(screen.getByRole('button', { name: 'Einklappen' })).toBeInTheDocument();
    rerender(<LocaleProvider strings={strings}><Sidebar items={items} collapsed /></LocaleProvider>);
    expect(screen.getByRole('button', { name: 'Ausklappen' })).toBeInTheDocument();
  });

  it('defaults stay English without a provider', () => {
    const { rerender } = render(<Sidebar items={items} collapsed={false} />);
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument();
    rerender(<Sidebar items={items} collapsed />);
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
  });
});
