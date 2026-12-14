'use client';

// What DropdownMenu, ContextMenu and DataTable's column menu share on Base UI
// (#670, #700): the popup's look and the item's look. Base UI's ContextMenu
// re-exports Menu's own Popup/Item/Separator, so one item renderer serves both
// menus. Items carry data-highlighted, so the shared
// `.ai-menu-item[data-highlighted]` rule (interactionStyles.ts) still applies.
import React, { type CSSProperties } from 'react';
import { Menu } from '@base-ui/react/menu';
import { aiBus } from '../../eventBus/eventBus';
import { cornerRadius } from '../../theme/ruleReads';
import { type MenuItemData } from './DropdownMenu';

/** Enter/exit keyframes for every menu popup, keyed on this class. */
export const MENU_POPUP_CLASS = 'ai-menu-popup';

/**
 * The menu panel: surface, border, shadow and column layout. `shadowVar` is the owning slice's shadow variable.
 * `surface` is the panel's `useSurfaceOverlay()` result: in surface mode it paints level 2 and drops its edge.
 */
export function menuPopupStyle(shadowVar: string, surface?: { background: string | undefined; dropEdge: boolean }): CSSProperties {
  return {
    minWidth: '11.25rem',
    padding: 'var(--ai-padding-sm)',
    background: surface?.background ?? 'var(--ai-color-surface, #ffffff)',
    border: `${surface?.dropEdge ? 'var(--ai-edge-width, thin)' : 'thin'} solid var(--ai-color-border, #e5e7eb)`,
    boxShadow: `var(${shadowVar})`,
    display: 'flex',
    flexDirection: 'column',
    gap: '0.125rem',
    // No inline outline: the panel is an .ai-focus-ring, whose shared rules
    // (interactionStyles.ts) set it.
    // Fits the viewport (#736): Base UI's Positioner sets --available-height
    // (space from the trigger, or the pointer, to the viewport edge on this
    // side); a longer menu scrolls instead of running off-screen.
    maxHeight: 'var(--available-height)',
    overflowY: 'auto',
    // Self-contained floating menu — see Modal.tsx's identical reasoning.
    contain: 'content',
  };
}

/** One menu row. `paddingVar` is the owning slice's item-padding variable. */
export function menuItemStyle(disabled: boolean | undefined, paddingVar: string): CSSProperties {
  return {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: `var(${paddingVar}, 0.4375rem 0.75rem)`,
    fontSize: '0.875rem',
    fontWeight: 'var(--ai-font-weight-medium, 500)',
    ...cornerRadius('var(--ai-radius-sm)'),
    color: 'var(--ai-color-text, #111827)',
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.5 : 1,
    outline: 'none',
    transition: 'background var(--ai-duration-fast) var(--ai-easing)',
  };
}

const SEPARATOR_STYLE: CSSProperties = {
  height: '0.0625rem',
  background: 'var(--ai-color-border, #e5e7eb)',
  margin: '0.25rem 0',
};

/**
 * Renders a data-driven `items` list as Base UI menu items and separators.
 * Selecting an item emits `menu:item_selected` for the menu `id`, then runs
 * the item's own `onClick`. Base UI closes the menu after the click.
 */
export const MenuItemList: React.FC<{ id: string; items: MenuItemData[]; paddingVar: string }> = ({ id, items, paddingVar }) => (
  <>
    {items.map((item, idx) =>
      item.isSeparator ? (
        <Menu.Separator key={idx} style={SEPARATOR_STYLE} />
      ) : (
        <Menu.Item
          key={item.value || idx}
          disabled={item.disabled}
          onClick={() => {
            aiBus.emit('menu:item_selected', { id, itemValue: item.value });
            item.onClick?.();
          }}
          className="ai-menu-item"
          style={menuItemStyle(item.disabled, paddingVar)}
        >
          {item.icon && <span>{item.icon}</span>}
          <span>{item.label}</span>
        </Menu.Item>
      )
    )}
  </>
);
