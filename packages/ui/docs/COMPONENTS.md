# Components

> **Quick-glance index of every `ui` component**, grouped by domain. This is a flat inventory for orientation. Per-component behavior, props, and defaults live in each component's TSDoc (the `<Name>` doccomment and its `<Name>Props` type) and in the docs site (`pnpm --filter ui dev`). For structure, hooks, primitives, providers, the recipe layer, core, and utilities, see the sibling docs.

Each component is its own entry point. There is no root barrel:

```ts
import { Button } from 'ui/button'
import { Dialog } from 'ui/dialog'
```

Components split into a **static** (server-renderable) tier and a **client** tier; the boundary contract is in [`../REFERENCE.md`](../REFERENCE.md) §2.

## Inputs & form fields

`input` · `textarea` · `select` · `combobox` · `checkbox` · `radio` · `switch` · `slider` · `rating` · `number-input` · `currency-input` · `credit-card-input` · `address-input` · `mask-input` · `date-input` · `date-picker` · `calendar` · `color` · `file-upload` · `search-input` · `tag-input` · `signature-pad` · `password-input` · `password-confirm` · `password-strength`

For phone numbers and postal codes, give `mask-input` the `phoneMask` or `zipcodeMask` preset.

> Each framed control fills its container. This includes the triggers of `Listbox`, `Combobox`, `DatePicker`, and `ColorPicker`. `ControlSkeleton` is the silhouette of each of them. The page or the form sets the width, for example with a column of `max-w-sm`.

> A `clearable` `input`, `search-input`, `date-input`, `address-input`, `signature-pad`, `listbox`, `combobox`, or `date-picker` shows a clear button while it holds a value. The prop takes `true` or a `ClearableOptions` object, whose `label` names the button.

> The `truncate` prop of `listbox` and `select` takes `true`, `false`, or a `TruncateOptions` object. The `tooltip` option shows the whole value in a hover tooltip while the trigger truncates it. A `combobox` always truncates its input, so its `truncate` takes only the `TruncateOptions` object.

> An uncontrolled control follows a native form reset. A `Form` cancels the native reset and resets its bound fields. Either reset drops a partial entry, such as typed text that the control did not commit. A control that puts no value in a native form does not follow the native reset. These controls are `RangeSlider`, `Listbox`, `Calendar`, the `DatePicker` family, `ColorPicker`, `ColorPanel`, and `SignaturePad`.

> Give a `CheckboxGroup` or a `RadioGroup` a name: the `Label` of an enclosing `Field`, an `aria-label`, or an `aria-labelledby`. The `<legend>` of an enclosing `<fieldset>` does not name the group.

> `Checkbox`, `Radio`, `Switch`, and each star of an interactive `Rating` floor their hit area with `TouchTarget` ([`PRIMITIVES.md`](PRIMITIVES.md)). A `Rating` puts each star in a column of at least the floor. At a half step, each half of a star is 24 px wide on each pointer. A container that puts bare controls closer than the floor sets `--touch-target-gap-x` or `--touch-target-gap-y` to its gap, or uses a `touch-gap-*` utility for the two. A toggle group sets them already. Controls that touch in a grid go in a container with the `touch-pitch` utility. On a coarse pointer, each control keeps its size in a cell of at least 44px. Its hit area fills the cell, as in the month picker of `Calendar`. A scroll box with no padding of its own, such as the content box of a dashboard tile, uses the `touch-scroll` utility. On a coarse pointer, a hit area at its bottom edge then stays in the box. On a coarse pointer, the days of `Calendar` fill square cells of 40, 44, or 48 px at `sm`, `md`, and `lg`. The `sm` cell is under the floor.

> A `RadioGroup` or a `CheckboxGroup` in a `Field` takes the id, the label, the description, and the error message of the `Field`. Thus a refused submit of a `Form` and a link of a `FormErrorSummary` move the focus into the group. A bare `Radio` or `Checkbox` in the group does not take the id of the `Field`. Wrap each `Radio` in a `RadioField`, or each `Checkbox` in a `CheckboxField`, to give it an id and a `Label`. A checkbox in a `CheckboxGroup` does not take the `required` state of a `Control`, because that state is for the group.

