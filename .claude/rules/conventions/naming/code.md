---
paths:
  - "**/*.{ts,tsx,mts,cts}"
---

## 8. Naming

8.1 kebab-case files and directories, PascalCase components and types, and `useCamelCase` hooks in `use-*.ts` (`useFilenamingConvention`).
A type takes a contextual suffix (`<Component>Props`, `<Thing>Option`), and a hook type takes no `Use` prefix (`no-use-prefixed-type-name`).
The value of `<Name>Context` is `<Name>ContextValue`, unless the type names a concept of its own, such as a store or a registry.
`<Unit>StateContext` holds `<Unit>State`, and `<Unit>ActionsContext` holds `<Unit>Actions`, such as `MenuState` and `MenuActions`.
This form applies only when the value is the state or the action functions of the unit.
The return type of a hook names the value that it gives, such as the `TouchHold` of `useTouchHold`.
The state and the actions of a unit are `<Unit>State`, such as the `FormFieldState` of `useFormField`, and props to spread are `<Name>Props`.
A type that ends in `Result` is the outcome of a function, such as `SubmitResult`, and never the return of a hook.
The hook that reads a context returns the context value.
The value that a read-only store gives to `useSyncExternalStore` is `<Owner>Snapshot`, from `getSnapshot` and `getServerSnapshot`.
The one argument of an `onX` callback is the noun of its event, such as the `PasswordStrengthChange` of `onStrengthChange`, and a second argument is `<Event>Detail`.

8.2 Feature folders mirror their route segment, and helpers beside them take suffixes that say their intent: `<feature>-api.ts`, `types.ts`, `constants.ts`, `utilities.ts`.

8.3 A provider takes its name from what it holds: `<Unit>Provider` for the state of one unit, `<Unit><Thing>Provider` for a registry.
A provider that serves one unit stays in its directory, and a context takes the name of the component that provides it (`context-name-boundary.test.ts`).

8.4 A binding takes a full word, as short as its meaning allows: `event`, `error`, `index`, `prev`, `next`, `el` (`no-abbreviated-binding`).
A name does not repeat what its scope already says (`name-scope-boundary.test.ts`).
A handler that a prop takes by name is `handleX`, or a name that says what it does.
Split a declaration that does more than one thing into named steps (`no-twice-mixed-condition`).
A nested ternary and a condition that mixes `&&` and `||` twice are such declarations.

8.5 A function name tells what the function gives or what it does.
A query that has no effect takes the name of its value, as `embedCount(content)` does.
A command starts with a verb that tells its kind of work: `create`, `get`, `read`, `measure`, `find`, `resolve`, `parse`, `format`, `build`, or `to`.
A boolean function starts with `is`, `has`, `same`, or a modal word such as `can`.
A boolean value that is an adjective takes no `is`.
A test fixture starts with `make`.
Do not end a name with `Of`; a lookup table is `<value>By<Key>` (`no-of-suffixed-binding`, `no-alternate-predicate-binding`).

8.6 A recipe object puts the members of one concept under one key, as `mark.stagger.delay`, not `mark.staggerDelay`.

8.7 Give a new name the form that this section and the nearby code already use for the same idea.
