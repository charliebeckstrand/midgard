# Primitives

> **Quick-glance index of `ui/primitives/*`.**
> Primitives are the building blocks that components share.
> A primitive with an `index.ts` is the entry point `ui/primitives/<name>`.
> An internal one has none, and its exports are `@internal`.
> The TSDoc of each primitive records its behavior.

```ts
import { Polymorphic } from 'ui/primitives/polymorphic'
import { TouchTarget } from 'ui/primitives/touch'
```

## Floating, overlay & portal surfaces

| Primitive | Summary | Key exports |
|---|---|---|
| `floating` | Internal, with no entry point. The positioning shell (`FloatingSurface`) and the hooks of a panel beside its reference: position, dismissal, focus return, and the reference ref. Start at `useFloatingPanel`. | `FloatingSurface`, `useFloatingPosition`, `useFloatingPanel`, `useFloatingFocusReturnReason`, `useFloatingFocusReturn`, `useFloatingUi`, `useFloatingDisclosure`, `useFloatingDismissal`, `useFloatingReference`, `useFloatingDeferredReference`, `FloatingPositionOptions`, `FloatingPositionResult`, `FloatingPanelOptions`, `FloatingUiOptions`, `FloatingUiResult`, `FloatingDisclosureOptions`, `FloatingDisclosureResult`, `FloatingHeightSnap`, `FloatingPlacement`, `FloatingSides`, `FloatingCloseReason`, `FloatingRole`, `FloatingSurfaceFocus` (`@internal`) |
| `overlay` | Internal, with no entry point. The backdrop-and-panel shell of Dialog, Sheet, and Drawer: focus trap, scroll lock, dismissal, and scrim. Its layer on the layer stack sends the overlay signal, which closes each tooltip. | `Overlay` (`@internal`) |
| `popover` | Internal, with no entry point. The animated listbox-style panel of Select, Combobox, and Menu, with roving keys, type-ahead, and the arrival focus. | `PopoverPanel`, `PopoverPanelProps` (`@internal`) |
| `panel` | Internal, with no entry point. The slots, the open-state root, the trigger, and the close part of Dialog, Sheet, and Drawer. `panel/panel-surface` gives their shared surface, and `panel/panel-handle` the resize grip. | `createPanel`, `PanelRoot`, `usePanelState`, `PanelClose`, `PanelTrigger`, `usePanelA11y`, `PanelSurface`, `PanelHandle` (`@internal`) |
| `offcanvas` | React context exposing a `close()` handle so descendants can dismiss the surrounding slide-in drawer. `useOffcanvasClose` gives the click handler of a link or an item in the drawer. | `OffcanvasContext`, `useOffcanvasClose` |
| `portal` | Internal, with no entry point. `Portal` is the teleport and presence cell of the floating and overlay shells. `PortalHost` keeps the density, the direction, and the breakpoint frame of the opener. | `usePortalContext`, `PortalContext`, `PortalContainerStore`, `Portal`, `PortalHost`, `PortalDragOverlay`, `PortalScopeContext`, `usePortalScope`, `PortalSurfaceContext` (`@internal`); `usePortalContainer` and `PortalContainer` reach apps through `ui/providers/ui` |
| `reveal` | Gates content on a `loading` flag and cross-fades a fallback to the children with no layout shift. The focus stays in the reveal across the swap. | `Reveal` |

## Composition & polymorphism

