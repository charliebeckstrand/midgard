---
paths:
  - "**/*.{ts,tsx,mts,cts}"
---

## 8. Naming

This file is §8 of [CONVENTIONS.md](../../../CONVENTIONS.md). Keep the number of each clause, because other files cite it.

8.1 kebab-case files/directories; PascalCase components; `useCamelCase` hooks (`use-*.ts`); PascalCase types with a contextual suffix (`<Component>Props`, `<Thing>Option`, `<Feature>State`). Biome's `useFilenamingConvention` pins the file names. The option, parameter, and result types of a hook take no `Use` prefix: `TagInputOptions`, not `UseTagInputOptions`. The [`no-use-prefixed-type-name`](../../../.biome/plugins/no-use-prefixed-type-name.grit) Biome plugin holds the rule in `ui`.

8.2 Feature folders mirror their route segment. Co-located helpers carry intent-revealing suffixes: `<feature>-api.ts`, `types.ts`, `constants.ts`, `utilities.ts`.

8.3 A provider takes its name from what it holds. `<Unit>Provider` holds the full state of one unit, as `ToastProvider` does. `<Unit><Thing>Provider` registers one kind of thing for a unit, as `ChatEmbedProvider` and `DashboardWidgetProvider` do. A registry takes its props from a `<Unit><Thing>Registry` type in the `types.ts` of the unit. A provider that serves one unit stays in the directory of that unit. `ui/providers/*` holds only the providers that many unrelated components read. A context and its value type take the name of the component that provides them, not of the module, as `GridHeadContextValue` does for `GridHead` (#3450).

8.4 A binding takes a full word, as short as its meaning allows. The repository has one form for each common binding. Use `event` for an event, `error` for a caught error, and `index` for a position in a list. Use `prev` and `next` for the values before and after a change. Use `el` for an element with no more specific role, and the role name where one exists (`trigger`, `row`). Use `i` and `j` only for a plain `for` counter, and `ctx` only for a canvas or test context.

A name does not repeat what its scope already says. In `use-scroll-lock.ts`, write `prevOverflow`, not `scrollLockPreviousOverflow`. A file-private function in `use-grid-fill-handle.ts` is `createHandle`, not `createGridFillHandle`. [`name-scope-boundary.test.ts`](../../../packages/ui/src/__tests__/boundary/name-scope-boundary.test.ts) finds a file-private function that repeats two or more words of its file name. Drop `resolved`, `current`, and `internal` unless a sibling binding needs the word to tell two values apart. Name a binding for what it holds: a response envelope is `body`, not the name of a field in it.

A handler that fills an `onX` key by shorthand keeps the name `onX`. A handler that a prop takes by name is `handleX`, unless a name that says what it does is clearer, such as `closeOnLeave`.

Split a declaration that does more than one thing into named steps. A nested ternary is one such declaration. A condition that changes between `&&` and `||` two times, such as `a && (b || (c && d))`, is another: give its inner group a name. A condition that changes one time, such as `a && (b || c)`, stays as it is. Keep the order of evaluation. §4.8 gives the gate for a nested ternary. The [`no-twice-mixed-condition`](../../../.biome/plugins/no-twice-mixed-condition.grit) Biome plugin gives the gate for a mixed condition.

The [`no-abbreviated-binding`](../../../.biome/plugins/no-abbreviated-binding.grit) Biome plugin holds the clipped forms (`e`, `err`, `idx`, `cb`, and the rest of its list). Where a name follows a series or a payload key that the code does not own, suppress the diagnostic and give the reason.

8.5 A function name tells what the function gives or what it does.

A query gives a value and has no other effect. Give it the name of its value, as `Object.keys` and `Math.max` do: `chatBranches(tree)`, `embedCount(content)`, and `linearScale(options)`. The call then reads as the value. A variable and a data name are also nouns.

A command has an effect, so its name starts with a verb. A command writes state, the DOM, or storage. It can also read an outside source, start a timer, or add a listener.

A verb tells one kind of work:

- `create` makes an object that keeps state, as a store or a registry does.
- `get` reads a value by its key, as `Map.get` does.
- `read` reads the DOM, a file, or raw input.
- `measure` reads the geometry of an element.
- `describe` names a DOM node.
- `find` searches, and can find nothing.
- `resolve` selects the value that applies from options and defaults.
- `parse` splits raw input.
- `format` makes text.
- `build` makes a structure.
- `to` changes a value into a different form, as `toString` does.

A query takes one of these verbs only when its noun does not tell that work.

The prefixes `is`, `has`, and `same` are for a function that gives a boolean. `same` compares two values, as `sameDay` does. Do not use these prefixes for a function that gives a different type. A boolean query can also start with a modal word, as `canSubmitDraft` and `willThin` do.

The prefix `in` names a place. A predicate with `in` tells if a node is inside the place, as `inGrid` does. A function with `in` can also put a value in a context, as `inEnglish(element)` does.

In one file, the functions that do the same kind of work take the same form. In the grid menu file, each function that gives menu items is a noun, as `sortMenuItems` and `columnMenuItems` are.

A test fixture starts with `make`, as `makeQueryTree` does.

Do not add a verb to a clear query, and do not remove a verb only to make a noun.

Do not write `isSameDay`, `isInGrid`, or `valuesEqual`. The [`no-alternate-predicate-binding`](../../../.biome/plugins/no-alternate-predicate-binding.grit) Biome plugin finds these forms.

A boolean value takes no `is` when its word is an adjective, as a prop does: `transposed`, `controlled`, `empty`. The bare word must be free in the scope. Keep `is` for a noun (`isArray`) and for a word that is taken (`isDisabled` beside the `disabled` prop, in `stepper-step.tsx`). Keep a name that a library gives (`isDragging`). Do not make up a weaker word only to drop `is`. Rename a name only when the new name is clearer.

Do not end a name with `Of`, as `rowOf` does. A query takes the name of its value, so the preposition adds nothing, and a command names its work with a verb. A lookup table is not a function. Give it the name of its value and of its key, as `sectionByPath` does. A type also does not end with `Of`. A type does not get data, so it does not start with a verb. Give it the shortest noun for the type that it gives, as `Root` does.

Use the shortest name that still tells what the function does (§8.4). A name does not repeat what its file tells, so the column sizer reads its environment with `readEnv`, not `readSizerEnv`. An export keeps a word only when an importer needs that word to tell the export from a different name, as `resolveStackMode` and `resolveStackAxis` do. The [`no-of-suffixed-binding`](../../../.biome/plugins/no-of-suffixed-binding.grit) Biome plugin finds an `Of` suffix on a value or a type in the apps and the packages.

8.6 A recipe object puts the members of one concept under one key. Write `mark.stagger = { span, delay }`, and read `mark.stagger.delay(index, count)`. Do not write `mark.staggerDelay` and `mark.staggerSpan`.
