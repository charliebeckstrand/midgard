'use client'

import type { ComponentProps } from 'react'
import { useMemo } from 'react'
import { ToggleGroup } from '../../primitives/toggle/toggle-group'
import { useControl } from '../control/context'
import { useControlProps } from '../control/use-control-props'
import { CheckboxGroupContext } from './context'

/**
 * Props for {@link CheckboxGroup}. Give the group a name: the Label of an
 * enclosing `<Field>`, an `aria-label`, or an `aria-labelledby`.
 */
// An enclosing `<fieldset>`'s `<legend>` does not name a `group` div.
export type CheckboxGroupProps = ComponentProps<'div'>

/**
 * Group layout container for a set of related {@link CheckboxField} controls,
 * rendered as a `role="group"`. Give it a name: the Label of an enclosing
 * `<Field>`, an `aria-label`, or an `aria-labelledby`. An enclosing
 * `<fieldset>` legend does not name the group.
 *
 * @remarks Layout and ARIA role only; it adds no roving-focus or arrow-key
 * handling. Each checkbox stays its own Tab stop.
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
export function CheckboxGroup({
	id,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	...props
}: CheckboxGroupProps) {
	const fieldId = useControl()?.id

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

	const group = useMemo(() => ({ fieldId }), [fieldId])

	// Consumer props spread first; the id, the group role, the name, and the
	// description after them take precedence.
	return (
		<CheckboxGroupContext value={group}>
			<ToggleGroup
				{...props}
				id={resolvedId}
				role="group"
				aria-labelledby={resolvedLabelledBy}
				aria-describedby={resolvedDescribedBy}
			/>
		</CheckboxGroupContext>
	)
}