| Primitive | Summary | Key exports |
|---|---|---|
| `polymorphic` | Renders the registered router link when `href` is present, and the `as` element otherwise. | `Polymorphic`, `PolymorphicStatic`, `PolymorphicProps`, `PolymorphicStaticProps` |
| `landmark` | Internal, with no entry point. A main landmark, a region, or an aside of a page, named by a message of ui. The main and the region step down inside the main landmark of another layout. `useLandmark` tells which landmark holds the caller. | `Landmark`, `LandmarkProps`, `LandmarkContext`, `useLandmark` (`@internal`) |
| `layout` | Internal, with no entry point. The client parts that the static layouts of `ui/layouts` share: the scroll box with its sticky bars, and the offcanvas panel. | `LayoutScroller`, `LayoutScrollerProps`, `LayoutBar`, `LayoutBarsContext`, `useLayoutBars`, `LayoutOffcanvas`, `LayoutOffcanvasDrawer`, `LayoutOffcanvasHold`, `LayoutOffcanvasContext`, `useLayoutOffcanvas` (`@internal`) |
| `link` | The types of the framework link component that an app registers with `UIProvider` (e.g. `next/link`). Outside a provider, the link is the plain `'a'` element. | `LinkComponent`, `LinkProps`; `LinkContext` and `LinkContextValue` are `@internal`, and `useLink` reaches apps through `ui/providers/ui` |
| `option` | Internal, with no entry point. The option row of select-like widgets. `createSelectOption` makes the row and its label, `option-text.tsx` holds the static text parts, and `useOptionSelection` makes the keyed selection store of the host. | `createSelectOption`, `OptionSelectionContext`, `useOptionSelection`, `hasOptionSelection`, `Option`, `OptionLabel`, `OptionText`, `OptionDescription` (`@internal`) |
| `select` | Internal, with no entry point. Trigger chrome for the select family (Listbox, Combobox) over `ControlFrame`, and `selectMessages`, the "3 selected" summary of a picker. | `SelectTrigger`, `SelectTriggerProps`, `selectMessages` (`@internal`) |
| `sortable` | Internal, with no entry point. The drag grip, the one `DndContext` setup (`useSortableContext`), and the drop rule. It also holds the item, list, multi-container, and sensor hooks, and the reorder messages of each sortable surface. | `SortableGrip`, `useSortableContext`, `useSortableList`, `useSortableContainers`, `useSortableItem`, `useSortableSensors`, `SortableContextOptions`, `SortableContextProps`, `SortableItemOptions`, `SortableListOptions`, `SortableContainersOptions`, `SortableSensorsOptions`, `sortableMessages` (`@internal`) |
| `splitter` | Internal, with no entry point. A focusable window splitter (`<hr>`) that owns the keys of a resize handle. Each resize handle renders it, and gives it the gesture and the grip. | `Splitter` (`@internal`) |
| `trigger` | Internal, with no entry point. `TriggerElement` clones a single element child or renders its own element. `triggerDisclosureProps` gives the open-state attributes of a disclosure trigger. `cloneCloseControl` makes the child of a close part close on a click and keep the focus on a press. | `TriggerElement`, `triggerChild`, `triggerDisclosureProps`, `cloneTriggerWithAction`, `cloneCloseControl` (`@internal`) |
| `virtual` | Windowed option list (TanStack virtualizer) for `PopoverPanel` listboxes and the `CommandPalette` list. The internal `useVirtualWindow` and `useVirtualFocusKeep` drive each windowed list. | `VirtualOptions`, `VirtualOptionsProps`, `VirtualOptionMeta` |

## Styling & state context cascades

| Primitive | Summary | Key exports |
|---|---|---|
| `density` | The density context. `Density` opens the context half of a scope, and `useDensityStep` resolves the step. An app opens a scope with `DensityProvider` or the `density` prop of a host. | `useDensityStep`; `Density`, `DensityContext`, `useDensityScope`, and `useDensityScale` are `@internal` |
| `breakpoint` | Internal, with no entry point. `BreakpointFrame` is a box that acts as the viewport for the breakpoints of its content, and with `viewport` also for its portals and overlays. | `BreakpointFrame`, `BreakpointFrameContext`, `useBreakpointFrame`, `useMountedBreakpointFrame`, `findBreakpointFrame` (`@internal`) |
| `direction` | Internal, with no entry point. The direction context. `Direction` opens a scope in context only, and `LocaleProvider` `dir` also writes the attribute. A portal cannot see a raw `dir` attribute. | `Direction`, `useDirectionScope`, `TextDirection` (`@internal`) |
| `glyph` | Internal, with no entry point. `Glyph` draws an icon of ui: the icon that `UIProvider` `icons` gives for its Lucide name, else the Lucide icon (CONVENTIONS §5.13). | `Glyph`, `GlyphIconsContext` (`@internal`); the `GlyphIcons` and `GlyphIconName` types reach apps through `ui/providers/ui` |
| `intl` | The messages of ui, and of each app or package that defines its own with `defineMessages`. `useIntl` reads the intl of the nearest `LocaleProvider`, which takes the translations as `catalogs`. | `useIntl`, `IntlMessage`, `IntlMessageProps`, `defineMessages`, `defineMessage`, `MessageSet`, `IntlCatalogs`, `IntlShape`, `MessageDescriptor`, `TypedMessageDescriptor` |
| `control` | Internal, with no entry point. The frame of a form control (`ControlFrame`) and its actions row. It also holds the lock rule: `ControlScope`, the submit lock of a form, and the lock of bare native fields. | `ControlFrame`, `ControlActions`, `ControlScope`, `ControlSubmitLock`, `useControlLock`, `useControlDisabled`, `useControlNativeLock` (`@internal`) |
| `mount` | The shared hold of an inactive panel. `useMountHold` resolves a `Mount` policy, and `MountHold` applies it through `<Activity>`. `mount/use-mount-transition-hold` and `mount/use-mount-viewport-hold` add more holds. | `useMountHold`, `MountHold`, `Mount`, `MountHoldState`; `MountPresence`, `MountPresencePreset`, `MountPresenceMotion`, `MountPresenceTargets` (`@internal`) |
| `current` | Internal, with no entry point. The active-panel cascade of Tabs, Nav, and Sidebar. `CurrentRoot` owns the value, `CurrentContents` the switch, and `CurrentPathContext` the match of an `href`. | `CurrentRoot`, `CurrentContext`, `useCurrent`, `CurrentContent`, `CurrentContents`, `SharedCurrentContext`, `useSharedCurrent`, `CurrentStoreContext`, `useCurrentItem`, `CurrentPathContext`, `useCurrentPathStore`, `useCurrentPathMatch` (`@internal`) |
| `headless` | Internal, with no entry point. The flag that `HeadlessProvider` sets, and the parts that drop chrome under it. An app reads the flag through `ui/providers/headless` ([`PROVIDERS.md`](PROVIDERS.md)). | `useHeadless`, `HeadlessContext`, `useHeadlessSlots`, `HeadlessShell`, `HeadlessShellProps` (`HeadlessContext`, `useHeadlessSlots`, `HeadlessShell`, and `HeadlessShellProps` are `@internal`) |
| `glass` | Internal, with no entry point. The glass flag of `GlassProvider`, the Surfaces setting of the reader, and their readers. An app reads `ui/providers/glass` ([`PROVIDERS.md`](PROVIDERS.md)). | `useGlass`, `useResolvedGlass`; `useReaderGlass`, `GlassContext`, `GlassSurfacesContext`, `PopoverGlassContext` (`@internal`) |
| `form` | Internal, with no entry point. The form-binding contract that each bindable control reads: the store, the field, status, and selector hooks, and the binding cascade. The `form` module provides it ([`MODULES.md`](MODULES.md)). | `useFormField`, `useFormStatus`, `useFormSelector`, `FormStateValue`, `useFormActions`, `useFormValue`; `FormProvider`, `useFormErrors`, `useFormError`, `useFormToggle`, `hasFormIssues`, and the counter and registry readers are `@internal` |
| `query` | Internal, with no entry point. Query context for type-ahead roots (Combobox, CommandPalette). A consumer that filters items reads the deferred query alone. | `QueryContext`, `useQuery`, `useQueryValue`, `QueryContextValue`, `DeferredQueryContext`, `useDeferredQuery`, `useDeferredQueryValue` (`@internal`) |
| `mark` | The mark of the active item of a group. It travels to the next active item of its `MarkScope` only on a press or a key in its group. A repeat of a held key paints it at once. With `animate` off, it never travels. When its key also moves the focus to the item, it carries the focus ring. | `Mark`, `MarkScope`, `MarkProps`, `MarkScopeProps`; `useMarkPress` (`@internal`) |
| `content` | Context of a box that can take the height of its content, such as a dashboard tile that is not held back by its `mount`. A widget that scrolls claims it with `useContentHeightClaim` and stamps `data-content-height`, so CSS gives the box that height from the first paint. The box ends at a portal. | `ContentHeightProvider`, `useContentHeightClaim` |
| `header` | A box whose header row draws the controls of a widget, such as a dashboard tile. The hooks give the controls their state, as a chart does. | `HeaderActions`, `useHeaderActions`, `useHeaderActionsValue` |
| `toggle` | Internal, with no entry point. Layout primitives for toggle/switch fields: a group container and a single control-plus-label row, driven by the shared toggle recipe. | `ToggleGroup`, `ToggleField` (`@internal`) |

