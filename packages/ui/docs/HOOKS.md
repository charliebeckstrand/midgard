# Hooks

> **Quick-glance index of `ui/hooks`.** The behavioral hooks that an app can use: state, keybindings, hover, announcements, measurement, and scroll regions. All are client-only (`'use client'`), which the `require-client-directive-in-hooks` Biome plugin pins. Full signatures and caveats live in each hook's TSDoc. The hooks that only `ui` uses are in [Internal hooks](#internal-hooks).

```ts
import { useControllable, useTimeout } from 'ui/hooks'
```

## State

| Hook | Summary |
|---|---|
| `useControllable` | Holds a controlled or uncontrolled value with one setter, and reports only a change. |
| `useControllableFlag` | The boolean form of `useControllable` for `open`, `pressed`, or `checked`. The value is never `undefined`. |
| `useIdleLoad` | Loads a value, such as the module of a menu, in idle time after the mount. The mounts of one loader share one load. |
| `useIntentLoad` | `useIdleLoad` that also loads on a pointer, a focus, or a press, for a trigger that loads its code first. A press gives a failed load to the `onError` of `request`. |
| `useHydrated` | Whether the page has hydrated: `false` on the server and in the hydration render, `true` after. A value that only the browser can read waits on it, so the hydration render matches the server markup (CONVENTIONS §3.13). |
| `useToday` | The current day of the reader, as its local midnight, which moves to the next day at local midnight. It is `null` on the server and in the hydration render (`useHydrated`), because the server does not know the zone of the reader. The `Date` keeps its identity for the whole day. |
| `useTimeout` | One restartable timer with stable `set`, `clear`, and `pending`, for a debounce or a dwell delay. It clears on unmount, and holds a delay past the platform limit at that limit. A `set` after its effect cleanup waits until the effect runs again. |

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
| `useResponsiveValue` | The value of a `Responsive<T>` prop at the viewport, as its classes give it. In a breakpoint frame, such as the frame of an example in the docs, the value at the width of the frame. During SSR, the value of the largest breakpoint. |
| `useScrollRegion` | Callback ref that makes a scroll container a tab stop while its content overflows. A `label` also makes it a named `region`. With `onlyWithoutControls`, a container that holds a control adds no tab stop. |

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

> Each hook and type in this section is `@internal`. `ui/hooks` does not export it, and a file of `ui` imports it from the file that declares it (CONVENTIONS §9.3). The labeling hooks of the `a11y/` family (`useA11yControl`, `useA11yPanel`, `useA11yDisclosure`) layer atop `useA11yScope`.

### State

| Hook | Summary |
|---|---|
| `useDeferredToggle` | Listbox/Combobox toggle logic; freezes the rendered selection through the panel's close animation. |
| `useSelectableValueChange` | Wraps `onValueChange` to drop the cleared (`null`) event in multi-select mode. |
| `useOffcanvas` | Open state of an offcanvas panel, which closes when its `layout` turns `inline` (by default from `lg`). It also gives the `layout`, with `drawer` as its `initial` value when the map names none, and whether that layout is `inline` at the viewport. |

### Floating & overlays