> A `Calendar` with a `name` and a `ColorPanel` in a `Field` take the id, the label, the description, and the error message of the `Field`. A `Calendar` puts them on its day listbox, and the month stays in the name. A `ColorPanel` puts them on its root, a `role="group"`. A `Calendar` with no `name` takes none of them, so the id of the `Field` stays on its control. A read-only or disabled `CalendarRange` shows no hover preview and reports no hover.

> An `aria-labelledby` on a control in a `Field` merges after the `Field` label, so the label stays in the name. This applies to `Input` and each field that is made from it, `Textarea`, `Checkbox`, `Radio`, `Switch`, and `Slider`. It also applies to the groups `SwitchChoice`, `Rating`, `ColorPanel`, `CheckboxGroup`, and `RadioGroup`, and to the pickers `Listbox`, `Select`, `Combobox`, `DatePicker`, and `ColorPicker`. The `aria-labelledby` wins over `aria-label`.

> A `readOnly` or `disabled` `rating` renders one image. Its name is the name of the consumer or the `Field` label.

> The floating pickers `Listbox`, `Combobox`, `DatePicker`, and `ColorPicker` take a `FloatingPlacement` ([`HOOKS.md`](HOOKS.md)). An explicit placement keeps its alignment.

> The pickers `Listbox`, `Select`, `Combobox`, `AddressInput`, `DatePicker`, and `ColorPicker` take a `ref` to the element that takes the focus. `Combobox` and `AddressInput` give it their input. A `DatePicker` with `input` gives it the typed input. Each other picker gives it its trigger button. Give the ref as the `initialFocus` of a `DialogPanel`, or focus it on mount.

> On a phone (`PHONE_QUERY`, [`UTILITIES.md`](UTILITIES.md)), a dropdown `Menu` and a `DatePicker` open as a bottom sheet in place of the popover. Set `sheet={false}` to keep the popover.

> The dialog of a `DatePicker` follows the WAI-ARIA APG date picker dialog. The open moves DOM focus to the selected day, else today, else the first enabled day, and the `Calendar` keyboard moves the focus. The `input` mode keeps the focus in the text field and points its `aria-activedescendant` at the id of the highlighted day. A `Calendar` with a `listboxId` gives each day the id `<listboxId>-<YYYY-MM-DD>`. A `Calendar` with no `listboxId` and no `name` gives the listbox and the days no id. `CalendarRange` selects each day of the committed range. `CalendarRange` takes `disabled` and `readOnly`, as `Calendar` does. Each `DatePicker` gives its calendar its resolved state, so an explicit prop on the picker wins over the enclosing `Control`.

> The date text of `Intl` in `calendar` and `date-picker` waits for hydration, as in `date-time`. The server render and the hydration render show a skeleton of the month label, of the weekday row, and of the value in the trigger. The skeleton holds English text, without `Intl`, so it has about the size of the label. A `date-picker` with a pinned `format` writes its value without `Intl`, so it shows the value in the server render.

> A `required` `tag-input` needs at least one tag. An enclosing `Control` can also make it required. A native form submit stops while the list is empty, and the typed draft does not count as a tag.

> A `readOnly` `tag-input` takes the state from its own prop or from an enclosing `Control`. It adds no tag and removes none, and its chips show no remove button. The input stays focusable, and a hidden list of the tags describes the input, so a keyboard user who tabs to it hears the tags. A disabled `tag-input` has the same description.

> A `tag-input` keeps the tokens that `validate` refuses in the draft and shows its `invalidMessage` below the field until the next keystroke. Give `invalidMessage={null}` to show no message. The live region then announces the refusal.

> A `file-upload` component shows the files that a pick or a drop refuses, and the reason of each, in its `invalidMessage`. The message shows below the component until the next pick, drop, or clear. Give `invalidMessage={null}` to show no message. The live region then announces the refusal, unless the caller sets `onReject` and shows its own message.

> A `file-upload` component takes `readOnly`, `required`, and `invalid`, as `tag-input` does. Each prop wins over the enclosing Control. A read-only component keeps the focus, but opens no picker, takes no drop, and clears nothing.

> The tags of a `tag-input` stay on one row and scroll on the inline axis. With `wrap`, they wrap onto more rows, and the add button stays at the end of the first row. The affixes of each other input stay on one row with the input.

> A text field takes its `autoComplete` token from its own prop, else from an enclosing `Control`. With neither, `date-input`, `combobox`, and the typed field of a `date-picker` with `input` set `off`. A field with a fixed purpose keeps its own token over the token of a `Control`. These fields are the `credit-card-input` fields, the phone and zipcode presets of `mask-input`, and the `password-confirm` fields. The prop still wins over that token.

