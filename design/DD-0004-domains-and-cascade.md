# DD-0004 Domains and cascade

## S. Scope

A domain is state that a region of an app gives to everything inside it, without a prop on each component. This document says what the domains are, how each one reaches content, where it stops, and how toolkit style rules are written so that the cascade does not override them.

In scope: the style, surface, contrast and position domains. Out of scope: how the colours and levels of a domain are computed (`dd:1`, `dd:6`), their fold model and the portal boundary (`dd:5`), and cascade layers, which the toolkit neither uses nor accounts for in an app (`issue:1252`).

## P. Parts

Domains are of two kinds.

- A **meaning domain** says what content is. An overlay starts its own surface region and contrast domain, and no subtheme.
- A **position domain** says where something sits. It stops where content is not in that position.

| Domain | Kind | Set by | Carried by |
|---|---|---|---|
| Subtheme | meaning | `file:src/theme/StyleDomainContext.tsx#StyleDomainProvider` | React context |
| Surface mode | meaning | `file:src/theme/SurfaceContext.tsx#SurfaceProvider` and every surface container | React context |
| Contrast | meaning | the `data-ai-domain` attribute on the element that paints a background | CSS inheritance |
| Splitter layout | position | `component:Splitter` panels, through `file:src/components/Splitter/LayoutDomainContext.tsx#LayoutDomainProvider` | React context |
| Group membership | position | `component:UIGroup`, through `file:src/components/UIGroup/UIGroupContext.tsx#UIGroupContext` | React context |

## F. Flow

### Nearest wins

The nearest domain of a kind wins. Context gives this by construction, and a contrast rule gives it by declaring its properties on the domain element itself, so inheritance does it without specificity or source order.

- **Subtheme.** A component's own subtheme wins over the domain's. A provider with no subtheme keeps the outer one; there is no way to clear an outer subtheme (`law:T80`).
- **Surface mode.** A `SurfaceProvider` starts a region: it may set the separation and restarts the depth. Containers step the level down the tree (`law:T62`).
- **Splitter layout.** A panel replaces any outer layout domain for what it holds (`law:T77`). `component:Grid` cells start with none.
- **Group membership.** Each child of a group gets its own position.

### Where a domain goes

- **Into an overlay** (anything a component renders through a portal): the separation follows, and overlay content takes its own surface level and contrast domain (`law:T63`). It starts with no subtheme and no position domain (`law:T78`); the overlay's own `overrides.subtheme` tints it.
- **The trigger** of an overlay stays where it is, and keeps both position domains (`law:T78`).
- **Into a `component:Card`:** the Card takes the corners of its own position and passes no position domain to anything inside it (`law:T79`). Which corners apply is the Card's existing rule: group corners always, Splitter corners when its layout or corner setting is `auto`.
- **Through `component:Content`:** it is a layout wrapper, so both position domains pass through.

An open popup and the element it attaches to square the corners where they meet. A closed popup changes no corner of that element, so whatever its position or its own style gave it stays (`law:T81`).

A position domain stops by the position fold's reset. `Card` wraps what it holds in `file:src/components/shared/ResetPositionDomains.tsx#ResetPositionDomains`. An overlay wraps its portal content, not its trigger, in `file:src/theme/portalBoundary.tsx#PortalBoundary`, and a new component that renders through a portal does the same. Neither is part of the public API.

### Cascade

- **A toolkit sheet selector styles its own component's parts and direct children only.** A descendant combinator into consumer content reaches past a nested component and overrides the nearer domain.
- **Theme variables are declared with no specificity** (`:where(:root)`), so an app's own `:root` rule wins wherever it sits (`law:T75`). Such a rule is unlayered: a rule inside `@layer` loses to the toolkit's unlayered one.
- **No rule depends on the order of the toolkit's style elements** (`law:T74`), because React places component sheets by when they are first rendered.

## L. Laws

- `law:T62`, `law:T63`: surface levels and overlay levels.
- `law:T74`, `law:T75`: order independence and the app's override.
- `law:T77`: the nearest layout domain.
- `law:T78`: overlays.
- `law:T79`: Card.
- `law:T80`: style domain nesting.
- `law:T81`: attached popups' corners.

## D. Decisions

- **Position does not follow content** (`issue:1303`). A popup opened from a pane or a button group is not in the pane or the group, so it takes no shape from them. It keeps the region's separation.
- **An overlay starts with no subtheme** (`issue:1308`). See `dd:5`.
- **A Card ends the position domains** (`issue:1303`). Its padding keeps what it holds away from the neighbour that the position squares corners against.
- **`UIGroup` is for controls** (`issue:1303`). A composite component inside a group is not supported.
- **No `@layer`** (`issue:1303`). The cascade is arranged with zero-specificity variables, inheritance and narrow selectors.

## Q. Questions
