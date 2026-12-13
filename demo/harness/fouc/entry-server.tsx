// Server half of the #1303 harness: see Harness.tsx.
import { renderToString } from 'react-dom/server';
import { Harness, type HarnessProps } from './Harness';

export const renderHarness = (props: HarnessProps): string => renderToString(<Harness {...props} />);
