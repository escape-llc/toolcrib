'use client';

import React, { createContext, useContext, useState, type ReactNode } from 'react';
import { useAIEvent } from '../../eventBus/useAIEvent';
import { positionDomain } from '../shared/positionDomain';

/** @barrelExport */
export interface SquaredCornersState {
  topLeft?: boolean;
  topRight?: boolean;
  bottomLeft?: boolean;
  bottomRight?: boolean;
}

export interface LayoutDomainInfo {
  domainId: string;
  slot: 'first' | 'second';
  orientation: 'horizontal' | 'vertical';
}

export const LayoutDomainContext = /* @__PURE__ */ createContext<LayoutDomainInfo | null>(null);

/** The Splitter layout position as a fold (`set` by a panel, `reset` by an overlay, a Card or a Grid). */
export const layoutDomain = /* @__PURE__ */ positionDomain<LayoutDomainInfo>();

export interface LayoutDomainProviderProps {
  domainId: string;
  slot: 'first' | 'second';
  orientation: 'horizontal' | 'vertical';
  children: ReactNode;
}

/**
 * LayoutDomainProvider wraps subpanel children in a layout domain,
 * allowing containers like <Splitter> to coordinate with deep child components via the Event Bus.
 * The domain is a position: it stops at overlay content and inside a `<Card>` (`ResetPositionDomains`).
 */
export const LayoutDomainProvider: React.FC<LayoutDomainProviderProps> = ({
  domainId,
  slot,
  orientation,
  children,
}) => {
  const outer = useContext(LayoutDomainContext);
  return (
    <LayoutDomainContext.Provider value={layoutDomain.act(outer, { kind: 'set', value: { domainId, slot, orientation } })}>
      {children}
    </LayoutDomainContext.Provider>
  );
};

/**
 * useLayoutDomain Hook
 * Subscribes to layout domain context to identify parent container domain and slot positioning.
 */
export function useLayoutDomain(): LayoutDomainInfo | null {
  return useContext(LayoutDomainContext);
}

/**
 * useCornerSquaring Hook
 * Automatically communicates with parent layout containers (e.g. Splitter) via the Event Bus
 * to compute and return squared border-radius CSS overrides when a component is flexing (layout="auto").
 * Returns none in overlay content or inside a `<Card>`, which are not in the panel's position.
 */
export function useCornerSquaring(isAuto: boolean = true): {
  squaredCorners: SquaredCornersState;
  style: React.CSSProperties;
} {
  const domainInfo = useLayoutDomain();
  const [squaredCorners, setSquaredCorners] = useState<SquaredCornersState>(() => {
    if (!domainInfo || !isAuto) return {};
    const { slot, orientation } = domainInfo;
    if (orientation === 'vertical') {
      // Horizontal handle between top (first) and bottom (second)
      return slot === 'first'
        ? { bottomLeft: true, bottomRight: true }
        : { topLeft: true, topRight: true };
    } else {
      // Vertical handle between left (first) and right (second)
      return slot === 'first'
        ? { topRight: true, bottomRight: true }
        : { topLeft: true, bottomLeft: true };
    }
  });

  useAIEvent('layout:corners:squared', (event) => {
    if (domainInfo && isAuto && event.domainId === domainInfo.domainId && event.slot === domainInfo.slot) {
      setSquaredCorners(event.squaredCorners);
    }
  });

  const style: React.CSSProperties = {
    ...(squaredCorners.topLeft ? { borderTopLeftRadius: '0rem' } : {}),
    ...(squaredCorners.topRight ? { borderTopRightRadius: '0rem' } : {}),
    ...(squaredCorners.bottomLeft ? { borderBottomLeftRadius: '0rem' } : {}),
    ...(squaredCorners.bottomRight ? { borderBottomRightRadius: '0rem' } : {}),
  };

  return { squaredCorners, style };
}
