# DD-0005 Theme model

## S. Scope

The shape of theme state and how it reaches the page: the groups a slice is made of, the patches that change them, the folds that carry domains down the tree, and the strata that write the DOM.

In scope: grouped slices, patches and moves, instance overrides, the portal boundary, environment factors and `@property` registration. Out of scope: colour math and sizing numbers (`dd:1`), what each domain means to content and the cascade rules (`dd:4`), surface levels and lines (`dd:6`).

## P. Parts

### Values

A slice's state is a product of groups, built by `file:src/theme/groupedSlice.ts#defineGroupedSlice`. A group is a record or a sum, owns a closed set of CSS variables, and has a `normalize`, a strict zod schema, an `emit` and, for the editor, a control descriptor.

- No variable has two owners within a slice; `file:src/theme/groupedSlice.ts#AllDisjoint` makes an overlap a type error.
- `emit` writes every variable the group owns. `null` means deliberately not written.
- Each variable has a kind (`file:src/theme/cssKinds.ts#VarKind`), so a colour cannot be written to a length variable.
- `normalize` is an idempotent retraction and never throws. The schema accepts `x` exactly when `normalize(x)` is `x`. Zod is passed into the schema builders, so the runtime path does not import it.

| Builder | Construction |
|---|---|
| `file:src/theme/groups/stepGroup.ts#stepGroup` (`blurGroup`, `shadowGroup`), `file:src/theme/groups/scaleGroup.ts#scaleGroup` | a finite chain |
| `file:src/theme/groups/spacingGroup.ts#spacingGroup` with `none` | `1 + C`: a point beside the chain, not its bottom |
| `file:src/theme/groups/edgeGroup.ts#edgeGroup` | `none`, or `solid` with a width |
| `file:src/theme/groups/constGroup.ts#constGroup`, `file:src/theme/groups/constGroup.ts#unitGroup` | the terminal object: one value |
| `file:src/theme/groups/sumGroup.ts#sumGroup` | a coproduct of products; every case owns the same variables |
| `file:src/theme/groups/mapStep.ts#mapStep` | a monotone map of a chain |
| `file:src/theme/groups/choiceGroup.ts#choiceGroup`, `file:src/theme/groups/surfaceRoleGroup.ts#roleFillGroup` | a finite set of options or surface roles |
| `file:src/theme/groups/numberGroup.ts#numberGroup` | a clamped number |
| `file:src/theme/groups/tierGroup.ts#tierGroup` | a section over the viewport |

The palette is computed from the theme parameters as a whole (`dd:1`); no group or override sets part of it.

### Patches and moves

A group's patch is an endomorphism of its value (`file:src/theme/patchAlgebra.ts#patchOps`), composed left first:

- `id` (an absent key);
- a constant, `file:src/theme/patchAlgebra.ts#setTo`;
- on a chain only, a clamped shift, `file:src/theme/patchAlgebra.ts#shift`, closed under composition (`file:src/theme/patchAlgebra.ts#composeShift`);
- on `1 + C`, a shift that fixes the point;
- on a sum, a patch per fiber, so the tag is invariant.

A shift on any other group is refused with an error. A slice patch is one patch per named group.

A theme operation is a list of moves (`set`, `shift`, `reset`, `resetAll`), the free monoid. `run` folds them into a patch, `run(xs ++ ys)` is `run(ys)` after `run(xs)`, and `reset` is a projection. The Theme Editor emits moves. `file:src/theme/densityShift.ts#densityShift` is one `shift` move on every spacing chain of every slice. A relative patch persists as a shift.

### Layers

The default state, then the theme, then the instance. A theme's initial state is a patch on the default; an instance patch is resolved against the theme's state. Emission commutes: emitting after a patch equals the emission overwritten by the sparse emission of the patched groups.

### Instance scope

An override applies to its own instance. `file:src/theme/instanceScope.tsx#useInstanceScopedOverrides` writes the instance's sparse variables, and, for each group that an ancestor of the same slice overrides and this instance does not, the theme's value (`initial` where the theme writes none). `file:src/theme/instanceScope.tsx#InstanceOverrideScope` publishes the groups an instance overrides. The variables are inline, so without this a nested instance inherits them through CSS. Every component that reads `overrides` does so through the hook, and one that places caller content below its variables wraps that content in the scope. Inside an overlay the wrap goes within the portal boundary, around the content of the element that carries the variables.

### Domains

Each domain is a fold along the tree (`file:src/theme/fold.ts#Domain`).

| Domain | Fold |
|---|---|
| Subtheme | right-biased `Option` (`file:src/theme/subthemeDomain.ts#subthemeDomain`) |
| Position | `Option<Option<P>>`; `reset` is a right zero (`file:src/components/shared/positionDomain.ts#positionDomain`) |
| Surface | one fold over subtheme, surface and inset offer (`file:src/theme/surfaceDomain.ts#jointDomain`); a level factors through depth `{0,1,2}`; `file:src/theme/surfaceDomain.ts#Painted` gives both `data-ai-domain` and the background |
| Contrast | the nearest `data-ai-domain` on the DOM path, by CSS inheritance; the names are the closed union `file:src/theme/contrastDomainName.ts#ContrastDomainName` |
| Instance scope | an instance's override is a right zero for its descendants |

