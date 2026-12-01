---
paths:
  - "packages/ui/src/{components,modules,primitives}/**"
  - "apps/*/{app,src}/**"
  - "packages/shared/src/**"
---

## 7. Forms

This file is §7 of [CONVENTIONS.md](../../../CONVENTIONS.md). Keep the number of each clause, because other files cite it.

7.1 Forms compose `ui/modules/form`, which owns form state via `useSyncExternalStore` and accepts optional schema resolvers for validation. `form` is a module. Its filter bar, `FormFilters`, binds controls in the same way.

The bindable controls read a form through `primitives/form`, an internal contract below the components. `Form` and `FormFilters` each provide the contract, and the barrel of the module re-exports its public hooks. Thus a component never imports the module. While a `Form` submits, it locks its parts. It sets the submit lock of Control for its own fields (`ControlSubmitLock`). `useControlLock` gives that lock or the lock of a `ControlScope`, such as a read-only `Fieldset`, which knows nothing about forms. A scope ORs its lock with the scope around it. The Control cascade (`useControlProps`, `useControlFieldContext`) makes each field read-only, and each `Button` is inert but keeps the focus. A `Button` that must stay live takes `lockable={false}`. A drag surface reads the lock as it reads `disabled`. Its grip and its keys start no move, and a drag that runs when the lock arrives ends as a cancel and commits nothing new. This holds in `Kanban`, `Dashboard`, `Grid`, `List`, and `QueryBuilder`. The setter of `useFormField` reads the same lock at the field, refuses a write, and returns `false`. A part outside the module writes a field only through that setter, and `form-write-boundary.test.ts` holds the rule.

7.2 Bindable controls take `name` to bind their value to the enclosing form field. Resolution order on every control: an explicit `value`/`checked` prop wins, then the bound field, then internal (uncontrolled) state. Consumer change handlers fire in every mode. A bound field ignores the control's `defaultValue`/`defaultChecked`; `Form.defaultValues` is the single source of truth. The cascade lives in `useFormValue` (value-typed controls), `useInputValue` (Input, Textarea), and `useFormToggle` (Checkbox, Switch): new bindable controls compose one of these, never a bespoke branch. `useFormValue` and `useFormToggle` live in `primitives/form`.

7.3 In value props, `undefined` leaves the control uncontrolled; `null` keeps it controlled with no current value. A control on `useControllable` stays controlled after its first value, and a later `undefined` reads as `null`. Its change handler fires only for a change.