| Hook | Summary |
|---|---|
| `useFloatingPanel` | Base floating-panel hook: `useFloating` with autoUpdate and the standard offset, flip, shift, size, and hide middleware. Its resize observer stops for the rest of each delivery, so a size write causes no "ResizeObserver loop" error. It keeps the panel in the viewport. It hides the panel while its reference is out of view: out of a scroll container, or under an open overlay. A reference under the sticky bars of a `SidebarLayout` is also out of view. A hidden panel sits at the start of its containing block, so a reference far down a scroll container does not make the document scroll. In a browser with CSS anchor positioning, a panel on an element reference anchors to that element. The panel then scrolls with the reference in the same frame. A scroll that the browser compensates renders nothing. A reference under a transform anchors only in a browser that includes the transform in the anchor. It returns the placement after `flip`, whether floating-ui placed the open panel, and `update`, which places the panel again. |
| `useFloatingUI` | Floating panel with built-in dismiss + role prop-getters for listbox/combobox/menu/datepicker surfaces. |
| `useFloatingDisclosure` | Disclosure wrapper over `useFloatingPanel`: controllable open state, trigger ref, focus restore, dismiss + role. With `signal`, an open sends the overlay signal that closes a tooltip. The close opens it again under a mouse or pen hover. |
| `useDismissable` | Overlay dismiss behavior: Escape (via the dismiss-layer stack) plus pointer-down outside the boundary, sparing a floating surface opened from within it. |
| `useEscapeLayer` | Escape-key dismissal routed through the shared dismiss-layer stack; stacked surfaces close innermost-first. |
| `useScrollLock` | Locks body overflow while active; nested locks reference-counted, scrollbar gap compensated. |

### Interaction

| Hook | Summary |
|---|---|
| `useKeyboardLifted` | Lifted-item state for keyboard reordering, which announces the lift and the drop in the language of the reader. The lift drops when the surface turns disabled. A lift holds the order of the start, and `takeOrigin` gives it back after a move, so Escape can cancel. |
| `useKeyboardSettled` | Defers a callback until the virtual keyboard settles; fires immediately on desktop. |
| `useHoverAcrossScroll` | Hides a chart/map tooltip while scrolling and recomputes hover at the pointer once the scroll settles. |

### Accessibility

| Hook | Summary |
|---|---|
| `useA11yScope` | Universal a11y scope: stable id plus slot-driven `aria-labelledby`/`describedby` from only mounted slots. |
| `useA11yControl` | Field a11y scaffolding: `useA11yScope` specialized for a labeled control (label/description/error slots). |
| `useA11yPanel` | Modal-panel labeling scope: `useA11yScope` for dialog roots, setting role + `aria-modal` and title/desc ids. |
| `useA11yDisclosure` | Non-modal trigger↔panel pairing: reciprocal `aria-controls`/`aria-labelledby` (+ optional `aria-expanded`). |
| `useA11yRoving` | Arrow, Home, and End roving over container items, in focus or virtual mode, with one Tab stop. Horizontal arrows swap in RTL. An arrow, Home, or End with Ctrl, Cmd, or Alt stays with the browser. A key skips an item under an `inert` ancestor, and the Tab stop does not rest on such an item. A key whose target is in a nearer roving container, such as a `Segment` in a `Toolbar`, is for that container only. Optional type-ahead matches the typed text to the start of the name of an item. The name is its `aria-label`, else its `aria-labelledby` text, else its own text. |
| `useA11yAutoFocus` | Moves focus to a node from a callback ref when `when` becomes true. The focus scrolls nothing. |
| `useA11yHasTabbable` | Whether a node holds a tab-order descendant, measured again when its subtree changes. |
| `useA11yLiveRegion` | Props for a consumer-filled status/alert live region, with matching `aria-live`/`aria-atomic`. |
| `useAriaIds` | Composes the space-separated id list for `aria-labelledby`/`describedby`. It drops each falsy token, and gives `undefined` when no id is left. |
| `useIdScope` | A stable scoped id with a `sub(suffix)` helper that derives related ids. It falls back to a `useId` base. |

### Measurement & layout

| Hook | Summary |
|---|---|
| `usePlotFrame` | Resolves the drawing box of a chart or map frame from a `FrameSizing` policy, and measures only the axes that the policy uses. |
| `useTruncation` | Callback ref plus a flag that is true while the single-line element clips its content. The first hover or focus starts the measure. |
| `useVirtualWindow` | Drives a vertical windowed list from a `@tanstack/virtual-core` virtualizer, over uniform or measured rows. It gives the visible items and the spacer heights. It can keep items mounted out of view, such as the row that holds focus. |

### Drag & drop

