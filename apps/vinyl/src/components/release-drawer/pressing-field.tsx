'use client'

import { Control } from 'ui/control'
import { Description } from 'ui/fieldset'
import { Listbox, ListboxDescription, ListboxLabel, ListboxOption, ListboxText } from 'ui/listbox'
import { Flex } from 'ui/structure/flex'
import type { Pressing } from '../../types'
import { pressingLines } from '../../utilities/pressing-text'
import { LoadingGrid } from '../loading-grid'
import { TextDisc, VinylDisc } from '../vinyl-disc'

/** One pressing in the list: its disc, and beside it the line that tells it apart over the others. */
function PressingOption({ pressing }: { pressing: Pressing }) {
	const [name, ...details] = pressingLines(pressing)

	return (
		<ListboxOption value={pressing.id}>
			<Flex as="span" align="center" gap="md" className="min-w-0 grow">
				<VinylDisc note={pressing.note} format={pressing.format} className="size-10" />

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
	/** The pressing that shows. */
	value: Pressing
	onValueChange: (id: string) => void
	/** Whether the pressings have one barcode, so the scan does not tell which one the reader has. */
	sameBarcode: boolean
	/** Whether the other pressings still load. The end of the list then has a loader. */
	loading: boolean
}

/** The choice of a pressing, each with a disc in the color of its vinyl. It is the value of a row of the facts, whose term is its label. */
export function PressingField({
	pressings,
	value,
	onValueChange,
	sameBarcode,
	loading,
}: PressingFieldProps) {
	return (
		// The size of the other facts.
		<Control size="sm">
			<Listbox
				aria-label="Pressing"
				value={value.id}
				onValueChange={(id) => id && onValueChange(id)}
				prefix={<TextDisc note={value.note} format={value.format} />}
				displayValue={() => pressingLines(value)[0]}
			>
				{pressings.map((pressing) => (
					<PressingOption key={pressing.id} pressing={pressing} />
				))}

				{loading && (
					<ListboxOption value="" disabled>
						<LoadingGrid label="Loading pressings" />
					</ListboxOption>
				)}
			</Listbox>

			{sameBarcode && <Description>More than one has this barcode.</Description>}
		</Control>
	)
}
