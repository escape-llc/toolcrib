import { last, regular, type Domain } from './fold';
import { type SubthemeName } from './subtheme';

/**
 * The style domain's subtheme as a fold (#1307): `Last<Option<SubthemeName>>` with `None` (`undefined`) the
 * identity, acting on itself. A defined contribution replaces the outer one; no contribution clears it, so
 * "no way to clear an outer subtheme" (law T80) is a theorem of the choice of monoid, not a convention.
 * Pure, no `'use client'`: `StyleDomainProvider` computes its value through `act`.
 */
export const subthemeDomain: Domain<SubthemeName | undefined, SubthemeName | undefined> = /* @__PURE__ */ regular(last<SubthemeName>());