> `checkbox`, `switch`, `RadioGroup`, and `ColorPicker` take `readOnly` from their own prop or from an enclosing `Control`. An explicit `readOnly` on a `RadioGroup` reaches each `Radio` in it, over a `Control`. `Rating`, `SwitchChoice`, and the `ColorPicker` and `DatePicker` triggers set `aria-required` from their own `required` prop or from an enclosing `Control`. The typed field of a `date-picker` with `input` sets the native `required` by the same rule.

> The `ColorPicker` trigger is a `combobox`, as the `DatePicker` trigger is. Its value is the hex code that it shows. ArrowDown and ArrowUp open its panel, as on `DatePicker` and `Listbox`. Each preset swatch has a coarse color name and its hex code as its name, such as "Red, #EF4444". The checked swatch draws a check mark, so its state does not show by its hue only.

> A read-only control shows the default cursor, not the pointer: on the control, on its `Field` label, and on the affix of a picker trigger. A control that is also disabled shows `not-allowed`. The shared `hannou.cursor` reads `aria-readonly="true"`, `data-readonly`, or the native `readonly` on the element or a descendant.

## Form structure

`fieldset` · `control`

> `Control` broadcasts the state of a `Field` to one control-aware descendant. Its `variant` sets the surface of that control, also of a `Listbox`, `Combobox`, `DatePicker`, or `ColorPicker` trigger. A `soft` control has no border and a translucent wash, so it reads on a glass panel. A `bare` control draws no frame and no focus ring, for a host that draws them, such as a `Grid` cell around its editor. `Form` and its filter bar are parts of the `form` module ([`MODULES.md`](MODULES.md)).

> A disabled `Fieldset` disables the Control cascade in it. Thus a control that is not form-associated, such as a `SignaturePad` or the track of a `RangeSlider`, is disabled too. A read-only `Fieldset` locks its scope, as a `Form` does while it submits. Each field is then read-only, and each `Button` is inert unless it takes `lockable={false}`. A bare native `<input>`, `<select>`, or `<textarea>` in a read-only `Fieldset` refuses each edit too, and a bare text field takes `aria-readonly="true"`. A native field in a portal is outside the `<fieldset>`, so it stays live. A nested `Fieldset` cannot unlock a locked scope. `Fieldset` is a client component.

> Only a `Message` with no form binding is a live region: an `error` message is `role="alert"`, and a `warning` or `success` message is `role="status"`. A polite message that mounts after its `Field` also sends its text to the shared announcer. A form-bound `Message` is not a live region. It stays in the `aria-describedby` of the control, and the focus move of a refused submit speaks it.

## Buttons & actions

`button` · `copy-button` · `hold-button` · `icon-button`

> For a copy control with a text label, use `useCopyButtonState` from `copy-button`.

> `Button`, `CopyButton`, and `IconButton` take the one `tooltip` prop of `TooltipProp` from `tooltip`. A `true` tooltip of `CopyButton` follows the copied state: it shows the `aria-label`, and then "Copied" after a copy.

> `IconButton` is the one icon-only control: an action, a toggle with `pressed`, `defaultPressed`, or `onPressedChange`, or a link with `href`. A toggle with no `pressedIcon` shows its state with the held-down wash of its variant. An action with `active` shows the same wash with no `aria-pressed`, for a button that opens a control while its target is on. `icon` also takes a list of elements, for a button that shows more than one glyph. Its `disabled` keeps the focus that the button has: the button is `aria-disabled`, leaves the tab order, and drops each press. `tooltip` adds a tooltip, and `true` shows the `aria-label`.

> A disabled `Button` is natively disabled, except while it holds the focus. A `Button` that disables while it holds the focus keeps the focus, such as Next on the last page. It is then `aria-disabled`, leaves the tab order, and cancels its click. When it loses the focus, it takes the native `disabled`. A `Button` in a locked Control scope, such as a `Form` while a submit runs, is `aria-disabled` and cancels its click. It stays in the tab order. A `HoldButton` there starts no hold, and a lock that comes during a hold cancels it. Pass `lockable={false}` to keep either live. A library button that writes no field, such as a `Tab`, a `CopyButton`, or a toggle `IconButton`, stays live. So does the standard close button of an overlay, and the Cancel button of `Confirm`, also when the overlay opens from inside a locked `Form`. A field in the overlay locks with the form. A `Tab` or a `SegmentItem` that writes a value, such as the AND/OR segment of a query group, takes `lockable` and locks.

