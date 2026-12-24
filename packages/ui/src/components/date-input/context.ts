'use client'

import { useReducer } from 'react'
import { createContext } from '../../core/create-context'

/**
 * Carries a reset count to the {@link DateInput} in a picker. A change of the
 * count drops the typed text of the DateInput, also when the value stays. The
 * barrel does not export this context.
 *
 * @internal
 */
export const [DateInputResetContext, useDateInputResetContext] = createContext<number>(
	'DateInputReset',
	{ default: 0 },
)

/**
 * Carries the form field of a picker to the {@link DateInput} in it, which gets
 * no `name`. The DateInput reports text that it cannot read under that field.
 *
 * @internal
 */
export const [DateInputNameContext, useDateInputNameContext] = createContext<string | undefined>(
	'DateInputName',
	{ default: undefined },
)

/**
 * Counts the resets of the field of a picker for the {@link DateInput} in it.
 *
 * @remarks
 * Give `onReset` to the Form binding of the picker, and provide `resets`
 * through {@link DateInputResetContext}. Thus only a reset of the value of the
 * picker drops the typed text: a reset of the Form that binds the field. A
 * `value` prop gives the value to the parent, so a reset of the Form is then
 * not a reset of the field. The count adds the count of an enclosing picker,
 * so the Start and End fields of the relative picker follow its resets.
 * @returns `[resets, onReset]`.
 * @internal
 */
export function useDateInputResetScope(): [resets: number, onReset: () => void] {
	const inherited = useDateInputResetContext()

	const [own, onReset] = useReducer((count: number) => count + 1, 0)

	return [inherited + own, onReset]
}
