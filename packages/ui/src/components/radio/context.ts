'use client'

import type { RefCallback } from 'react'
import { createContext } from '../../core/create-context'

/**
 * The value of a {@link RadioGroup} that holds one: the checked value, the
 * native grouping name of the radios, and the setter.
 *
 * @internal
 */
export type RadioGroupSelection = {
	/** The value of the checked radio, or `undefined` when no radio is checked. */
	value: unknown
	/** The native grouping name of the radios that follow the group and set no `name`. */
	name: string
	/** Checks the radio of `value`, and reports it to the group. */
	select: (value: unknown) => void
	/** Put on each radio, so that a native reset of its form sets an uncontrolled group back to its `defaultValue`. */
	resetRef: RefCallback<HTMLInputElement>
}

/**
 * The state that the enclosing {@link RadioGroup} gives to each {@link Radio}.
 *
 * @internal
 */
export type RadioGroupContextValue = {
	/**
	 * The read-only state of the group. When it is `true`, each radio in the
	 * group blocks the check. When it is `false`, the group sets
	 * `readOnly={false}`, and a radio with no `readOnly` of its own does not take
	 * it from a Control. When it is `undefined`, the group sets no `readOnly` or
	 * there is no group, and each radio resolves from its own Control.
	 */
	readOnly: boolean | undefined
	/**
	 * The `invalid` prop of the group. A radio with no `invalid` of its own takes
	 * it.
	 */
	invalid: boolean | undefined
	/**
	 * The id of the `<Control>` or `<Field>` above the group, when there is one.
	 * A radio whose nearest Control has this id is a bare radio of the group. It
	 * does not adopt that id or the description of that Control, because they
	 * are for the group and not for one radio.
	 */
	fieldId: string | undefined
	/**
	 * Whether the group opens the `MarkScope` of the discs of its radios. A
	 * radio outside a group opens a scope of its own.
	 */
	scoped: boolean
	/**
	 * The value of the group, when it sets `value`, `defaultValue`,
	 * `onValueChange`, or `name`, or takes the name of its Field. A radio with a `value` and no `checked` is checked
	 * when its `value` is the value of the group. When it is `undefined`, each
	 * radio keeps its own native state.
	 */
	selection: RadioGroupSelection | undefined
}

/**
 * The state of the enclosing {@link RadioGroup}. The `ControlContext` cannot
 * carry it. A group with no `<Control>` above it has no id to give, and a
 * radio adopts the id of that context.
 *
 * @internal
 */
export const [RadioGroupContext, useRadioGroup] = createContext<RadioGroupContextValue>(
	'RadioGroup',
	{
		default: {
			readOnly: undefined,
			invalid: undefined,
			fieldId: undefined,
			scoped: false,
			selection: undefined,
		},
	},
)