> A `HoldButton` has the built-in description "Press and hold to confirm". A key that lets go before the hold completes arms a confirm step, and the next Enter or Space completes the action with no hold. Thus a keyboard user does not have to hold a key (WCAG 2.1.1). Assistive technology can send a click with no pointer press and no key press, and such a click cannot start a hold. It also arms the confirm step, and a second such click completes the action. A pointer user must hold. No timer ends the confirm step (WCAG 2.2.1). It ends when the action completes, when the button loses focus, or on a pointer press.

## Navigation

`nav` · `sidebar` · `breadcrumb` · `menu` · `context-menu` · `tabs` · `toolbar` · `stepper` · `link` · `command-palette`

> A `Toolbar` is one Tab stop, and the arrow keys move between its buttons, links, check boxes, and switches. Along the axis of a `Toolbar`, the hit areas of its buttons fill the gap between them, in the toolbar and in a `ToolbarGroup`. The buttons keep their space, and the pointer meets no dead space between two buttons, as between two tabs. The space around a `ToolbarSeparator` is not a hit area. When a horizontal `Toolbar` wraps, it hides each `ToolbarSeparator` that starts or ends a row, and each row starts at the edge of the toolbar. With `overflow="more"`, a plain horizontal `Toolbar` is always one row. The items that the row cannot hold wait behind a More button at the end of the row, from the last item back. A press on More shows them after a Back button, in the same row, and Back or Escape shows the page before. More and Back are a right and a left chevron. CSS fits the row, so the server paints the fit. The toolbar makes each item that is not on the row `inert`. Give the items the height of a bare icon button, which is the height of More and Back.

## Overlays

`dialog` · `drawer` · `sheet` · `popover` · `tooltip` · `confirm` · `alert` · `banner` · `toast` · `lightbox`

> A hover `Tooltip` stays open while the pointer moves onto its content. The reader can thus rest on the text (WCAG 2.2 SC 1.4.13). Escape closes it. `interactive` only lets the content hold controls. While the content is open, the trigger has `data-tooltip-open`. The content portals out of the host of the trigger. A host that shows on hover reads the attribute and stays while the pointer is on the content.

> The panel of a `Tooltip` describes its trigger, and its id joins the own `aria-describedby` of the trigger and of the child. A key of `undefined` is only the absence of an own id. `echo` marks a panel that repeats the text of the trigger, such as the full text of a truncated label. Such a panel does not describe the trigger, so a screen reader does not read the text two times. The `tooltip` content `true` sets it.

> A component that a tooltip can describe takes the one `tooltip` prop (`TooltipProp`). It takes content, or a `TooltipOptions` object with the content and the options of `Tooltip`, such as `{ content: true, placement: 'right' }`. `true` shows the accessible name of the trigger and adds no description. The panel reads the name from the trigger node, so it follows a change of the name. A trigger with no name shows no panel. Other content describes the trigger, and its id joins the `aria-describedby` of the trigger, such as the instruction of a `HoldButton`. The controls take it: `Button`, `CopyButton`, `HoldButton`, `IconButton`, `Link`, `PaginationPage`, `PaginationPrevious`, `PaginationNext`, `SegmentItem`, and `Tab`. The display leaves take it too: `Avatar`, `Badge`, `Icon`, `Kbd`, `Swatch`, and `TimeAgo`. A leaf with no `href` takes no focus, so its tooltip opens on a pointer hover only. Its content must not be the only copy of a fact. A form control takes no tooltip, because the description of its field is its help text. `Tooltip` with a `content` key is the shorthand of the prop. `<Tooltip content={tooltip}>` puts the tooltip around its child element, or gives the child alone. Thus a component of an app can take the prop too. `tooltip-prop-boundary.test.ts` holds the rule: no other props type declares a `tooltip` prop or a sibling prop such as `tooltipPlacement`.

> A `TooltipGroup` makes its tooltips act as one set. The first tooltip waits for its `delay`. While a tooltip of the group is open, and for 300 ms after it closes, the next tooltip opens at once with no animation. The open tooltip then closes at once. Each `Toolbar` is a group.

