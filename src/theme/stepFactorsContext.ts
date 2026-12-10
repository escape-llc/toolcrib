'use client';

import { createContext, useContext } from 'react';
import { STEP_KITS, type StepFactors } from './stepKits';

/**
 * The live step factors a `ThemeProvider` publishes, in a context of their own so a
 * component that only needs the numbers (DataTable's JS px layout) does not import the
 * provider. No provider means the default kit.
 */
export const StepFactorsContext = /* @__PURE__ */ createContext<StepFactors | undefined>(undefined);

/** The live step factors; the default kit when there is no `ThemeProvider`. @barrelExport */
export const useStepFactors = (): StepFactors => useContext(StepFactorsContext) ?? STEP_KITS.default;
