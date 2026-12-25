'use client'

import type { RefCallback } from 'react'
import { createContext } from '../../core/create-context'

/**
 * The value of a {@link CheckboxGroup} that holds one: the checked values, the
 * native name of the boxes, and the setter.
 *
 * @internal
 */
export type CheckboxGroupSelection = {
	/** The values of the checked boxes. */
	value: readonly unknown[]
	/** The native name of the boxes that follow the group and set no `name`. */
	name: string
	/** Adds `value` to the value of the group when `checked` is `true`, and else removes it. */
	toggle: (value: unknown, checked: boolean) => void
	/** Put on each box, so that a native reset of its form sets an uncontrolled group back to its `defaultValue`. */
	resetRef: RefCallback<HTMLInputElement>
}

/**
 * The state that the enclosing {@link CheckboxGroup} gives to each
 * {@link Checkbox}.
 *
 * @internal
 */
export type CheckboxGroupContextValue = {
	/**
	 * The id of the `<Control>` or `<Field>` above the group, when there is one.
	 * A checkbox whose nearest Control has this id is a bare checkbox of the
	 * group. It does not adopt that id or the description of that Control,
	 * because they are for the group and not for one checkbox.
	 */
	fieldId: string | undefined
	/** `true` when the bound field of the group has an error. A checkbox with no `invalid` of its own takes it. */
	invalid: boolean | undefined
	/**
	 * The value of the group, when it sets `value`, `defaultValue`,
	 * `onValueChange`, or `name`, or takes the name of its Field. A checkbox with a `value` and no `checked` is
	 * checked when the value of the group holds its `value`. When it is
	 * `undefined`, each checkbox keeps its own state.
	 */
	selection: CheckboxGroupSelection | undefined
}

/**
 * The state of the enclosing {@link CheckboxGroup}, or `undefined` outside a
 * group. A checkbox in a group does not take the `required` state of a
 * Control, because that state is for the group: a required group asks for one
 * checked box, and a native `required` on each box asks for each box.
 *
 * @internal
 */
export const [CheckboxGroupContext, useCheckboxGroup] = createContext<
	CheckboxGroupContextValue | undefined
>('CheckboxGroup', { default: undefined })
