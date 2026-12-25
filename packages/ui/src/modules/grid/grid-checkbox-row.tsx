'use client'

import type { ComponentProps, ReactNode } from 'react'
import { Checkbox, CheckboxField } from '../../components/checkbox'
import { Control } from '../../components/control'
import { Label } from '../../components/fieldset'
import { ToggleGroup } from '../../primitives/toggle/toggle-group'

/**
 * One checkbox with its label, in a list of a grid overlay. The column manager
 * and the group editor show a column with it, and the filter checklist shows a
 * value. The rest of the props go to the {@link Checkbox}. The row has the group layout
 * but no `group` role, because one checkbox is not a group, and the rows are
 * already in a list.
 *
 * @internal
 */
export function GridCheckboxRow({
	label,
	className,
	...checkbox
}: {
	/** The label beside the checkbox, such as the title of a column. */
	label: ReactNode
	/** The class of the wrapping {@link Control}. */
	className?: string
} & ComponentProps<typeof Checkbox>) {
	return (
		<Control className={className}>
			<ToggleGroup>
				<CheckboxField>
					<Checkbox {...checkbox} />
					<Label>{label}</Label>
				</CheckboxField>
			</ToggleGroup>
		</Control>
	)
}