> `useConfirm()` asks a question in the one `Confirm` that `UIProvider` mounts. Use `Confirm` for a message with custom children. When the dialog closes, the focus goes back to the control that asked. When that control is gone, as after a delete of its row, the focus goes into its nearest ancestor that is still in the page. Set `returnFocusTo` to choose the target.

> `UIProvider` mounts one `ToastProvider` and its viewport, so `useToast()` works anywhere under it with no setup. A `toast()` call with the `id` of a live toast replaces that toast in place, and its countdown starts again. A screen reader speaks the new text.

> While a toast shows, the `Toast` viewport is a `region` landmark with the name "Notifications". F8 moves focus to the first control of the newest toast that has one, and that focus pauses auto-dismiss. A toast with `actions` and no `duration` stays until the reader closes it (WCAG 2.2.1). A modal overlay does not hide the viewport from a screen reader, so a toast that comes while a `Dialog` is open is spoken.

> `dialog`, `drawer`, and `sheet` have the root-and-parts shape of `popover`: a root such as `Dialog`, a `DialogTrigger`, and a `DialogPanel`. A panel with a `container` seals only that element and has no `aria-modal`. A `Body` that scrolls is a tab stop.

> A `DialogPanel`, a `DrawerPanel`, or a `SheetPanel` has no `glass` prop. It follows the Surfaces setting of the reader: flat by default, glass when the reader picks Glass in `AppearanceSettings`. A `<GlassProvider>` does not change it. `CommandPalette` and `Confirm` follow the same setting. The phone sheet of a `Menu` or a `DatePicker` takes the glass of the popover that it replaces. It is also glass when the reader picks Glass.

> A `closable` `DialogHeader`, `DrawerHeader`, or `SheetHeader` puts an X close at the end of the line of the title. The X has the label "Close" in the language of the reader. An app does not build the X by hand (`panel-close-boundary.test.ts`). A panel with the X usually takes `footer={null}`, so it shows no second Close.

> A `DialogPanel` or a `DrawerPanel` with `height="fit"` travels to each new height of its content. On the bottom edge, it goes up to the top edge of the screen when its content asks for that much. The default `auto` changes the height in one step and stops at 85% of the screen.

> A `Lightbox` with `thumbnails` shows a row of thumbnails in place of the step pill. The row sits at the bottom edge of the viewer, so it stays in place when a photo of another height shows. `thumbnails` takes `true` or a `LightboxThumbnailsOptions` object. Its `scrub` option is on by default. A press that travels along the row then shows the photo of each thumbnail that the pointer comes to. The photo shows at once, with no slide. The row does not follow the current thumbnail during a scrub, and it centers that thumbnail when the scrub ends. The row takes each touch, so a finger scrubs it. `{ scrub: false }` lets a finger scroll the row. `controls` and `closable` also take `true` or an object. A `LightboxControlsOptions` object turns off the swipe along the pill (`swipe`) and gives the names of the step buttons (`previousLabel`, `nextLabel`). A `LightboxClosableOptions` object gives the name of the close button (`label`).

## Data display

`table` · `pivot-table` · `list` · `listbox` · `tree` · `json-tree` · `pagination` · `description-list` · `timeline` · `stat` · `sparkline` · `odometer` · `date-time` · `time-ago` · `status` · `swatch` · `badge` · `avatar` · `kbd` · `code`

> `date-time` uses the `timeZone` of its `format`, else of the provider, else the zone of the reader. It shows a skeleton until hydration, also with a set zone. The date data of the server and of the browser give different text for some formats. The skeleton holds the date in UTC in the shape of English text, without `Intl`, so it has about the size of the date. A page that must paint a date in its first frame writes it on the server with `formatDateText` from `ui/server`. The `DateText` is then the `value` of `date-time`.

> A `list` loads its drag code only when it has `onReorder`. When the code arrives, the rows mount again. The focus stays on the same control of its row. Each step of a keyboard lift calls `onReorder`, and Enter keeps the moves. Escape puts the item back: it calls `onReorder` with the order from the start of the lift. Each row also gets a `ListItemMenu`, a Move button after the `suffix`. Its menu moves the row one place or to an end of the list. It is the path with one pointer and no drag (WCAG 2.2 SC 2.5.7). Under `handle={false}`, each item places its own `ListHandle` and `ListItemMenu`. The `bare` variant has no row padding and no dividers, for rows of form controls. A horizontal `list` stays on one row, which scrolls when it is wider than its parent.

