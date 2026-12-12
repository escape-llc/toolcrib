// Client half of the #1303 harness: see Harness.tsx. The server writes the
// scenario and nonce onto #root; `data-mode="client"` renders without server
// markup (one <style> element per hoisted sheet, for the order-independence law).
import { createRoot, hydrateRoot } from 'react-dom/client';
import { Harness, type HarnessProps } from './Harness';

const container = document.getElementById('root')!;
const props: HarnessProps = {
  scenario: (container.dataset.scenario ?? 'all') as HarnessProps['scenario'],
  nonce: container.dataset.nonce || undefined,
};

if (container.dataset.mode === 'client') {
  createRoot(container).render(<Harness {...props} />);
} else {
  // Hydration reuses the server's nodes, so an expando set now still names
  // "the same server element" after it. Not an attribute: no mismatch.
  container.querySelectorAll('*').forEach((el, i) => {
    (el as Element & { __foucIndex?: number }).__foucIndex = i;
  });
  hydrateRoot(container, <Harness {...props} />);
}
