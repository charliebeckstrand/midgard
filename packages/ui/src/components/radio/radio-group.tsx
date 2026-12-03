'use client'

import { type ComponentProps, useMemo } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { ToggleGroup } from '../../primitives/toggle/toggle-group'
import { k as card, type RadioCardVariant } from '../../recipes/kata/radio-card'
import { useControl } from '../control/context'
import { useControlProps } from '../control/use-control-props'
import { RadioGroupContext } from './context'

/**
 * Props for {@link RadioGroup}. Give the group a name: the Label of an
 * enclosing `<Field>`, an `aria-label`, or an `aria-labelledby`.
 *
 * @remarks
 * RadioGroup carries no `name` binding, and neither does {@link Radio}. A radio
 * group is one value across N inputs, so the §7.2 per-control binding does not
 * apply. `name` on a {@link Radio} is the native grouping name that makes the
 * inputs one set. Bind the group's value through a {@link Field} instead.
 */
// An enclosing `<fieldset>`'s `<legend>` does not name a `radiogroup` div.
export type RadioGroupProps = {
	/**
	 * Keeps the selection of the group. A click, a Space press, or an arrow key
	 * does not check a radio, and `onChange` does not fire. The arrow keys still
	 * move the focus, and the checked radio submits its value. The group sets
	 * `aria-readonly`. When omitted, it takes the value of an enclosing
	 * `<Control>` or `<Field>`. An explicit value reaches each radio in the
	 * group, over a Control. `readOnly={false}` thus makes the radios of the
	 * group editable under a read-only Control. A locked scope, such as a
	 * read-only `<Fieldset>`, still wins.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Sets the invalid state of the group and of each radio in it on or off,
	 * over the Control. The group sets `aria-invalid`. A radio that sets its own
	 * `invalid` keeps it. When omitted, it inherits from the enclosing Control.
	 * @defaultValue `false`, or `true` when the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	/**
	 * The look of the {@link RadioCard} children of the group. `outline` joins
	 * the cards into one stack: two cards share a border, and only the outer
	 * corners are round. `separated` puts a gap between the cards, and each card
	 * has round corners. A {@link Radio} does not change.
	 * @defaultValue 'outline'
	 */
	variant?: RadioCardVariant
} & ComponentProps<'div'>

/**
 * Group layout container for a set of {@link Radio} controls, rendered as a
 * `role="radiogroup"`. Give it a name: the Label of an enclosing `<Field>`, an
 * `aria-label`, or an `aria-labelledby`. An enclosing `<fieldset>` legend does
 * not name the group.
 *
 * @remarks Layout, ARIA role, and the read-only state only; it adds no
 * roving-focus or arrow-key handling. Wire radios to a shared `name` for native
 * single-selection and arrow-key navigation. A read-only group sets
 * `aria-readonly`, and each radio in it blocks the check. A radio does not set
 * `aria-readonly`, because ARIA defines it on the group.
 *
 * In a `<Field>` or `<Control>`, the group takes the id of that wrapper. A
 * `<label for>` does not name a group, so the Label of the wrapper names it
 * through `aria-labelledby`, ahead of the consumer ids. The description of the
 * wrapper joins its own `aria-describedby`. Thus a refused
 * submit of a form, and a link of a `FormErrorSummary`, move the focus into the
 * group: to the checked radio, as Tab does, or to the first radio when none is
 * checked. A bare {@link Radio} of the group does
 * not adopt the id, the label, or the description of the wrapper, because the wrapper is
 * for the group. The radio still takes `disabled`, `required`, `readOnly`, and
 * the validation state of the wrapper. A {@link RadioField} in the group gives
 * its radio its own id.
 * @see {@link Radio}
 */
export function RadioGroup({
	id,
	readOnly,
	invalid,
	variant = 'outline',
	className,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	...props
}: RadioGroupProps) {
	const fieldId = useControl()?.id

	const {
		id: resolvedId,
		readOnly: resolvedReadOnly,
		invalid: resolvedInvalid,
		'aria-labelledby': resolvedLabelledBy,
		'aria-describedby': resolvedDescribedBy,
	} = useControlProps({
		id,
		readOnly,
		explicitInvalid: invalid,
		labelable: false,
		'aria-labelledby': ariaLabelledBy,
		'aria-describedby': ariaDescribedBy,
	})

	// A read-only group gives `true`. An explicit `readOnly={false}` gives
	// `false`, so it wins over a Control for each radio. A group with no
	// `readOnly` gives `undefined`, and each radio resolves from its own Control.
	const groupReadOnly = resolvedReadOnly || (readOnly === false ? false : undefined)

	const group = useMemo(
		() => ({ readOnly: groupReadOnly, invalid, fieldId }),
		[groupReadOnly, invalid, fieldId],
	)

	// Consumer props spread first; the id, the radiogroup role, the name, the
	// description, the read-only state, and the validation state after them take
	// precedence.
	return (
		<RadioGroupContext value={group}>
			<ToggleGroup
				{...props}
				className={cn(card.group, className)}
				data-variant={variant}
				id={resolvedId}
				role="radiogroup"
				aria-labelledby={resolvedLabelledBy}
				aria-describedby={resolvedDescribedBy}
				aria-readonly={ariaAttr(resolvedReadOnly)}
				aria-invalid={ariaAttr(resolvedInvalid)}
			/>
		</RadioGroupContext>
	)
}
