'use client'

import { Description, Field, Label } from 'ui/fieldset'
import { Listbox, ListboxDescription, ListboxLabel, ListboxOption, ListboxText } from 'ui/listbox'
import { Radio, RadioField, RadioGroup } from 'ui/radio'
import type { Pressing } from '../../types'
import { pressingDetail, pressingSummary, pressingTitle } from '../../utilities/pressing-text'

/** Props for {@link PressingField}. */
export type PressingFieldProps = {
	pressings: readonly Pressing[]
	/** The id of the pressing that the drawer shows. */
	value: string
	onValueChange: (id: string) => void
	/** Whether the pressings have one barcode, so the scan does not tell which one the reader has. */
	sameBarcode: boolean
}

/**
 * The choice of a pressing. After a scan that matches more than one, each one
 * is in view, because the reader must choose. In any other case the best one
 * is chosen, and the others are in a list.
 */
export function PressingField({
	pressings,
	value,
	onValueChange,
	sameBarcode,
}: PressingFieldProps) {
	if (sameBarcode) {
		return (
			<Field>
				<Label>Pressing</Label>

				<Description>Same barcode. The label on the record tells them apart.</Description>

				<RadioGroup value={value} onValueChange={(id) => id && onValueChange(id)}>
					{pressings.map((pressing) => (
						<RadioField key={pressing.id}>
							<Radio value={pressing.id} color="blue" />

							<Label>{pressingTitle(pressing)}</Label>

							<Description>{pressingDetail(pressing)}</Description>
						</RadioField>
					))}
				</RadioGroup>
			</Field>
		)
	}

	return (
		<Field>
			<Label>Pressing</Label>

			<Listbox
				value={value}
				onValueChange={(id) => id && onValueChange(id)}
				displayValue={(id) => {
					const pressing = pressings.find((one) => one.id === id)

					return pressing === undefined ? '' : pressingSummary(pressing)
				}}
			>
				{pressings.map((pressing) => {
					const detail = pressingDetail(pressing)

					return (
						<ListboxOption key={pressing.id} value={pressing.id}>
							<ListboxText>
								<ListboxLabel>{pressingTitle(pressing)}</ListboxLabel>

								{detail && <ListboxDescription>{detail}</ListboxDescription>}
							</ListboxText>
						</ListboxOption>
					)
				})}
			</Listbox>
		</Field>
	)
}
