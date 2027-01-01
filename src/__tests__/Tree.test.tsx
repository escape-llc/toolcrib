import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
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

  // Issue #1160 rulings: one typed char searches from the item AFTER the focused one (wrapping);
  // a query of 2+ chars searches from the focused item INCLUSIVE (wrapping), so refining stays put.
  // Modifier combos (ctrl/meta/alt) are not type-ahead; shift alone is a typed character.
  describe('type-ahead (APG)', () => {
    const fruitItems: TreeItemData[] = [
      { id: 'apple', label: 'Apple' },
      { id: 'apricot', label: 'Apricot' },
      { id: 'banana', label: 'Banana' },
    ];
    const modItems: TreeItemData[] = [...fruitItems, { id: 'fig', label: 'Fig' }, { id: 'rose', label: 'Rose' }];

    const row = (label: string) => screen.getByText(label).closest('[role="treeitem"]') as HTMLElement;
    const current = () => document.querySelector('[role="treeitem"][tabindex="0"]') as HTMLElement;
    /** Send keys one at a time, always to whichever item currently holds roving focus. */
    const type = (keys: string[]) => {
      for (const key of keys) fireEvent.keyDown(current(), { key });
    };
    const focusedLabel = () => current().textContent;

    it('a single character searches from the NEXT item: apple -a-> apricot, apricot -a-> wraps to apple', () => {
      render(<Tree items={fruitItems} />);
      row('Apple').focus();
      fireEvent.keyDown(row('Apple'), { key: 'a' });
      expect(focusedLabel()).toContain('Apricot');
    });

    it('a single character from the last match wraps: apricot -a-> apple', () => {
      render(<Tree items={fruitItems} />);
      row('Apricot').focus();
      fireEvent.keyDown(row('Apricot'), { key: 'a' });
      // Derivation: from apricot the next items are banana (no), then wrap to apple (yes).
      expect(focusedLabel()).toContain('Apple');
    });

    it('refinement stays put: apple -a-> apricot, then "p" (query "ap") keeps focus on apricot', () => {
      render(<Tree items={fruitItems} />);
      row('Apple').focus();
      type(['a']);
      expect(focusedLabel()).toContain('Apricot');
      type(['p']);
      // Derivation: query "ap" searches from the focused item inclusive; apricot matches.
      expect(focusedLabel()).toContain('Apricot');
    });

    it('a, p, r, i ends on apricot (every refinement keeps matching the focused apricot)', () => {
      render(<Tree items={fruitItems} />);
      row('Apple').focus();
      type(['a', 'p', 'r', 'i']);
      // "apr"/"apri" match only apricot; it is focused already, so inclusive search stays.
      expect(focusedLabel()).toContain('Apricot');
    });

    it('a, p, p ends on apple (query "app" from focused apricot: apricot no, banana no, wrap to apple)', () => {
      render(<Tree items={fruitItems} />);
      row('Apple').focus();
      type(['a', 'p', 'p']);
      expect(focusedLabel()).toContain('Apple');
    });

    it.each([
      ['ctrlKey', 'f'],
      ['metaKey', 'f'],
      ['altKey', 'f'],
      ['ctrlKey', 'r'],
      ['metaKey', 'r'],
      ['altKey', 'r'],
    ])('%s + %s is ignored: focus stays and the event is not default-prevented', (mod, key) => {
      render(<Tree items={modItems} />);
      row('Apple').focus();
      // Fig / Rose start with f / r, so a type-ahead reaction would visibly move focus.
      const notPrevented = fireEvent.keyDown(row('Apple'), { key, [mod]: true });
      expect(notPrevented).toBe(true); // fireEvent returns false iff preventDefault was called
      expect(focusedLabel()).toContain('Apple');
    });

    it('a modifier combo does not pollute the buffer: ctrl+p, a, p behaves as a, p', () => {
      render(<Tree items={fruitItems} />);
      row('Apple').focus();
      fireEvent.keyDown(row('Apple'), { key: 'p', ctrlKey: true });
      type(['a']);
      // Single 'a' from apple -> apricot (a polluted buffer "pa" would match nothing and stay on apple).
      expect(focusedLabel()).toContain('Apricot');
      type(['p']);
      // "ap" from apricot inclusive -> stays on apricot.
      expect(focusedLabel()).toContain('Apricot');
    });

    it('shiftKey alone still types: Shift+A moves like a', () => {
      render(<Tree items={fruitItems} />);
      row('Apple').focus();
      fireEvent.keyDown(row('Apple'), { key: 'A', shiftKey: true });
      expect(focusedLabel()).toContain('Apricot');
    });

    it('the buffer resets after 500 ms: a ... (600 ms) ... a is a fresh single-character search', () => {
      render(<Tree items={fruitItems} />);
      row('Apple').focus();
      vi.useFakeTimers();
      try {
        fireEvent.keyDown(row('Apple'), { key: 'a' });
        expect(focusedLabel()).toContain('Apricot');
        act(() => { vi.advanceTimersByTime(600); });
        fireEvent.keyDown(current(), { key: 'a' });
        // Un-reset buffer would be "aa" (no match, stays on apricot); reset gives apricot -a-> apple.
        expect(focusedLabel()).toContain('Apple');
      } finally {
        vi.useRealTimers();
      }
    });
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

describe('Tree disabled parents (#1408, C17: disabled items stay focusable)', () => {
  const lockedItems: TreeItemData[] = [
    {
      id: 'locked',
      label: 'Locked',
      disabled: true,
      children: [{ id: 'inner', label: 'Inner' }],
    },
    { id: 'open', label: 'Open', children: [{ id: 'leaf', label: 'Leaf' }] },
  ];
  const row = (label: string) => screen.getByText(label).closest('[role="treeitem"]') as HTMLElement;
  const chevron = (label: string) => row(label).querySelector('span') as HTMLElement;

  function spyBus() {
    const expanded = vi.fn();
    const collapsed = vi.fn();
    const offs = [aiBus.on('tree:expanded', expanded), aiBus.on('tree:collapsed', collapsed)];
    return { expanded, collapsed, done: () => offs.forEach(off => off()) };
  }

  // Contract 1 (fails on current code: ArrowRight expands the disabled parent)
  it('C17: ArrowRight on a collapsed disabled parent does not expand it and keeps focus', () => {
    const onExpandedChange = vi.fn();
    const bus = spyBus();
    render(<Tree items={lockedItems} onExpandedChange={onExpandedChange} />);
    const locked = row('Locked');
    locked.focus();
    fireEvent.keyDown(locked, { key: 'ArrowRight' });

    expect(locked).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Inner')).not.toBeInTheDocument();
    expect(locked).toHaveAttribute('tabindex', '0');
    expect(onExpandedChange).not.toHaveBeenCalled();
    expect(bus.expanded).not.toHaveBeenCalled();
    expect(bus.collapsed).not.toHaveBeenCalled();
    bus.done();
  });

  // Contract 2 (pins existing behaviour)
  it('C17: ArrowRight on an expanded disabled parent moves focus to its first child', () => {
    const onExpandedChange = vi.fn();
    render(<Tree items={lockedItems} defaultExpandedIds={['locked']} onExpandedChange={onExpandedChange} />);
    const locked = row('Locked');
    locked.focus();
    fireEvent.keyDown(locked, { key: 'ArrowRight' });

    expect(row('Inner')).toHaveAttribute('tabindex', '0');
    expect(locked).toHaveAttribute('tabindex', '-1');
    expect(locked).toHaveAttribute('aria-expanded', 'true');
    expect(onExpandedChange).not.toHaveBeenCalled();
  });

  // Contract 3 (fails on current code: ArrowLeft collapses the disabled parent)
  it('C17: ArrowLeft on an expanded disabled parent does not collapse it and keeps focus', () => {
    const onExpandedChange = vi.fn();
    const bus = spyBus();
    render(<Tree items={lockedItems} defaultExpandedIds={['locked']} onExpandedChange={onExpandedChange} />);
    const locked = row('Locked');
    locked.focus();
    fireEvent.keyDown(locked, { key: 'ArrowLeft' });

    expect(locked).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Inner')).toBeInTheDocument();
    expect(locked).toHaveAttribute('tabindex', '0');
    expect(onExpandedChange).not.toHaveBeenCalled();
    expect(bus.expanded).not.toHaveBeenCalled();
    expect(bus.collapsed).not.toHaveBeenCalled();
    bus.done();
  });

  // Contract 4 (pins existing behaviour)
  it('C17: ArrowLeft on a child of a disabled parent moves focus to the parent', () => {
    render(<Tree items={lockedItems} defaultExpandedIds={['locked']} />);
    const inner = row('Inner');
    inner.focus();
    fireEvent.keyDown(inner, { key: 'ArrowLeft' });

    expect(row('Locked')).toHaveAttribute('tabindex', '0');
    expect(inner).toHaveAttribute('tabindex', '-1');
    expect(row('Locked')).toHaveAttribute('aria-expanded', 'true');
  });

  // Contract 5 (fails on current code: the chevron toggles with no disabled check)
  it('a chevron click on a disabled parent does not toggle it', () => {
    const onExpandedChange = vi.fn();
    const bus = spyBus();
    render(<Tree items={lockedItems} onExpandedChange={onExpandedChange} />);
    fireEvent.click(chevron('Locked'));

    expect(row('Locked')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Inner')).not.toBeInTheDocument();
    expect(onExpandedChange).not.toHaveBeenCalled();
    expect(bus.expanded).not.toHaveBeenCalled();
    expect(bus.collapsed).not.toHaveBeenCalled();
    bus.done();
  });

  it('a chevron click on an expanded disabled parent does not collapse it', () => {
    const onExpandedChange = vi.fn();
    const bus = spyBus();
    render(<Tree items={lockedItems} defaultExpandedIds={['locked']} onExpandedChange={onExpandedChange} />);
    fireEvent.click(chevron('Locked'));

    expect(row('Locked')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Inner')).toBeInTheDocument();
    expect(onExpandedChange).not.toHaveBeenCalled();
    expect(bus.collapsed).not.toHaveBeenCalled();
    bus.done();
  });

  // Contract 6 (pins existing behaviour: enabled controls beside the disabled parent)
  it('enabled parents still expand and collapse on ArrowRight, ArrowLeft and chevron click', () => {
    const onExpandedChange = vi.fn();
    const bus = spyBus();
    render(<Tree items={lockedItems} onExpandedChange={onExpandedChange} />);
    const open = row('Open');
    open.focus();

    fireEvent.keyDown(open, { key: 'ArrowRight' });
    expect(open).toHaveAttribute('aria-expanded', 'true');
    expect(onExpandedChange).toHaveBeenLastCalledWith(['open']);
    expect(bus.expanded).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(open, { key: 'ArrowLeft' });
    expect(open).toHaveAttribute('aria-expanded', 'false');
    expect(onExpandedChange).toHaveBeenLastCalledWith([]);
    expect(bus.collapsed).toHaveBeenCalledTimes(1);

    fireEvent.click(chevron('Open'));
    expect(open).toHaveAttribute('aria-expanded', 'true');
    expect(onExpandedChange).toHaveBeenLastCalledWith(['open']);

    fireEvent.click(chevron('Open'));
    expect(open).toHaveAttribute('aria-expanded', 'false');
    expect(onExpandedChange).toHaveBeenLastCalledWith([]);
    bus.done();
  });

  // Contract 7 (pins existing behaviour)
  it('controlled expandedIds still expand a disabled parent programmatically', () => {
    const { rerender } = render(<Tree items={lockedItems} expandedIds={[]} />);
    expect(row('Locked')).toHaveAttribute('aria-expanded', 'false');

    rerender(<Tree items={lockedItems} expandedIds={['locked']} />);
    expect(row('Locked')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Inner')).toBeInTheDocument();

    rerender(<Tree items={lockedItems} expandedIds={[]} />);
    expect(row('Locked')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Inner')).not.toBeInTheDocument();
  });

  // Contract 8: Enter/Space never select or toggle a disabled item (probe: delete the `if (node.item.disabled) break;` guard)
  it.each(['Enter', ' '])('C17: %j on a collapsed disabled parent does not select or expand it', key => {
    const onSelectChange = vi.fn();
    const onExpandedChange = vi.fn();
    const bus = spyBus();
    render(<Tree items={lockedItems} onSelectChange={onSelectChange} onExpandedChange={onExpandedChange} />);
    const locked = row('Locked');
    locked.focus();
    fireEvent.keyDown(locked, { key });

    expect(onSelectChange).not.toHaveBeenCalled();
    expect(locked).not.toHaveAttribute('aria-selected', 'true');
    expect(locked).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Inner')).not.toBeInTheDocument();
    expect(onExpandedChange).not.toHaveBeenCalled();
    expect(bus.expanded).not.toHaveBeenCalled();
    bus.done();
  });

  // Control for Contract 8: the same keys on an enabled parent do select and toggle it
  it.each(['Enter', ' '])('control: %j on an enabled parent selects and expands it', key => {
    const onSelectChange = vi.fn();
    const onExpandedChange = vi.fn();
    const bus = spyBus();
    render(<Tree items={lockedItems} onSelectChange={onSelectChange} onExpandedChange={onExpandedChange} />);
    const open = row('Open');
    open.focus();
    fireEvent.keyDown(open, { key });

    expect(onSelectChange).toHaveBeenCalledWith('open');
    expect(open).toHaveAttribute('aria-selected', 'true');
    expect(open).toHaveAttribute('aria-expanded', 'true');
    expect(onExpandedChange).toHaveBeenLastCalledWith(['open']);
    expect(bus.expanded).toHaveBeenCalledTimes(1);
    bus.done();
  });
});