> A line of text that truncates shows its full text in a tooltip (WCAG 1.4.10). A hover of its control and a keyboard focus of the control open the tooltip. The control is the row of a `list` (its `ListLabel` and its `ListDescription`), the row of a `tree`, or the chip of a `tag-input`. The text is already in the name or the content of the control, so the tooltip adds no description.

> `CodeBlock` highlights with Shiki in a module worker. A Vite app must set `worker.format` to `'es'`. A server render that waits for Suspense, such as `prerender`, highlights the block in the render, so the first paint shows the highlighted block.

## Layout & surfaces

`group` · `card` · `aspect-ratio` · `resizable` · `collapse` · `accordion` · `segment` · `placeholder`

> A double-click on a `ResizableHandle` moves it back to where the default sizes of its two panels put it. When the second press of the double-click drags, the drag stays.

> A `Segment` with no `TabContents` and no `TabContent` picks a value, so it is a `radiogroup` of `radio` items. An arrow key moves the focus and selects the item. A `Segment` with panels keeps the tab roles. A `Segment` with `activation="manual"` also keeps the tab roles: an arrow key moves only the focus, and Enter or Space selects the item. Use it when a pick shows a different view or writes the address. A `SegmentItem` takes `aria-label` where its visible label is short, such as "H1" for "Heading 1". A `Segment` in a `Toolbar` keeps its own Tab stop and its own arrow keys. An arrow key from a control before it moves the focus into it.

> For a custom trigger or panel in an `AccordionItem`, use `useAccordionItem` from `accordion`. It gives the open state, `toggle`, and the ARIA props of the trigger and the panel. A custom trigger that spreads `triggerProps` takes part in the arrow keys of the accordion.

> A `Card` sets the default text color, so its content reads the same in the muted body of a dialog or a drawer. A `Card` that is a link takes the focus ring of a control. In a flex row or a grid track, a `Card` is at least as wide as its widest word. A `Stat` value in it stays on one line. Give the card `min-w-0` to let it become narrower.

## Typography

`heading` · `text` · `shiny-text` · `icon` · `markdown`

> An `Icon` with `mirror` flips in a right-to-left layout. Set it on a glyph that points along the line, such as a next or previous chevron. `IconButton` takes `mirror` too, and passes it to each of its icons.

> `Markdown` takes `ranges` and `renderRange` to draw a slot over a range of its source, such as an anchor on a phrase. A range gives two offsets into the source and the `quote` between them. It draws only while the quote matches, so a range stays correct while its text streams in. A range in one block that holds each bold that it touches whole, such as `**4** to **14**`, draws as one piece around the bold. A range that ends inside bold, holds a link, or crosses a block boundary draws as more than one piece. A piece does not go into a link or a fenced code block. `useMarkdownRangeText` gives the text of all the pieces of a range, and the text of each link in the range. Call it in a component that `renderRange` draws. A control on piece 0 then takes the whole phrase as its name.

## Feedback

`loading` · `progress`

> A `ProgressBar` with `segments` draws parts of one whole, such as the seats of each party, from the inline start or the inline end. A bar of two or more segments is a `role="img"` with a description of each part. `marks` draw lines across the bar, such as a majority, with an optional label above the track. `steps` divides the track into equal steps, with 2 px between each two. A bar with segments takes no steps, and an indeterminate bar shows none.
>
> A `ProgressGauge` with `steps` divides its ring into equal arcs, with a gap between each two and the first gap at the top. On the bar and the gauge, `steps` takes a count or a `ProgressStepConfig`, which also gives the shape of the steps: `flat` or `rounded`. Each step has its own fill, and the steps fill one after another at a constant pace. The fill does not snap to a step. With `max` equal to the count, each whole value fills whole steps.

## Domain & specialized

`pdf-viewer`

> `PdfViewer` gives pdf.js a URL for each file that pdf.js loads at run time: the wasm decoders, the standard fonts, and the CMaps. A new version of `pdfjs-dist` can add, remove, or rename such a file. [`pdf-viewer-binary-data-boundary.test.ts`](../src/__tests__/boundary/pdf-viewer-binary-data-boundary.test.ts) holds the map equal to the package.

> `PdfViewer` reserves a page of `pageSize`, a `PdfViewerPageSize` in points, until it knows the size of the page. The default is US Letter. The server cannot read the size from the file. A consumer that knows the size of its documents gives it. The first paint then has the box of the opened document.

