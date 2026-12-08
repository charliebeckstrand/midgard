---
paths:
  - "**/*.{ts,tsx,mts,cts}"
---

## 4. TypeScript

The prop vocabulary of `ui` (§4.9) is in [`04-typescript-props.md`](04-typescript-props.md), for the source of `ui` only.

4.1 In place of `any`, use `unknown` with narrowing, generics, or a precise type (`noExplicitAny`).
Type external responses at the fetch boundary.

4.2 Use `type` aliases, never `interface`, except for an augmentation in `declare global` or `declare module` (`no-interface`).
Keep a type in the file that uses it, and move it to `types.ts` when a second file imports it.

4.3 `ComponentProps<'tag'>` is the only native-prop base, and it carries `ref`.
A component takes `ref` as a prop, never through `forwardRef`.
Do not declare a key again when the base gives it.
The exception is a key whose type changes, or whose doccomment tells what it does here.
`props-base-boundary.test.ts` and `noReactForwardRef` hold the rule, and the test lists the exemptions.

4.4 A variant axis reaches props from the recipe that declares it, as `size?: ButtonVariants['size']`.
A `size` prop takes `ScaleStep` (§5.5).
Never repeat an axis union in a second place (`no-respelled-orientation`).

4.5 Props live beside the component that takes them, and each barreled component ships its `<Name>Props`.

4.6 A barrel names each symbol that it re-exports, with the inline `type` modifier for a type, and never `export *` (`barrel-export-boundary.test.ts`, `noReExportAll`).

4.7 A module constant that holds a fixed string, number, regex, or `Set` takes `UPPER_SNAKE_CASE` (`no-camel-case-fixed-constant`).

4.8 Split a function that breaks `noExcessiveCognitiveComplexity` or `noNestedTernary` (§8.4).