| Hook | Summary |
|---|---|
| `useSortableList` | Single-list reorder backed by @dnd-kit: owns the drag lifecycle and commits via `arrayMove`. It announces each drag step and describes the drag keys in the language of the reader. A drag that runs when the list turns disabled or locked ends as a cancel at its drop. |
| `useSortableItem` | Wraps the `useSortable` of dnd-kit for each sortable item. The role description is in the language of the reader. Under reduced motion there is no transition. The `style` suits an item that a `<DragOverlay>` draws. |
| `useSortableSensors` | The standard dnd-kit sensors: a pointer sensor with a low threshold, and a keyboard sensor on the arrow keys. The Escape that cancels a drag does not close a dialog around the list. |
| `useDragCursor` | Holds a drag cursor on the whole page while active. Each drag in the library goes through its page rule, and `drag-cursor-boundary.test.ts` holds that. |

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
| `FloatingDisclosureOptions` / `FloatingDisclosureResult` | Options and return shape of `useFloatingDisclosure`. |
| `FloatingUIOptions` / `FloatingUIResult` | Options and return shape of `useFloatingUI`. |
| `FloatingHeightSnap` | A function that lowers the `fitHeight` cap of `useFloatingPanel` to a height that suits the content. |
| `FloatingPanelOptions` / `FloatingPanelResult` | Options and return shape of `useFloatingPanel`. |
| `FloatingPlacement` | A floating-ui placement, or `<side>-auto`, which aligns the panel to the edge that is nearer to the reference. |
| `FloatingRole` | The popup role that `useFloatingUI` and `useFloatingDisclosure` stamp on the floating element: `listbox`, `menu`, `dialog`, or `tooltip`. |
| `FormattedInputOptions` | Options for `useFormattedInput`: the `format` pass, the meaningful-character test, the caret rule at the end of the text (`atEnd`), and the ref to compose. |
| `IdScopeOptions` | Options for `useIdScope`: the id to adopt in place of a generated one. |
| `OffcanvasOptions` | Options for `useOffcanvas`: the `layout` and the change report. |
| `OffcanvasLayout` | Where an offcanvas panel is: `drawer` or `inline`. `OFFCANVAS_LAYOUT` is the default, the `layout` that `SidebarLayout` and `DashboardLayout` take. |
| `SortableItemOptions` / `SortableListOptions` / `SortableSensorsOptions` | Options for the `@dnd-kit` wrappers. |
| `DragCursor` | The cursors that `useDragCursor` can hold. |
| `VirtualWindowOptions` / `MeasuredVirtualWindowOptions` | Options for `useVirtualWindow`, over uniform rows or measured rows. |

`usePlotFrame` exports the types its own signature names: the sizing policy it takes, the reserve it returns, and its measuring handle. The chart and map modules share them with their frame-sizing helpers. The resolver behind it (`resolveFrameSizing`) and that resolver's return shape stay module-private. Reach them at `hooks/use-plot-frame` from inside the package.

| Type | Summary |
|---|---|
| `FrameSizing` | The frame's height policy. `fixed` is a pixel height, and `aspect` is a ratio of the width. `aspect-fill` is a ratio of the whole figure, with the height that the legend leaves. `fill` is the measured height of the plot box, and `content` is the width minus a pair of margins. |
| `FrameReserve` | How a width-derived frame reserves its height through CSS: an `aspect` ratio, or a `content` ratio with a pixel offset. A `content` reserve can also take a `wide` step through a container query. |
| `FrameStep` | The margins of a `content` frame from a pixel width and up. |
| `PlotFrameRef` | The measuring handle of the hook: a callback ref that is also readable through `.current`. |

---

**See also:** [`COMPONENTS.md`](COMPONENTS.md) · [`PRIMITIVES.md`](PRIMITIVES.md) · [`CORE.md`](CORE.md) · [`../REFERENCE.md`](../REFERENCE.md). Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
