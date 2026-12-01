---
paths:
  - "**/*.{ts,tsx,mts,cts}"
---

## 4. TypeScript

This file is §4 of [CONVENTIONS.md](../../../CONVENTIONS.md). Keep the number of each clause, because other files cite it.

4.1 In place of `any`, use `unknown` with narrowing, generics, or a precise type. Type external responses at the fetch boundary. Biome's `noExplicitAny` gates the first rule as an error.

4.2 Use `type` aliases for props and data shapes; never `interface`. Co-locate small ones, extract to `types.ts` once shared or large. An augmentation in `declare global` or `declare module` is the one exception, because only an `interface` merges. The [`no-interface`](../../../.biome/plugins/no-interface.grit) Biome plugin holds this rule.

4.3 `ComponentProps<'tag'>` is the only native-prop base. It carries `ref`, so a props type never declares a `ref` beside it. A component that does not forward the ref omits it (`Omit<ComponentProps<'div'>, 'ref'>`). A component that renders more than one element keeps an element-agnostic base, because the arms are not mutually assignable. An imperative handle declares `ref?: Ref<<Name>Handle>` after that omit. A component takes `ref` as a prop, never through `forwardRef`.

A barreled props type whose component renders an element takes the `ComponentProps<'tag'>` of that element, so a consumer can pass `id`, `aria-*`, `data-*`, and `ref`. A skeleton mirrors the explicit props of its real component, so it takes no base (§3.7). A component that renders no element of its own, such as a root that only provides context, takes no base.

Do not declare a key again when the base gives it. `Omit<ComponentProps<'div'>, 'className'> & { className?: string }` gives the same type as the base alone. When you declare a key that the base gives, change its type or its optionality. Or give it a doccomment that says what the key does in this component.

`props-base-boundary.test.ts` and Biome's `noReactForwardRef` gate the rule. The boundary test lists each exemption with its reason, and each component with two elements that keeps an element-agnostic base.

4.4 A variant axis reaches props from the recipe that declares it: `size?: ButtonVariants['size']`, `SkeletonProps<NonNullable<ButtonVariants['size']>>`. A `size` prop takes `ScaleStep` with the scale that its kata exports (§5.5). Never repeat an axis union in a second place; the `no-respelled-orientation` Biome plugin pins the orientation axis.

4.5 Props live beside the component that takes them. A barrel reaches a type at the module that declares it, never through a component that re-exports it. Every barreled component ships its `<Name>Props`.

4.6 A barrel names each symbol that it re-exports, once for each source module. A type rides the statement of its module with the inline `type` modifier (`export { Button, type ButtonProps } from './button'`). A module that exports only types takes `export type { … } from`. Never `export *`. `barrel-export-boundary.test.ts` and Biome's `noReExportAll` gate the rule.

4.7 A module constant that holds a fixed string, number, or regex takes `UPPER_SNAKE_CASE`, as `SEPARATOR` and `MINUS_SIGNS` do. A fixed `Set` takes it too. A recipe part, a cache, and a value that changes take `camelCase`. An object or an array table follows the form of its file. The [`no-camel-case-fixed-constant`](../../../.biome/plugins/no-camel-case-fixed-constant.grit) Biome plugin finds a fixed value with a `camelCase` name. The route segment config of Next.js keeps its names, as `instant` does.

4.8 Biome's `noExcessiveCognitiveComplexity` is an error in the source of `ui`, `apps`, `auth`, and `shared`. Tests and benchmarks are out of its reach. Split a function that breaks the rule. Do not suppress it. Biome's `noNestedTernary` is an error in each file of `ui`, the tests and benchmarks included (§8.4).

4.9 A prop takes the name that the table gives for its idea. Use the name in each component that has the idea, and do not use the alias in the last column:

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

- `true` gives the defaults, and `false` switches the feature off. An absent prop gives the default state of the feature, which the TSDoc states with `@defaultValue`.
- A value that has an effect only while the feature is on goes into the options object. It is not a sibling prop. Examples are a label, a tooltip flag, a swipe flag, and a detail function.
- One shorthand arm is permitted for the key that consumers set most, such as a legend placement (`legend="bottom"`) or the content of a `TooltipProp`.
- A component reads the prop through `resolveOption(value, defaults)` (`utilities/resolve-option.ts`). The function gives the merged options, or `null` when the feature is off. A component does not write its own `typeof x === 'object'` check. A prop with a shorthand arm first changes the shorthand into its options object, such as `'bottom'` into `{ placement: 'bottom' }`. That check of the shorthand is the only check of the type that the component writes. A `TooltipProp` reads through `resolveTooltip`, because a `ReactElement` is an object too.
- The opposite spelling `Options | false` (on by default) becomes `boolean | Options` with `@defaultValue true`.

`prop-vocabulary-boundary.test.ts` holds each row that has an entry in the last column, except the `onChange` row, because a native `onChange` is correct on an input. It also holds the feature row. Its `PENDING_OPTIONS` list names each current break with the pull request that removes it.