### Portal boundary

React context follows the React tree and CSS follows the DOM tree; they differ at a portal. Every overlay wraps its content in `file:src/theme/portalBoundary.tsx#PortalBoundary`. Each domain has a rule, `carry`, `fresh` or `restart`, held in an exhaustive record, `file:src/theme/portalBoundary.tsx#PORTAL_RULES`, so a domain without a rule does not compile.

| Domain | Rule |
|---|---|
| Splitter layout, `UIGroup` | `fresh` |
| Surface | `restart`: level 2 in surface mode, a bordered region in border mode |
| Inset offer, subtheme, instance scope | `fresh` |

An overlay's own `overrides.subtheme` is applied after the rules. The boundary stamps, on an element that renders no box, the witness of the inside state minus the witness of the root state (`file:src/theme/portalBoundary.tsx#boundaryStamp`), and never a surface attribute: only the element that paints carries one. Nested boundaries compose.

### Strata

| Stratum | Channel |
|---|---|
| Theme | the provider's sheets |
| Structure | `data-ai-*` attributes over closed unions, and inline variables, both written at render |
| Interaction | state attributes |
| Measured | element style, never fed back into theme state |

The React-tree fold and the DOM-tree fold agree at every node.

### Environment factors

A themed value is a function of viewport width, reduced motion and forced colours (`file:src/theme/factors.ts#Factor`). A group declares which factors it varies over. `file:src/theme/sections.ts#groupBlocks` writes the default point into the root rule and one `@media` block per point that differs. `file:src/theme/factors.ts` is the only place a factor's media query is spelled. Motion is such a group over reduced motion, so `'auto'` follows the operating system with no JavaScript.

### Emitters

One emitter turns declarations into each output, and no slice writes CSS text.

- `@property` rules: `file:src/theme/propertyRules.ts#propertyRulesCSS`, from each variable's kind and initial value. An initial value with `em`, `rem` or `var()` registers as `*`.
- Editor controls: `file:src/components/ThemeEditor/deriveControls.tsx#deriveControls`, from group descriptors and the labels in `file:src/components/ThemeEditor/sliceSpecs.ts#SLICE_SPECS`.
- Manifest: one `themeSystem.tokens` entry per slice-owned variable. The MCP server omits them from its theme-system response.

## F. Flow

- **Theme change.** A patch acts on a slice's state (`setSliceState`), the state emits, and the provider writes the root sheet. A change of that sheet's text is a swap: the provider sets `data-ai-theme-swap` on `<html>` before paint, which holds off every transition until a double animation frame has passed. With `crossFade` on and motion allowed, the change commits inside one View Transition.
- **Instance override.** `overrides` is a slice patch. It emits only the named groups, inline on the instance.
- **Saved theme.** A slice persists as a patch per group. A flat state fails validation.
- **Registry.** `file:src/theme/slice.ts#globalThemeSliceRegistry` accepts only slices built by `defineGroupedSlice`.

## L. Laws

- `law:T88`, `law:T89`: ownership, totality and normal form.
- `law:T90`, `law:T91`, `law:T92`: the patch algebra, shift and sums.
- `law:T93`, `law:T94`: moves and emission.
- `law:T95`, `law:T96`, `law:T97`: kinds, closed terms and mapped steps.
- `law:T98`, `law:T99`: domain folds and instance scope.
- `law:T100`, `law:T101`: the portal boundary.
- `law:T102`, `law:T103`, `law:T104`: media factors.
- `law:T105`, `law:T106`, `law:T107`, `law:T108`: timing, the swap and sheet rules.
- `law:T109`, `law:T110`: hydration and exit.
- `law:T111`, `law:T112`: inline reads and motion-driven timers.
- `law:T113`, `law:T114`, `law:T115`, `law:T116`, `law:T117`: emitters, imports and the registry.

## K. Kits

- `kit:sparse-slice-variables`: a per-instance override emits only the variables of the groups it names.
- `kit:theme-slice-registry`: a new component theme axis is one grouped slice.
- `kit:subtheme-variables`: subtheme variable names come from one resolver.

## D. Decisions

- **The group is the unit of override** (`issue:1308`). A partial override cannot mix one field of the theme with a default for a coupled field.
- **Patches are endomorphisms** (`issue:1308`). Replacement is the `{id, const}` case, and a relative change stays relative to whatever theme it lands on. Rejected: partial state objects.
- **Flat themes are rejected** (`issue:1308`). There is no migration and no shim.
- **An override applies to the instance only** (`issue:1308`).
- **An overlay starts with no subtheme** (`issue:1308`). Its own `overrides.subtheme` tints it.
- **A theme swap is instant** (`issue:1308`). The cross-fade is optional and falls back to instant without the API or under reduced motion.

## Q. Questions

- The node content of `component:Avatar` (`fallback`), `component:Rating` (`icon`), `component:Tooltip` (`content`), `component:DropdownMenu`, `component:ContextMenu` and `component:CommandPalette` (item labels) and `component:Combobox` (`noResultsMessage`) is below their variables and not wrapped in the scope, so a same-slice instance there inherits the override. Do they wrap it?
