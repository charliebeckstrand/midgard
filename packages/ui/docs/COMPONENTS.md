# Components

> **Quick-glance index of every `ui` component**, grouped by domain.
> The TSDoc of each component and its `<Name>Props` type, which the docs site shows, is the record of its behavior, props, and defaults.

Each component is its own entry point.
There is no root barrel:

```ts
import { Button } from 'ui/button'
import { Dialog } from 'ui/dialog'
```

Components split into a **static** (server-renderable) tier and a **client** tier; the boundary contract is in [`../REFERENCE.md`](../REFERENCE.md) §2.

## Inputs & form fields

`input` · `textarea` · `select` · `combobox` · `checkbox` · `radio` · `column-picker` · `switch` · `slider` · `rating` · `number-input` · `currency-input` · `credit-card-input` · `address-input` · `mask-input` · `date-input` · `date-picker` · `calendar` · `color` · `file-upload` · `search-input` · `tag-input` · `signature-pad` · `password-input` · `password-confirm` · `password-strength`

For phone numbers and postal codes, give `mask-input` the `phoneMask` or `zipcodeMask` preset.

For photos in an order that the reader sets, use `FileUploadGrid` from `file-upload`.
It takes picks, drops, and pastes, and the app uploads the files and gives the progress.

For an option that needs a sentence to tell what it means, use `RadioCard` from `radio`.
To put the cards or the radio fields in more than one column, give the `RadioGroup` the `columns` prop, not a `grid` class.

To bind a set of radios or checkboxes, give the `value` or the Form `name` to its `RadioGroup` or `CheckboxGroup`.
Then each radio or checkbox needs only its `value`.

`column-picker` selects rows of a tree in one column for each level.
`ColumnPickerLayout` sets it beside a summary panel, and `createCascadeSelection` gives the model where a selected parent covers its descendants.

> Each framed control, including each picker trigger, fills its container.
> The page or the form sets the width, for example with a column of `max-w-sm`.

## Form structure

`fieldset` · `control`

> `Form` and its filter bar are parts of the `form` module ([`MODULES.md`](MODULES.md)).

## Buttons & actions

`button` · `copy-button` · `hold-button` · `icon-button`

> For a copy control with a text label, use `useCopyButtonState` from `copy-button`.

## Navigation

`nav` · `sidebar` · `breadcrumb` · `menu` · `context-menu` · `tabs` · `toolbar` · `stepper` · `link` · `command-palette`

## Overlays

`dialog` · `drawer` · `sheet` · `popover` · `tooltip` · `confirm` · `alert` · `banner` · `toast` · `lightbox`

Use `<DrawerPanel dim="backdrop">` on a large page only for drawers that do not open the on-screen keyboard.
See `DrawerPanelProps` for reduced motion and stacks.

When CSS hides a `LightboxTrigger` at some screen widths, give `thumbnailMedia` the media query that shows it.
The browser then loads the thumbnail only at those widths.

To write the open photo of a `Lightbox` to the address, wait for `onOpenComplete` and `onCloseComplete`.
A step in the history during the flight makes the photo jump on a phone.

Give `Lightbox` the `details` prop (`LightboxDetails`) for content under a square photo.
A control can supply the thumbnail and take focus on close.
With no photo, index zero shows the fallback and the content.

In that content, `LightboxEdge` comes out from behind the photo, and `LightboxAside` is beside the photo or, on a narrow screen, under it.
Keep the aside in the render, because under the photo it always shows, and `useLightboxBeside` tells which of the two it is.
`actions` of `details` puts buttons for the photo beside the close button, and Tab reaches them first.

> A component that a tooltip can describe takes the one `tooltip` prop of `TooltipProp` from `tooltip`.
> `<Tooltip content={tooltip}>` lets a component of an app take the prop too.

## Data display

`table` · `pivot-table` · `list` · `listbox` · `tree` · `json-tree` · `pagination` · `description-list` · `timeline` · `stat` · `sparkline` · `odometer` · `date-time` · `time-ago` · `status` · `swatch` · `badge` · `avatar` · `kbd` · `code`

> `badge` also gives `BadgeRemovable`, a chip with a remove button, for a tag, a filter, or an attachment.
> `BadgeRemovableGroup` is the list of these chips: a row that wraps, with the touch gaps of a phone.

> `code/server` gives `CodeBlockServer`, a `CodeBlock` for a React Server Component.
> It highlights on the server, so the client loads no Shiki worker for it.

## Layout & surfaces

`group` · `card` · `aspect-ratio` · `resizable` · `collapse` · `accordion` · `segment` · `placeholder`

> For a custom trigger or panel in an `AccordionItem`, use `useAccordionItem` from `accordion`.

## Typography

`heading` · `text` · `shiny-text` · `highlight` · `icon` · `markdown`

> `Highlight` lights each word of its `HighlightText` parts while an audio or a video speaks it, for a read-along.
> With a `HighlightSpeech`, the speech of the browser reads the parts, and each word that the engine reports lights.

## Feedback

`loading` · `progress`

## Domain & specialized

`audio` · `pdf-viewer`

> `Audio` plays an audio with a play button, a seek bar, and the time.
> It plays through Web Audio, so its time is the time that the reader hears.
> Its ref is the `AudioPlayback`, which the `media` of a `Highlight` can take.

## Loading skeletons

A unit that can load late exports a `<Name>Skeleton` from its own entry point.
The skeleton is a static leaf with the box of the real component, and it takes the same `size`, `level`, or `orientation`.

`AccordionSkeleton` · `AvatarSkeleton` · `BadgeSkeleton` · `BreadcrumbSkeleton` · `ButtonSkeleton` · `CalendarSkeleton` · `CheckboxSkeleton` · `ColorPanelSkeleton` · `ControlSkeleton` · `DescriptionListSkeleton` · `HeadingSkeleton` · `IconButtonSkeleton` · `ListSkeleton` · `NavSkeleton` · `PaginationSkeleton` · `ProgressBarSkeleton` · `ProgressGaugeSkeleton` · `RadioSkeleton` · `RatingSkeleton` · `SegmentSkeleton` · `ShinyTextSkeleton` · `SidebarSkeleton` · `SliderSkeleton` · `SparklineSkeleton` · `StatDeltaSkeleton` · `StatDescriptionSkeleton` · `StatLabelSkeleton` · `StatSkeleton` · `StatValueSkeleton` · `StepperSkeleton` · `SwitchSkeleton` · `TabListSkeleton` · `TextareaSkeleton` · `TextSkeleton` · `TimelineSkeleton` · `TreeSkeleton`

> Pair a skeleton with `Reveal` ([`PRIMITIVES.md`](PRIMITIVES.md)).
> The `chart`, `chat`, `form`, `kanban`, `map`, and `wysiwyg` modules export skeletons of their own ([`MODULES.md`](MODULES.md)).

---

**See also:** [`HOOKS.md`](HOOKS.md) · [`PRIMITIVES.md`](PRIMITIVES.md) · [`PROVIDERS.md`](PROVIDERS.md) · [`RECIPES.md`](RECIPES.md) · [`../REFERENCE.md`](../REFERENCE.md).
Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
