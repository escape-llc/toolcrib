import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { hydrateAndCollect } from './testUtils/hydration';
import { ToolcribProvider } from '../components/ToolcribProvider/ToolcribProvider';
import { Button } from '../components/Form/FormComponents';
import { Modal } from '../components/Overlay/Modal';
import { Popup } from '../components/Overlay/Popup';

// Server-render each overlay to HTML, then hydrate that HTML the way a
// Next.js App Router page does (#670, SSR spike item). Any mismatch between
// the server markup and the client's first render surfaces through
// onRecoverableError or a console.error, so both are collected and must stay
// empty. Covers closed overlays (trigger only in the markup) and overlays
// that are open on first render (portal content mounts client-side).

/**
 * Server-renders `make(true)`, hydrates it with `make(false)`, and returns
 * every hydration complaint React raised plus the document afterwards.
 */
async function serverThenHydrate(make: (server: boolean) => React.ReactElement, inspect?: () => void) {
  // This server render keeps `window` defined, so it stays its own; only hydrate-and-collect is shared.
  const html = renderToString(<ToolcribProvider>{make(true)}</ToolcribProvider>);
  // Portals and Base UI's frame-deferred effects mount after hydration (the harness settles 50 ms).
  return hydrateAndCollect(html, <ToolcribProvider>{make(false)}</ToolcribProvider>, { inspect });
}

const cases: Array<[string, () => React.ReactElement]> = [
  ['Modal, closed', () => (
    <Modal aria-label="SSR modal" trigger={<Button>Open modal</Button>}>
      <Modal.Body>Body</Modal.Body>
    </Modal>
  )],
  ['Modal, open on first render', () => (
    <Modal aria-label="SSR modal" isOpen onOpenChange={() => {}} trigger={<Button>Open modal</Button>}>
      <Modal.Body>Body</Modal.Body>
    </Modal>
  )],
  ['Popup, closed', () => (
    <Popup trigger={<Button>Open popup</Button>}>Popup body</Popup>
  )],
  ['Popup, open on first render', () => (
    <Popup isOpen onOpenChange={() => {}} trigger={<Button>Open popup</Button>}>Popup body</Popup>
  )],
];

describe('overlay SSR hydration', () => {
  it('control: a real server/client mismatch is caught', async () => {
    const complaints = await serverThenHydrate(server => <Button>{server ? 'Server' : 'Client'}</Button>);
    expect(complaints.join('\n')).toMatch(/hydrat/i);
  });

  it.each(cases)('%s hydrates without a mismatch', async (name, make) => {
    let mounted: { text: string; dialog: boolean } | undefined;
    const complaints = await serverThenHydrate(() => make(), () => {
      mounted = { text: document.body.textContent ?? '', dialog: document.querySelector('[role="dialog"]') !== null };
    });
    expect(complaints).toEqual([]);
    if (name.includes('open')) {
      // The portal content really mounted, in the document body.
      expect(mounted!.text).toContain(name.startsWith('Modal') ? 'Body' : 'Popup body');
      if (name.startsWith('Modal')) expect(mounted!.dialog).toBe(true);
    }
  });
});
