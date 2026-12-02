# Hooks

> **Quick-glance index of `ui/hooks`.**
> The client-only behavioral hooks that an app can use.
> The TSDoc of each hook records its signature and caveats.
> The hooks that only `ui` uses are in [Internal hooks](#internal-hooks).

```ts
import { useControllable, useTimeout } from 'ui/hooks'
```

## State

| Hook | Summary |
|---|---|
| `useControllable` | Holds a controlled or uncontrolled value with one setter, and reports only a change. |
| `useControllableFlag` | The boolean form of `useControllable` for `open`, `pressed`, or `checked`. The value is never `undefined`. |
| `useIdleLoad` | Loads a value, such as the module of a menu, in idle time after the mount. The mounts of one loader share one load. |
| `useIntentLoad` | `useIdleLoad` that also loads on a pointer, a focus, or a press, for a trigger that loads its code first. |
| `useHydrated` | Whether the page has hydrated: `false` on the server and in the hydration render, `true` after. |
| `useToday` | The current day of the reader, as its local midnight, or `null` until hydration. |
| `useTimeout` | One restartable timer with stable `set`, `clear`, and `pending`, for a debounce or a dwell delay. It clears on unmount. |

## Interaction

| Hook | Summary |
|---|---|
| `useKeybindings` | Subscribes to tinykeys keybindings for the component's lifetime, reading handlers fresh per event. |
| `useHasHover` | True when the device has a hover-capable pointer; true during SSR. |

## Accessibility

| Hook | Summary |
|---|---|
| `useA11yAnnouncements` | Sends a changing status string to the live-region announcer. It skips the initial value and consecutive duplicates. |

## Measurement & layout

| Hook | Summary |
|---|---|
| `useResizeObserver` | Calls `callback` on each size change of `ref.current`, and one time on attach. |
| `useMediaQuery` | True when `query` matches the viewport; true during SSR. |
| `usePrefersReducedMotion` | True when the reader asks for reduced motion through the platform or `AppearanceProvider`; true during SSR. Use it in place of the `useReducedMotion` of motion. |
| `usePrefersReducedMotionReader` | A function that reads the reduced-motion setting when an effect or a handler calls it. The caller does not render again after hydration. |
| `useResponsiveValue` | The value of a `Responsive<T>` prop at the viewport, or at the width of a breakpoint frame, as its classes give it. |
| `useScrollRegion` | Callback ref that makes a scroll container a tab stop, and optionally a named `region`, while its content overflows. |

## Exported types

Hooks export the option and return shapes consumers thread through their own props:

| Type | Summary |
|---|---|
| `A11yAnnouncementsOptions` | Options for `useA11yAnnouncements` (`assertive`, `enabled`). |
| `Timeout` | Return shape of `useTimeout`: `set`, `clear`, `pending`. |
| `IntentLoad` | Return shape of `useIntentLoad`: `module`, `request(then, onError?)`, `preload`. |
| `SetValue` | Argument to `useControllable`'s setter: a next value, `null`/`undefined` to clear, or a functional updater. |
| `Responsive` | A single value or a per-breakpoint map, the type that `useResponsiveValue` takes. |
| `ControllableOptions` | Options for `useControllable`: the controlled `value`, the uncontrolled `defaultValue`, and the change report. |
| `ControllableFlagOptions` | Options for `useControllableFlag`: the controlled flag, the uncontrolled default (`false`), and the change report. |
| `KeybindingsOptions` | Options for `useKeybindings`: the enable gate, the target, the capture phase, and the skip predicate. |
| `ScrollRegionOptions` | Options for `useScrollRegion`: the `label` or `labelledBy` that names the region while it scrolls, and `onlyWithoutControls`. |

## Internal hooks

> Each hook and type in this section is `@internal`, and a file of `ui` imports it from the file that declares it (CONVENTIONS §9.3).

### State

| Hook | Summary |
|---|---|
| `useDeferredToggle` | Listbox/Combobox toggle logic; freezes the rendered selection through the panel's close animation. |
| `useSelectableValueChange` | Wraps `onValueChange` to drop the cleared (`null`) event in multi-select mode. |
| `useOffcanvas` | Open state of an offcanvas panel, which closes when its `layout` turns `inline`. It also gives the layout at the viewport. |

### Floating & overlays

| Hook | Summary |
|---|---|
| `useDismissable` | Overlay dismiss behavior: Escape (via the dismiss-layer stack) plus pointer-down outside the boundary, sparing a floating surface opened from within it. |
| `useEscapeLayer` | Escape-key dismissal routed through the shared dismiss-layer stack; stacked surfaces close innermost-first. |
| `useScrollLock` | Locks body overflow while active; nested locks reference-counted, scrollbar gap compensated. |

### Interaction

| Hook | Summary |
|---|---|
| `useKeyboardLifted` | Lifted-item state for keyboard reordering, with announcements and an Escape cancel. Each keyboard reorder uses it (CONVENTIONS §3.10). |
| `useKeyboardSettled` | Defers a callback until the virtual keyboard settles; fires immediately on desktop. `cancel` drops a pending callback. |
| `useHoverAcrossScroll` | Hides a chart/map tooltip while scrolling and recomputes hover at the pointer once the scroll settles. |

### Accessibility

| Hook | Summary |
|---|---|
| `useA11yScope` | Universal a11y scope: stable id plus slot-driven `aria-labelledby`/`describedby` from only mounted slots. |
| `useA11yControl` | Field a11y scaffolding: `useA11yScope` specialized for a labeled control (label/description/error slots). |
| `useA11yPanel` | Modal-panel labeling scope: `useA11yScope` for dialog roots, setting role + `aria-modal` and title/desc ids. |
| `useA11yDisclosure` | Non-modal trigger↔panel pairing: reciprocal `aria-controls`/`aria-labelledby` (+ optional `aria-expanded`). |
| `useA11yRoving` | Arrow, Home, and End roving over container items, in focus or virtual mode, with one Tab stop and optional type-ahead. |
| `useA11yLiveRegion` | Props for a consumer-filled status/alert live region, with matching `aria-live`/`aria-atomic`. |
| `useAriaIds` | Composes the space-separated id list for `aria-labelledby`/`describedby`. It drops each falsy token, and gives `undefined` when no id is left. |
| `useIdScope` | A stable scoped id with a `sub(suffix)` helper that derives related ids. It falls back to a `useId` base. |

### Measurement & layout

| Hook | Summary |
|---|---|
| `useInitialTarget` | Whether an item is the initial scroll target of its scroller (`scroll-initial-target`): true while the item stays current from its mount. |
| `usePlotFrame` | Resolves the drawing box of a chart or map frame from a `FrameSizing` policy, and measures only the axes that the policy uses. |
| `useTruncation` | Callback ref plus a flag that is true while the single-line element clips its content. The first hover or focus starts the measure. |

### Drag & drop

| Hook | Summary |
|---|---|
| `useDragCursor` | Holds a drag cursor on the whole page while active. `drag-cursor-boundary.test.ts` holds each drag of `ui` to it. |

### Formatting & input

| Hook | Summary |
|---|---|
| `useFormattedInput` | Caret-preserving reformat engine for formatted inputs; core under `useMaskInput`, `CurrencyInput`, and `DateInput`. |
| `usePendingCaret` | Queues a caret restore against the formatted value while the input has focus. |

### Internal types

| Type | Summary |
|---|---|
| `A11yScope` / `A11yScopeOptions` | Return shape / options of `useA11yScope` (id, `sub`, per-slot ids/registrars, composed `ariaProps`). |
| `A11yRelation` | Which ARIA relation a slot's id feeds: `'labelledby' \| 'describedby'`. |
| `A11yControl` | Return shape of `useA11yControl`: composed `describedBy`/`labelledBy`, slot ids, registrars. |
| `A11yPanel` / `A11yPanelProviderValue` / `A11yPanelRole` | `useA11yPanel` return, its provider value, and the dialog-root role (`'dialog' \| 'alertdialog'`). |
| `A11yDisclosure` / `A11yDisclosureOptions` | Return shape / options of `useA11yDisclosure` (trigger/panel ids and prop bags). |
| `A11yLiveRegionProps` / `A11yLiveRegionOptions` / `A11yLiveLevel` | Live-region props, options, and urgency (`'polite' \| 'assertive'`). |
| `RovingOptions` | Options for `useA11yRoving`. |
| `VirtualItemSource` | An item source by index for `useA11yRoving`, so that the keys reach items outside a virtualized window. |
| `DeferredToggleOptions` | Options for `useDeferredToggle`. |
| `DismissableOptions` | Options for `useDismissable`: the boundary, the dismiss report, and the enable gate. |
| `EscapeLayerOptions` | Options for `useEscapeLayer`: where the layer sits in the stack and what a press does. |
| `FormattedInputOptions` | Options for `useFormattedInput`: the `format` pass, the meaningful-character test, the caret rule at the end of the text (`atEnd`), and the ref to compose. |
| `IdScopeOptions` | Options for `useIdScope`: the id to adopt in place of a generated one. |
| `OffcanvasOptions` | Options for `useOffcanvas`: the `layout` and the change report. |
| `OffcanvasLayout` | Where an offcanvas panel is: `drawer` or `inline`. `OFFCANVAS_LAYOUT` is the default, the `layout` that `SidebarLayout` and `DashboardLayout` take. |
| `DragCursor` | The cursors that `useDragCursor` can hold. |

`hooks/use-plot-frame` also declares the types that the signature of `usePlotFrame` names.
The chart and map modules share them.

| Type | Summary |
|---|---|
| `FrameSizing` | The height policy of a frame: `fixed`, `aspect`, `aspect-fill`, `fill`, or `content`. |
| `FrameReserve` | How a width-derived frame reserves its height through CSS. |
| `FrameStep` | The margins of a `content` frame from a pixel width and up. |
| `PlotFrameRef` | The measuring handle of the hook: a callback ref that is also readable through `.current`. |

---

**See also:** [`COMPONENTS.md`](COMPONENTS.md) · [`PRIMITIVES.md`](PRIMITIVES.md) · [`CORE.md`](CORE.md) · [`../REFERENCE.md`](../REFERENCE.md).
Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
