'use client'

import type { ReactNode } from 'react'
import { Listbox, ListboxLabel, ListboxOption } from '../../components/listbox'

type ChoiceListboxProps<T extends string> = {
	/** The options, each with a `swatch` that shows before its label, and before the value of the button while it is chosen. */
	options: readonly { label: string; value: T; swatch?: ReactNode }[]
	value: T
	onValueChange: (value: T) => void
	suffix?: ReactNode
}

/**
 * A {@link Listbox} over a fixed labeled option set. The guard drops an empty
 * selection, so `onValueChange` always gets a value.
 *
 * @internal
 */
export function ChoiceListbox<T extends string>({
	options,
	value,
	onValueChange,
	suffix,
}: ChoiceListboxProps<T>) {
	const labelFor = (choice: T) => options.find((option) => option.value === choice)?.label ?? choice

	const swatch = options.find((option) => option.value === value)?.swatch

	return (
		<Listbox<T>
			value={value}
			displayValue={labelFor}
			placement="bottom-start"
			prefix={swatch}
			suffix={suffix}
			onValueChange={(next) => next && onValueChange(next)}
		>
			{options.map((option) => (
				<ListboxOption key={option.value} value={option.value}>
					{option.swatch}
					<ListboxLabel>{option.label}</ListboxLabel>
				</ListboxOption>
			))}
		</Listbox>
	)
}
