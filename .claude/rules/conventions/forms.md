---
paths:
  - "packages/ui/src/{components,modules,primitives}/**"
  - "apps/*/{app,src}/**"
  - "packages/shared/src/**"
---

## 7. Forms

7.1 Forms compose `ui/modules/form`, which owns form state and takes optional schema resolvers.
The bindable controls read a form through `primitives/form`, so a component never imports the module.
While a `Form` submits, it locks its fields and buttons; a `Button` that must stay live takes `lockable={false}`.
A part outside the module writes a field only through the setter of `useFormField` (`form-write-boundary.test.ts`).

7.2 Bindable controls take `name` to bind their value to the enclosing form field.
Give the `name` and `required` to the `Field`, which hands them to its control and shows the error of the form field.
Add a `Message` only to place that error or to change it.
Give the `name` to the control only where no `Field` holds it alone, such as in a `Control` or a `CheckboxField`.
Resolution order: an explicit `value` or `checked` prop, then the bound field, then internal state.
`Form.defaultValues` is the one source of defaults for a bound field.
A new bindable control resolves its name with `useControlName`, and composes `useFormValue`, `useInputValue`, or `useFormToggle`, never a bespoke branch.
A composite that binds the name itself renders an inner control with no `name` in `ControlUnnamed`.

7.3 In value props, `undefined` leaves the control uncontrolled, and `null` keeps it controlled with no value.
A control on `useControllable` stays controlled after its first value, and its change handler fires only for a change.
