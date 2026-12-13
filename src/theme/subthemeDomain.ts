import { last, regular, type Domain } from './fold';
import { type SubthemeName } from './subtheme';

/**
 * The style domain's subtheme as a fold (#1307): `Last<Option<SubthemeName>>` with `None` (`undefined`) the
 * identity, acting on itself. A defined contribution replaces the outer one; no contribution clears it, so
 * "no way to clear an outer subtheme" (law T80) is a theorem of the choice of monoid, not a convention.
 * Pure, no `'use client'`: `StyleDomainProvider` computes its value through `act`.
 */
/** What a subtree under `subtheme` stamps (`data-ai-subtheme`); nothing when there is none. The one writer: `Alert` and the portal boundary both use it. */
export const subthemeAttrs = (subtheme: SubthemeName | undefined): { 'data-ai-subtheme'?: SubthemeName } =>
  subtheme === undefined ? {} : { 'data-ai-subtheme': subtheme };

export const subthemeDomain: Domain<SubthemeName | undefined, SubthemeName | undefined> = /* @__PURE__ */ regular(last<SubthemeName>());
