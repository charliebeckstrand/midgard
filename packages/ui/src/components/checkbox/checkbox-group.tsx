'use client'

import type { ComponentProps } from 'react'
import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useFormValue } from '../../primitives/form/use-form-value'
import { ToggleGroup } from '../../primitives/toggle/toggle-group'
import { useControl } from '../control/context'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'
import { mergeOrder } from './checkbox-utilities'
import { CheckboxGroupContext } from './context'

/**
 * Props for {@link CheckboxGroup}. Give the group a name: the Label of an
 * enclosing `<Field>`, an `aria-label`, or an `aria-labelledby`.
 *
 * @remarks
 * The group holds the values of its checkboxes when it sets `value`,
 * `defaultValue`, `onValueChange`, or `name`.
 */
// An enclosing `<fieldset>`'s `<legend>` does not name a `group` div.
export type CheckboxGroupProps<T extends string | number = string> = {
	/**
	 * The values of the checked boxes. `undefined` leaves the group
	 * uncontrolled, and `null` keeps it controlled with no box checked
	 * (CONVENTIONS §7.3).
	 */
	value?: T[] | null
	/** The values of the boxes that are checked first, when the group is uncontrolled and not bound to a Form field. */
	defaultValue?: T[]
	/**
	 * Fires with the values of the checked boxes. A box that is checked again goes
	 * back to its place, and a new one goes last.
	 */
	onValueChange?: (value: T[]) => void
	/**
	 * Binds the values to the enclosing Form field of this name, as an array
	 * (CONVENTIONS §7.2). The boxes that follow the group and set no `name` take
	 * the id of the group as their native name.
	 */
	name?: string
} & Omit<ComponentProps<'div'>, 'defaultValue'>

/**
 * Group layout container for a set of related {@link CheckboxField} controls,
 * rendered as a `role="group"`. Give it a name: the Label of an enclosing
 * `<Field>`, an `aria-label`, or an `aria-labelledby`. An enclosing
 * `<fieldset>` legend does not name the group.
 *
 * The group holds the values of its checkboxes when it sets `value`,
 * `defaultValue`, `onValueChange`, or `name`. Then each checkbox with a
 * `value` and no `checked` follows the group. It is checked when the value of
 * the group holds its `value`. A toggle calls its `onChange`, and then adds the
 * `value` to the group or removes it. A value that comes back goes to the place
 * that it had, so a bound Form field is clean again. The group binds the Form field of
 * `name`. It marks the field touched on a toggle and on a blur. An error of
 * that field makes each box invalid. An uncontrolled group goes back to
 * `defaultValue` on a native form reset, and `onValueChange` reports it. A
 * group with none of these props holds no value, and each checkbox keeps its
 * own state.
 *
 * @remarks It adds no roving-focus or arrow-key handling. Each checkbox stays
 * its own Tab stop.
 *
 * In a `<Field>` or `<Control>`, the group takes the id of that wrapper, as
 * `RadioGroup` does. The Label of the wrapper names it through
 * `aria-labelledby`, ahead of the consumer ids. The description and the error
 * message of the wrapper join its own `aria-describedby`. Thus a refused submit of a form,
 * and a link of a `FormErrorSummary`, move the focus into the group.
 * A bare {@link Checkbox} of the group does not adopt the id, the label, or the description
 * of the wrapper, because the wrapper is for the group. The checkboxes still
 * take `disabled`, `readOnly`, and the validation state of the wrapper. They do
 * not take its `required` state: a required wrapper asks for a choice from the
 * group, and a native `required` on each box asks for each box. ARIA gives a
 * `group` no required state, so say it in the label of the group, and check the
 * rule in the validation of the form. A checkbox in the group is required only
 * through its own `required` prop.
 * @see {@link Checkbox}
 */
export function CheckboxGroup<T extends string | number = string>({
	value,
	defaultValue,
	onValueChange,
	name,
	id,
	onBlur,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	...props
}: CheckboxGroupProps<T>) {
	const fieldId = useControl()?.id

	const valued =
		value !== undefined ||
		defaultValue !== undefined ||
		onValueChange !== undefined ||
		name !== undefined

	const {
		value: current,
		resetRef,
		setValue,
		setTouched,
		invalid: boundInvalid,
	} = useFormValue<T[]>(name, {
		value,
		defaultValue,
		// The group always holds an array, so a clear reports an empty one.
		onValueChange: onValueChange && ((next) => onValueChange(next ?? [])),
	})

	const {
		id: resolvedId,
		'aria-labelledby': resolvedLabelledBy,
		'aria-describedby': resolvedDescribedBy,
	} = useControlProps({
		id,
		labelable: false,
		'aria-labelledby': ariaLabelledBy,
		'aria-describedby': ariaDescribedBy,
	})

	// The id of the group, and the native name of its boxes. It is the group's
	// own, and never the bound field's, as on RadioGroup.
	const scope = useControlScope(name, resolvedId)

	// Each value that the group held, in order. It gives a value that is checked
	// again its place back.
	const order = useRef<readonly T[]>([])

	useLayoutEffect(() => {
		order.current = mergeOrder(order.current, current ?? [])
	}, [current])

	const toggle = useCallback(
		(item: unknown, checked: boolean) => {
			setValue((previous = []) => {
				if (!checked) return previous.filter((entry) => !Object.is(entry, item))

				const known = mergeOrder(order.current, previous)

				const all = known.includes(item as T) ? known : [...known, item as T]

				return all.filter((entry) => Object.is(entry, item) || previous.includes(entry))
			})

			setTouched()
		},
		[setValue, setTouched],
	)

	const selection = useMemo(
		() => (valued ? { value: current ?? [], name: scope.id, toggle, resetRef } : undefined),
		[valued, current, scope.id, toggle, resetRef],
	)

	// An error of the bound field makes each box invalid. A `group` takes no
	// invalid state in ARIA, so the boxes carry it.
	const invalid = boundInvalid ? true : undefined

	const group = useMemo(() => ({ fieldId, invalid, selection }), [fieldId, invalid, selection])

	// The touched mark keeps the state of the field true, so a consumer `onBlur`
	// does not switch it off (CONVENTIONS §3.9).
	const handleBlur = composeEventHandlers(onBlur, () => setTouched(), {
		checkForDefaultPrevented: false,
	})

	// Consumer props spread first; the id, the group role, the name, and the
	// description after them take precedence.
	return (
		<CheckboxGroupContext value={group}>
			<ToggleGroup
				{...props}
				id={valued ? scope.id : resolvedId}
				role="group"
				aria-labelledby={resolvedLabelledBy}
				aria-describedby={resolvedDescribedBy}
				onBlur={handleBlur}
			/>
		</CheckboxGroupContext>
	)
}
