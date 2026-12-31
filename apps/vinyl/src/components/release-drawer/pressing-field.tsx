'use client'

import { useRef } from 'react'
import { Button } from 'ui/button'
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
				<VinylDisc format={pressing.format} className="size-10" />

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
	/** Reads the other pressings again after a failure. */
	onRetry?: () => void
}

/** The choice of a pressing, each with a disc in its size. It is the value of a row of the facts, whose term is its label. */
export function PressingField({
	pressings,
	value,
	onValueChange,
	sameBarcode,
	loading,
	onRetry,
}: PressingFieldProps) {
	const field = useRef<HTMLButtonElement>(null)

	return (
		// The size of the other facts.
		<Control size="sm">
			<Listbox
				ref={field}
				aria-label="Pressing"
				value={value.id}
				onValueChange={(id) => id && onValueChange(id)}
				prefix={<TextDisc format={value.format} />}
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

			{onRetry && (
				<Description role="status">
					{loading ? 'Loading more pressings…' : 'List may be incomplete. '}
					{!loading && (
						<Button
							type="button"
							variant="flush"
							onClick={() => {
								// The button goes away when the read starts.
								field.current?.focus({ preventScroll: true })

								onRetry()
							}}
						>
							Retry
						</Button>
					)}
				</Description>
			)}
		</Control>
	)
}