> `fitToWidth` adds a Fit to width button to the toolbar of `PdfViewer`, after Reset zoom. A press sets the zoom to 100% and makes the page as wide as the viewport. The height of the viewer does not change. Reset zoom sets the fit of `fit` again.

> `PdfViewer` searches the OCR text that `data` gives, as `PdfViewerTextItem` runs. The toolbar then has a Search control. `search` turns it off, or sets the color of the matches and the page turn, through `PdfViewerSearchOptions`.

> The page of `PdfViewer` is an image, so the text of the page on screen follows it as visually hidden text, for a screen reader. The text comes from the runs of `data` on that page. A page with no run in `data` takes the text that pdf.js reads off a `src` document. A scan with no `data` has no text.

> `PdfViewer` shows its toolbar while a `src` opens, after the document opens with a page, and after a load that failed. A failure keeps the layout of the viewer. The toolbar stays with its controls disabled, and no toggle shows as pressed. The rail says "No pages" in place of the tiles. The frame of the page shows why the load failed, with a Try again button. A document with no page shows the message of the pane and no toolbar. A visually hidden status says "Loading PDF" while a `src` opens. When the document is ready, it says "Page X of Y", and again on each page turn. A failed load speaks through its alert.

> The thumbnail rail of `PdfViewer` opens 240px wide. A splitter named "Resize thumbnails" on its end edge resizes it from 160px to 320px, by a drag or by the arrow keys. A double-click sets 240px again, unless its second press dragged. The rail is one Tab stop on the current page, and the arrow keys move between the pages. A `src` document renders each thumbnail for the widest rail, so a thumbnail is sharp at each width.

> Escape closes the `magnifier` lens of `PdfViewer` wherever the focus is (WCAG 1.4.13), and the pointer does not have to move. The next move of the pointer starts the dwell again.

## Loading skeletons

A unit that can load late exports a `<Name>Skeleton` from its own entry point. The skeleton is a static leaf, so a Suspense fallback or a `loading.tsx` can render it on the server. It has the box of the real component and takes the same `size`, `level`, or `orientation`. `ColorPanelSkeleton` also takes the `alpha` and the `swatches` of its panel.

`AccordionSkeleton` · `AvatarSkeleton` · `BadgeSkeleton` · `BreadcrumbSkeleton` · `ButtonSkeleton` · `CalendarSkeleton` · `CheckboxSkeleton` · `ColorPanelSkeleton` · `ControlSkeleton` · `DescriptionListSkeleton` · `HeadingSkeleton` · `IconButtonSkeleton` · `ListSkeleton` · `NavSkeleton` · `PaginationSkeleton` · `ProgressBarSkeleton` · `ProgressGaugeSkeleton` · `RadioSkeleton` · `RatingSkeleton` · `SegmentSkeleton` · `ShinyTextSkeleton` · `SidebarSkeleton` · `SliderSkeleton` · `SparklineSkeleton` · `StatDeltaSkeleton` · `StatDescriptionSkeleton` · `StatLabelSkeleton` · `StatSkeleton` · `StatValueSkeleton` · `StepperSkeleton` · `SwitchSkeleton` · `TabListSkeleton` · `TextareaSkeleton` · `TextSkeleton` · `TimelineSkeleton` · `TreeSkeleton`

> `ControlSkeleton` stands in for each control in a `ControlFrame`, such as `input`, `select`, and `combobox`. Pair a skeleton with `Reveal` ([`PRIMITIVES.md`](PRIMITIVES.md)). Each skeleton is gray by default. The `skeleton` prop of `Reveal` with `halo` rings each skeleton in the fallback in a line of spectrum that turns. The `variant` prop of `Placeholder` sets the fill of one shape. The `chart`, `chat`, `form`, `kanban`, `map`, and `wysiwyg` modules export `ChartSkeleton`, `ChatTranscriptSkeleton`, `FormFiltersSkeleton`, `KanbanCardSkeleton`, `MapSkeleton`, and `WysiwygSkeleton` ([`MODULES.md`](MODULES.md)).

---

**See also:** [`HOOKS.md`](HOOKS.md) · [`PRIMITIVES.md`](PRIMITIVES.md) · [`PROVIDERS.md`](PROVIDERS.md) · [`RECIPES.md`](RECIPES.md) · [`../REFERENCE.md`](../REFERENCE.md). Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