## Focus

| Primitive | Summary | Key exports |
|---|---|---|
| `focus` | Internal, with no entry point. The focus management of ui: the one focus move (`focusFromInput`), the press guards, the arrival, keep, and return rules, and `FocusManager`. It also keeps the hue of each `aurora` ring in phase. Roving focus stays in `hooks/a11y`. | `focusFromInput`, `delayFocus`, `DelayedFocus`, `DelayFocusOptions`, `opensKeyboard`, `takesText`, `focusDropped`, `keepFocusOnPress`, `keepFocusOnClosePress`, `keepInputFocus`, `useFocusLeave`, `useInitialFocus`, `useFocusKeep`, `FocusKeepOptions`, `useFocusReturn`, `returnFocus`, `returnPath`, `focusArrival`, `FocusManager`, `FocusManagerMode`, `FocusManagerProps`, `useFocusReachable`, `alignHue`, `useFocusHue` (`@internal`) |

## Motion & hit area

| Primitive | Summary | Key exports |
|---|---|---|
| `motion` | The root of each library part that animates with Motion. `MotionRoot` loads the features in a chunk and bridges reduced motion. `motion/context` and `motion/motion-elements` hold the internal parts. | `MotionRoot`; `ReducedMotionContext`, `useReducedMotionSetting`, `MotionFeaturesContext`, `MotionHeightContext`, `useMotionHeightHost`, `MotionHeightHost` (`@internal`) |
| `touch` | Floors the hit target to WCAG pointer minimums (24px fine / 44px coarse) with no change to the layout. The touch utilities are in `core/touch`. `useTouchHold`, `useTouchTap`, `createAxisGate`, `holdTouchScroll`, `claimPressEnd`, and `useTouchAxis` (the press of a one-axis drag) are internal. | `TouchTarget` |

---

**See also:** [`COMPONENTS.md`](COMPONENTS.md) · [`HOOKS.md`](HOOKS.md) · [`PROVIDERS.md`](PROVIDERS.md) · [`CORE.md`](CORE.md) · [`../REFERENCE.md`](../REFERENCE.md).
Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
