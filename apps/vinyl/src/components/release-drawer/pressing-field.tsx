'use client'

import { Description, Field, Label } from 'ui/fieldset'
import { Listbox, ListboxDescription, ListboxLabel, ListboxOption, ListboxText } from 'ui/listbox'
import { Flex } from 'ui/structure/flex'
import type { Pressing } from '../../types'
import { pressingLines } from '../../utilities/pressing-text'
import { VinylDisc } from '../vinyl-disc'

/** One pressing in the list: its disc, and beside it the line that tells it apart over the others. */
function PressingOption({ pressing }: { pressing: Pressing }) {
	const [name, ...details] = pressingLines(pressing)

	return (
		<ListboxOption value={pressing.id}>
			<Flex as="span" align="center" gap="md" className="min-w-0 grow">
				<VinylDisc note={pressing.note} className="size-10" />

				<ListboxText>
					{/* The end of a long note can name a color, so the note takes more than one line. */}
					<ListboxLabel className="whitespace-normal">{name}</ListboxLabel>

					{details.map((line) => (
						<ListboxDescription key={line}>{line}</ListboxDescription>
					))}
				</ListboxText>
			</Flex>
		</ListboxOption>
	)
}

/** Props for {@link PressingField}. */
export type PressingFieldProps = {
	pressings: readonly Pressing[]
	/** The pressing that the drawer shows. */
	value: Pressing
	onValueChange: (id: string) => void
	/** Whether the pressings have one barcode, so the scan does not tell which one the reader has. */
	sameBarcode: boolean
}

/** The choice of a pressing, each with a disc in the color of its vinyl. */
export function PressingField({
	pressings,
	value,
	onValueChange,
	sameBarcode,
}: PressingFieldProps) {
	return (
		<Field>
			<Label>Pressing</Label>

			{sameBarcode && <Description>More than one has this barcode.</Description>}

			<Listbox
				value={value.id}
				onValueChange={(id) => id && onValueChange(id)}
				prefix={<VinylDisc note={value.note} className="size-6" />}
				displayValue={() => pressingLines(value)[0]}
			>
				{pressings.map((pressing) => (
					<PressingOption key={pressing.id} pressing={pressing} />
				))}
			</Listbox>
		</Field>
	)
}
