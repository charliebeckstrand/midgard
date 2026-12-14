---
paths:
  - "packages/ui/src/{components,core,hooks,layouts,modules,plot,primitives,providers,recipes,server,structure,utilities}/**"
  - "packages/ui/src/__tests__/boundary/prop-vocabulary-boundary.test.ts"
---

## 4. TypeScript: props in `ui`

4.9 A prop takes the name that the table gives for its idea.
Use the name in each component that has the idea, and do not use the alias in the last column:

| Idea | Name | Not |
|---|---|---|
| The value of a control | `value`, `defaultValue`, `onValueChange` | `onChange` for a value callback |
| The open state of a disclosure | `open`, `defaultOpen`, `onOpenChange` | `isOpen` |
| A part that does not operate | `disabled` | `isDisabled` |
| A value that the reader cannot change | `readOnly` | `isReadOnly` |
| An action in progress | `loading` | `pending` |
| A close button on the part | `closable` | `dismissible` |
| The level of a heading | `level`, or `<part>Level` when the level belongs to a part, as the `titleLevel` of a FormErrorSummary, with the type `HeadingLevel` | A union `1 \| 2 \| 3 \| 4 \| 5 \| 6` written by hand |
| The semantic kind of a message | `severity`, with the type `AlertSeverity`, a union that adds to it, or a part of it, such as the validation `Severity` | A union with another kind for the same idea, such as `danger` |
| The density step | `size` (§4.4) | |
| The style of the part | `variant` | |
| The palette color | `color` | |
| The element that takes focus when an overlay opens | `initialFocus` | |
| The element that takes focus when the part closes | `returnFocusTo` | `finalFocus` |
| A change of a state that a key `x` holds | `onXChange`, as `hoverDate` and `onHoverDateChange`. With `defaultX`, the three keys share the name, as `activeHighlightId`, `defaultActiveHighlightId`, and `onActiveHighlightIdChange` | `onX`, as `onHoverDate`. A callback with another name beside `x` and `defaultX`, as `onActiveHighlightChange` |
| More than one open or selected part at once | `multiple`, a boolean that discriminates `value` | `type: 'single' \| 'multiple'` |
| Only the rows in view are rendered | `virtualize` | `virtual` |
| A time in milliseconds | A bare name: `delay`, `duration`, `timeout`, `interval`, `debounce` | A unit in the name, as `debounceMs` |
| The pointer or keyboard activation of an item | `on<Thing>Click`, as `onRowClick` and `onDayClick`. A keyboard activation is a DOM click too | `on<Thing>Press` |
| The close of an enclosing surface when an item acts | `closeOn<Event>`, default `true`: `closeOnAction`, `closeOnSelect`, `closeOnClick` | `preventClose` |
| A function that makes the text of a number | `formatValue`, as on Odometer and on TimeAgo, whose function gets the age in milliseconds | `format`, which holds a spec such as a token or `Intl` options |
| The grip that starts the drag of a part | `handle`, as on Drawer, Sheet, `GridColumnReorderOptions`, and a List with `onReorder` | `sortable` beside `onReorder`. A `sortable` with no `onReorder` lets a part sort by value and keeps its name, as `GridColumn.sortable` does |
| A feature that a consumer can switch on, switch off, or tune | One prop, `feature?: boolean \| <Owner><Feature>Options`, that the component reads through `resolveOption` | `<Options> \| false`. An options type that ends in `Config` or is a bare noun, such as `Crosshair`. A sibling prop that has an effect only while the feature is on, such as `clearLabel` beside `clearable` |

A feature prop reads through `resolveOption(value, defaults)`: `true` gives the defaults, `false` switches it off, and absent gives the default state.
A value that acts only while the feature is on goes in the options object, not in a sibling prop.
The name of an object that any prop takes does not end in `Config`, `Input`, or `Binding`.
A tooltip is one `tooltip` prop of `TooltipProp`, read through `resolveTooltip` (`tooltip-prop-boundary.test.ts`).

`prop-vocabulary-boundary.test.ts` holds each row that has an entry in the last column, except the `onChange` row, and the feature row.
