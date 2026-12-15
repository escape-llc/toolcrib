'use client';

// The enter/exit sheet of every menu popup that carries MENU_POPUP_CLASS. One
// owner for DropdownMenu and ContextMenu, so the sheet's id is written once. In
// its own module because DataTable imports ./menuParts and does not use it.
import React from 'react';
import { ANCHORED_POP, OverlayAnimationSheet } from '../Overlay/baseui/overlayLayer';
import { MENU_POPUP_CLASS } from './menuParts';

export const MenuAnimationSheet: React.FC = () => (
  <OverlayAnimationSheet styleId="toolcrib-menu-animations-baseui" parts={[{ className: MENU_POPUP_CLASS, ...ANCHORED_POP }]} />
);
