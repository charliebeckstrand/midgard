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
| The level of a heading | `level`, or `<part>Level` when the level belongs to a part, as the `titleLevel` of a Dashboard, with the type `HeadingLevel` | A union `1 \| 2 \| 3 \| 4 \| 5 \| 6` written by hand |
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
| The grip that starts the drag of a part | `handle`, as on Drawer, Sheet, `GridReorderOptions`, and a List with `onReorder` | `sortable` beside `onReorder`. A `sortable` with no `onReorder` lets a part sort by value and keeps its name, as `GridColumn.sortable` does |
| A feature that a consumer can switch on, switch off, or tune | One prop, `feature?: boolean \| <Owner><Feature>Options`, that the component reads through `resolveOption` | `<Options> \| false`. An options type that ends in `Config` or is a bare noun, such as `Crosshair`. A sibling prop that has an effect only while the feature is on, such as `clearLabel` beside `clearable` |

A feature prop follows these rules:

- `true` gives the defaults, and `false` switches the feature off.
  An absent prop gives the default state of the feature, which the TSDoc states with `@defaultValue`.
- A value that has an effect only while the feature is on goes into the options object.
  It is not a sibling prop.
  Examples are a label, a tooltip flag, a swipe flag, and a detail function.
- One shorthand arm is permitted for the key that consumers set most, such as a legend placement (`legend="bottom"`) or the content of a `TooltipProp`.
- A component reads the prop through `resolveOption(value, defaults)` (`utilities/resolve-option.ts`).
  The function gives the merged options, or `null` when the feature is off.
  A component does not write its own `typeof x === 'object'` check.
  A prop with a shorthand arm first changes the shorthand into its options object, such as `'bottom'` into `{ placement: 'bottom' }`.
  That check of the shorthand is the only check of the type that the component writes.
  A `TooltipProp` reads through `resolveTooltip`, because a `ReactElement` is an object too.
  A component that a tooltip can describe takes the one `tooltip` prop of `TooltipProp`, and no sibling prop such as `tooltipPlacement`.
  `tooltip-prop-boundary.test.ts` holds the rule.
- The opposite spelling `Options | false` (on by default) becomes `boolean | Options` with `@defaultValue true`.

`prop-vocabulary-boundary.test.ts` holds each row that has an entry in the last column, except the `onChange` row, because a native `onChange` is correct on an input.
It also holds the feature row.
