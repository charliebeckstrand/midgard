---
paths:
  - "**/*.{ts,tsx,mts,cts}"
---

## 4. TypeScript

The prop vocabulary of `ui` (§4.9) is in [`04-typescript-props.md`](04-typescript-props.md), for the source of `ui` only.

4.1 In place of `any`, use `unknown` with narrowing, generics, or a precise type.
Type external responses at the fetch boundary.
Biome's `noExplicitAny` gates the first rule as an error.

4.2 Use `type` aliases for props and data shapes; never `interface`.
Keep a type in the file that uses it.
A props type stays beside its component (§4.5), and the type of a context stays in `context.ts`.
Move any other type to `types.ts` when a second file imports it.
An augmentation in `declare global` or `declare module` is the one exception, because only an `interface` merges.
The [`no-interface`](../../../.biome/plugins/no-interface.grit) Biome plugin holds this rule.

4.3 `ComponentProps<'tag'>` is the only native-prop base.
It carries `ref`, so a props type never declares a `ref` beside it.
A component that does not forward the ref omits it (`Omit<ComponentProps<'div'>, 'ref'>`).
A component that renders more than one element keeps an element-agnostic base, because the arms are not mutually assignable.
An imperative handle declares `ref?: Ref<<Name>Handle>` after that omit.
A component takes `ref` as a prop, never through `forwardRef`.

A barreled props type whose component renders an element takes the `ComponentProps<'tag'>` of that element, so a consumer can pass `id`, `aria-*`, `data-*`, and `ref`.
A skeleton mirrors the explicit props of its real component, so it takes no base (§3.7).
A component that renders no element of its own, such as a root that only provides context, takes no base.

Do not declare a key again when the base gives it.
`Omit<ComponentProps<'div'>, 'className'> & { className?: string }` gives the same type as the base alone.
When you declare a key that the base gives, change its type or its optionality.
Or give it a doccomment that says what the key does in this component.

`props-base-boundary.test.ts` and Biome's `noReactForwardRef` gate the rule.
The boundary test lists each exemption with its reason, and each component with two elements that keeps an element-agnostic base.

4.4 A variant axis reaches props from the recipe that declares it: `size?: ButtonVariants['size']`, `SkeletonProps<NonNullable<ButtonVariants['size']>>`.
A `size` prop takes `ScaleStep` with the scale that its kata exports (§5.5).
Never repeat an axis union in a second place; the `no-respelled-orientation` Biome plugin pins the orientation axis.

4.5 Props live beside the component that takes them.
A barrel reaches a type at the module that declares it, never through a component that re-exports it.
Every barreled component ships its `<Name>Props`.

4.6 A barrel names each symbol that it re-exports, once for each source module.
A type rides the statement of its module with the inline `type` modifier (`export { Button, type ButtonProps } from './button'`).
A module that exports only types takes `export type { … } from`.
Never `export *`.
`barrel-export-boundary.test.ts` and Biome's `noReExportAll` gate the rule.

4.7 A module constant that holds a fixed string, number, or regex takes `UPPER_SNAKE_CASE`, as `SEPARATOR` and `MINUS_SIGNS` do.
A fixed `Set` takes it too.
A recipe part, a cache, and a value that changes take `camelCase`.
An object or an array table follows the form of its file.
The [`no-camel-case-fixed-constant`](../../../.biome/plugins/no-camel-case-fixed-constant.grit) Biome plugin finds a fixed value with a `camelCase` name.
The route segment config of Next.js keeps its names, as `instant` does.

4.8 Biome's `noExcessiveCognitiveComplexity` is an error in the source of `ui`, `apps`, `auth`, and `shared`.
Tests and benchmarks are out of its reach.
Split a function that breaks the rule.
Biome's `noNestedTernary` is an error in each file of `ui`, the tests and benchmarks included (§8.4).
