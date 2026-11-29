import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Tree, type TreeItemData } from '../components/Tree/Tree';
import { LocaleProvider } from '../components/Locale/LocaleContext';
import { aiBus } from '../eventBus/eventBus';
import { axe } from './testUtils/axe';

const items: TreeItemData[] = [
  {
    id: 'fruits',
    label: 'Fruits',
    children: [
      { id: 'apple', label: 'Apple' },
      { id: 'banana', label: 'Banana' },
    ],
  },
  { id: 'vegetables', label: 'Vegetables', children: [{ id: 'carrot', label: 'Carrot' }] },
];

describe('Tree', () => {
  it('renders root-level items and keeps children collapsed by default', async () => {
    render(<Tree items={items} />);
    expect(screen.getByText('Fruits')).toBeInTheDocument();
    expect(screen.getByText('Vegetables')).toBeInTheDocument();
    expect(screen.queryByText('Apple')).not.toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('expands on click of the disclosure triangle, revealing children', async () => {
    render(<Tree items={items} />);
    const fruitsRow = screen.getByText('Fruits').closest('[role="treeitem"]') as HTMLElement;
    expect(fruitsRow).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(fruitsRow.querySelector('span')!); // the disclosure triangle
    expect(screen.getByText('Apple')).toBeInTheDocument();
    expect(fruitsRow).toHaveAttribute('aria-expanded', 'true');
    // Expanded-state scan: nested treeitems now present in the DOM,
    // genuinely different structure from the collapsed state scanned above.
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('sets aria-level/aria-setsize/aria-posinset correctly, including on nested items', () => {
    render(<Tree items={items} defaultExpandedIds={['fruits']} />);
    const fruits = screen.getByText('Fruits').closest('[role="treeitem"]') as HTMLElement;
    const apple = screen.getByText('Apple').closest('[role="treeitem"]') as HTMLElement;

    expect(fruits).toHaveAttribute('aria-level', '1');
    expect(fruits).toHaveAttribute('aria-setsize', '2'); // 2 root items
    expect(fruits).toHaveAttribute('aria-posinset', '1');

    expect(apple).toHaveAttribute('aria-level', '2');
    expect(apple).toHaveAttribute('aria-setsize', '2'); // 2 children of Fruits
    expect(apple).toHaveAttribute('aria-posinset', '1');
  });

  it('ArrowRight expands a collapsed node with children; ArrowRight again moves focus into the first child', () => {
    render(<Tree items={items} />);
    const fruits = screen.getByText('Fruits').closest('[role="treeitem"]') as HTMLElement;
    fruits.focus();

    fireEvent.keyDown(fruits, { key: 'ArrowRight' });
    expect(fruits).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Apple')).toBeInTheDocument();

    fireEvent.keyDown(fruits, { key: 'ArrowRight' });
    const apple = screen.getByText('Apple').closest('[role="treeitem"]') as HTMLElement;
    expect(apple).toHaveAttribute('tabIndex', '0');
    expect(fruits).toHaveAttribute('tabIndex', '-1');
  });

  it('ArrowLeft collapses an expanded node; ArrowLeft again on a child moves focus to its parent', () => {
    render(<Tree items={items} defaultExpandedIds={['fruits']} />);
    const apple = screen.getByText('Apple').closest('[role="treeitem"]') as HTMLElement;
    apple.focus();

    fireEvent.keyDown(apple, { key: 'ArrowLeft' });
    const fruits = screen.getByText('Fruits').closest('[role="treeitem"]') as HTMLElement;
    expect(fruits).toHaveAttribute('tabIndex', '0');

    fireEvent.keyDown(fruits, { key: 'ArrowLeft' });
    expect(fruits).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Apple')).not.toBeInTheDocument();
  });

  it('ArrowDown/ArrowUp move roving focus between visible items', () => {
    render(<Tree items={items} />);
    const fruits = screen.getByText('Fruits').closest('[role="treeitem"]') as HTMLElement;
    const vegetables = screen.getByText('Vegetables').closest('[role="treeitem"]') as HTMLElement;
    fruits.focus();

    fireEvent.keyDown(fruits, { key: 'ArrowDown' });
    expect(vegetables).toHaveAttribute('tabIndex', '0');
    expect(fruits).toHaveAttribute('tabIndex', '-1');

    fireEvent.keyDown(vegetables, { key: 'ArrowUp' });
    expect(fruits).toHaveAttribute('tabIndex', '0');
  });

  it('Home/End jump to the first/last visible item', () => {
    render(<Tree items={items} defaultExpandedIds={['fruits', 'vegetables']} />);
    const fruits = screen.getByText('Fruits').closest('[role="treeitem"]') as HTMLElement;
    const carrot = screen.getByText('Carrot').closest('[role="treeitem"]') as HTMLElement;
    fruits.focus();

    fireEvent.keyDown(fruits, { key: 'End' });
    expect(carrot).toHaveAttribute('tabIndex', '0');

    fireEvent.keyDown(carrot, { key: 'Home' });
    expect(fruits).toHaveAttribute('tabIndex', '0');
  });

  it('type-ahead jumps focus to the next item whose label starts with the typed character', () => {
    render(<Tree items={items} defaultExpandedIds={['fruits', 'vegetables']} />);
    const fruits = screen.getByText('Fruits').closest('[role="treeitem"]') as HTMLElement;
    fruits.focus();

    fireEvent.keyDown(fruits, { key: 'c' }); // Carrot is the only visible item starting with "c"
    const carrot = screen.getByText('Carrot').closest('[role="treeitem"]') as HTMLElement;
    expect(carrot).toHaveAttribute('tabIndex', '0');
  });

  it('Enter/Space selects a leaf item and sets aria-selected', () => {
    const onSelectChange = vi.fn();
    render(<Tree items={items} defaultExpandedIds={['fruits']} onSelectChange={onSelectChange} />);
    const apple = screen.getByText('Apple').closest('[role="treeitem"]') as HTMLElement;
    apple.focus();

    fireEvent.keyDown(apple, { key: 'Enter' });
    expect(apple).toHaveAttribute('aria-selected', 'true');
    expect(onSelectChange).toHaveBeenCalledWith('apple');
  });

  it('supports a controlled selectedId, calling onSelectChange instead of managing its own state', () => {
    const onSelectChange = vi.fn();
    const { rerender } = render(
      <Tree items={items} defaultExpandedIds={['fruits']} selectedId="apple" onSelectChange={onSelectChange} />
    );
    const banana = screen.getByText('Banana').closest('[role="treeitem"]') as HTMLElement;
    fireEvent.click(banana);

    expect(onSelectChange).toHaveBeenCalledWith('banana');
    // Still showing apple as selected -- the parent hasn't re-rendered with the new selection yet.
    expect(screen.getByText('Apple').closest('[role="treeitem"]')).toHaveAttribute('aria-selected', 'true');

    rerender(<Tree items={items} defaultExpandedIds={['fruits']} selectedId="banana" onSelectChange={onSelectChange} />);
    expect(banana).toHaveAttribute('aria-selected', 'true');
  });

  it('emits tree:expanded and tree:collapsed', () => {
    const expandedFn = vi.fn();
    const collapsedFn = vi.fn();
    const unsubExpanded = aiBus.on('tree:expanded', expandedFn);
    const unsubCollapsed = aiBus.on('tree:collapsed', collapsedFn);

    render(<Tree id="my-tree" items={items} />);
    const fruits = screen.getByText('Fruits').closest('[role="treeitem"]') as HTMLElement;
    fireEvent.click(fruits.querySelector('span')!);
    expect(expandedFn).toHaveBeenLastCalledWith({ id: 'my-tree', itemId: 'fruits' });

    fireEvent.click(fruits.querySelector('span')!);
    expect(collapsedFn).toHaveBeenLastCalledWith({ id: 'my-tree', itemId: 'fruits' });

    unsubExpanded();
    unsubCollapsed();
  });

  it('does not expand/select a disabled node', () => {
    const onSelectChange = vi.fn();
    const disabledItems: TreeItemData[] = [{ id: 'locked', label: 'Locked', disabled: true }];
    render(<Tree items={disabledItems} onSelectChange={onSelectChange} />);
    const locked = screen.getByText('Locked').closest('[role="treeitem"]') as HTMLElement;

    fireEvent.click(locked);
    expect(onSelectChange).not.toHaveBeenCalled();
    expect(locked).toHaveAttribute('aria-disabled', 'true');
  });

  // Tree has no aria-label prop of its own and doesn't spread ...rest onto
  // its root div — a LocaleProvider override is the only way to change
  // this label at all, unlike every other affected component which at
  // least has some (if incomplete) existing override surface.
  it('renders an overridden root aria-label from a LocaleProvider', () => {
    render(
      <LocaleProvider strings={{ tree: { treeLabel: 'Boom' } }}>
        <Tree items={items} />
      </LocaleProvider>
    );

    expect(screen.getByRole('tree', { name: 'Boom' })).toBeInTheDocument();
  });

  it('names each tree per instance via aria-label or aria-labelledby, falling back to the Locale string (#1039)', () => {
    render(
      <>
        <span id="tree-heading">Project files</span>
        <Tree items={items} aria-label="Fruit tree" />
        <Tree items={items} aria-labelledby="tree-heading" />
        <Tree items={items} />
      </>
    );
    expect(screen.getByRole('tree', { name: 'Fruit tree' })).toBeInTheDocument();
    expect(screen.getByRole('tree', { name: 'Project files' })).toBeInTheDocument();
    expect(screen.getByRole('tree', { name: 'Tree' })).toBeInTheDocument();
  });

  it('keeps exactly one Tab stop when the focused row is hidden by collapsing its parent (#830)', () => {
    render(<Tree items={items} defaultExpandedIds={['fruits']} />);
    fireEvent.click(screen.getByText('Apple')); // focus + select a child row
    expect(screen.getByText('Apple').closest('[role="treeitem"]')).toHaveAttribute('tabindex', '0');

    // Collapse the parent via its chevron (this does not touch focusedId).
    const fruitsRow = screen.getByText('Fruits').closest('[role="treeitem"]') as HTMLElement;
    fireEvent.click(fruitsRow.querySelector('span')!);
    expect(screen.queryByText('Apple')).not.toBeInTheDocument();

    const stops = screen.getAllByRole('treeitem').filter(el => el.getAttribute('tabindex') === '0');
    expect(stops).toHaveLength(1);
  });

  it('hides the disclosure chevron glyph from the accessibility tree', () => {
    render(<Tree items={items} />);
    const fruitsRow = screen.getByText('Fruits').closest('[role="treeitem"]') as HTMLElement;
    expect(fruitsRow.querySelector('span')).toHaveAttribute('aria-hidden', 'true');
  });
});
