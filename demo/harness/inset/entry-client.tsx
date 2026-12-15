// Client half of the #1308 step 6 inset harness: see Harness.tsx. The server writes the scenario and nonce onto #root.
import { hydrateRoot } from 'react-dom/client';
import { Harness, type HarnessProps } from './Harness';

const container = document.getElementById('root')!;
hydrateRoot(container, <Harness scenario={(container.dataset.scenario ?? 'card3') as HarnessProps['scenario']} nonce={container.dataset.nonce || undefined} />);
