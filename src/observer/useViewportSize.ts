'use client';

import { useSyncExternalStore } from 'react';
import { aiBus } from '../eventBus/eventBus';
import { getObserverManager } from './observerManager';

/** @barrelExport */
export interface ViewportSize {
  width: number;
  height: number;
}

const SERVER_SIZE: ViewportSize = { width: 0, height: 0 };
// useSyncExternalStore needs the same object back while the size hasn't changed.
let lastSize: ViewportSize = SERVER_SIZE;

function getSnapshot(): ViewportSize {
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (width !== lastSize.width || height !== lastSize.height) lastSize = { width, height };
  return lastSize;
}

function getServerSnapshot(): ViewportSize {
  return SERVER_SIZE;
}

function subscribe(onChange: () => void): () => void {
  // Starts the shared manager, which owns the one window `resize` listener
  // (debounced 100 ms) behind `viewport:resized`. Called here, not at import.
  getObserverManager();
  // The event only says the size changed; the snapshot reads it from the window.
  return aiBus.on('viewport:resized', onChange);
}

/**
 * The window's inner size in px, `{ width, height }`, updated when the window
 * resizes (through the shared manager's debounced `viewport:resized`). Reach
 * for CSS first (a media or container query): this is for the case where JS
 * needs the number.
 *
 * `0, 0` on the server and for a hydrating client's first render, so the
 * markup matches; a client-only render has the live size at once.
 * @barrelExport
 */
export function useViewportSize(): ViewportSize {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
